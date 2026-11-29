import { db, SyncConflict, SyncQueueItem } from '../db/database';
import { isSupabaseConfigured, supabase } from './supabaseClient';
import {
  DailyBlock,
  ScheduleTemplate,
  TrackingSession,
  UserSettings,
} from '../core/types';

export interface SyncStatus {
  online: boolean;
  configured: boolean;
  authenticated: boolean;
  pendingCount: number;
  failedCount: number;
  conflictsCount: number;
  lastSyncedAt: string | null;
  lastSyncError: string | null;
}

let activeSyncPromise: Promise<{ pushed: number; conflicts: SyncConflict[] }> | null = null;

function formatSyncError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (err && typeof err === 'object') {
    const e = err as { message?: string; code?: string; details?: string; hint?: string };
    const parts = [e.code, e.message, e.details, e.hint].filter(Boolean);
    if (parts.length > 0) return parts.join(' — ');
    try {
      return JSON.stringify(err);
    } catch {
      return String(err);
    }
  }
  return String(err);
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const pendingCount = await db.syncQueue.where('status').equals('pending').count();
  const failedCount = await db.syncQueue.where('status').equals('failed').count();
  const conflictsMeta = await db.syncMeta.get('conflicts');
  const conflictsCount = Array.isArray(conflictsMeta?.value)
    ? conflictsMeta.value.length
    : 0;
  const lastMeta = await db.syncMeta.get('lastSyncedAt');
  const lastSyncedAt =
    typeof lastMeta?.value === 'string' ? lastMeta.value : null;
  const errMeta = await db.syncMeta.get('lastSyncError');
  const lastSyncError =
    typeof errMeta?.value === 'string' ? errMeta.value : null;

  let authenticated = false;
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    authenticated = Boolean(data.session?.user);
  }

  return {
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    configured: isSupabaseConfigured,
    authenticated,
    pendingCount,
    failedCount,
    conflictsCount,
    lastSyncedAt,
    lastSyncError,
  };
}

/**
 * Processes pending and failed outbox items against Supabase with conflict detection
 * and atomic single-active-session RPC enforcement. Serialized via activeSyncPromise.
 */
export async function runSyncCycle(userId: string): Promise<{
  pushed: number;
  conflicts: SyncConflict[];
}> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }
  activeSyncPromise = executeSyncCycle(userId).finally(() => {
    activeSyncPromise = null;
  });
  return activeSyncPromise;
}

async function executeSyncCycle(userId: string): Promise<{
  pushed: number;
  conflicts: SyncConflict[];
}> {
  if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
    return { pushed: 0, conflicts: [] };
  }

  const { data: authData } = await supabase.auth.getSession();
  if (!authData.session?.user) {
    return { pushed: 0, conflicts: [] };
  }

  const queueItems = await db.syncQueue
    .where('status')
    .anyOf(['pending', 'failed'])
    .sortBy('seq');

  let pushed = 0;
  const newConflicts: SyncConflict[] = [];
  let lastError: string | null = null;

  for (const item of queueItems) {
    try {
      const outcome = await pushQueueItem(item, userId);
      if (outcome.conflict) {
        newConflicts.push(outcome.conflict);
        if (item.seq !== undefined) {
          await db.syncQueue.update(item.seq, {
            status: 'conflict',
            errorMessage: 'Remote record was modified more recently',
          });
        }
      } else {
        if (item.seq !== undefined) {
          await db.syncQueue.delete(item.seq);
        }
        pushed += 1;
      }
    } catch (err) {
      const msg = formatSyncError(err);
      lastError = msg;
      if (item.seq !== undefined) {
        await db.syncQueue.update(item.seq, {
          status: 'failed',
          errorMessage: msg,
        });
      }
    }
  }

  if (newConflicts.length > 0) {
    const existingMeta = await db.syncMeta.get('conflicts');
    const existing = Array.isArray(existingMeta?.value)
      ? (existingMeta.value as SyncConflict[])
      : [];
    await db.syncMeta.put({
      key: 'conflicts',
      value: [...existing, ...newConflicts],
    });
  }

  try {
    await pullLatestFromServer(userId);
    await db.syncMeta.put({ key: 'lastSyncedAt', value: new Date().toISOString() });
    await db.syncMeta.put({ key: 'lastSyncError', value: lastError });
  } catch (err) {
    const msg = formatSyncError(err);
    await db.syncMeta.put({ key: 'lastSyncError', value: msg });
  }

  return { pushed, conflicts: newConflicts };
}

async function pushQueueItem(
  item: SyncQueueItem,
  userId: string
): Promise<{ conflict: SyncConflict | null }> {
  if (!supabase) return { conflict: null };

  if (item.operation === 'rpc_start' && item.entityType === 'tracking_sessions') {
    const s = item.payload as unknown as TrackingSession;
    const { data, error } = await supabase.rpc('start_tracking_session', {
      p_session_id: s.id,
      p_block_id: s.blockId,
      p_category: s.category,
      p_actual_start_at: s.actualStartAt,
      p_device_id: s.deviceId,
    });
    if (error) {
      // Fallback to direct upsert if RPC fails (e.g., block not yet on server)
      const { error: upsertErr } = await supabase.from('tracking_sessions').upsert({
        id: s.id,
        user_id: userId,
        block_id: s.blockId,
        category: s.category,
        actual_start_at: s.actualStartAt,
        actual_end_at: s.actualEndAt,
        actual_duration_seconds: s.actualDurationSeconds,
        status: s.status,
        device_id: s.deviceId,
        updated_at: s.updatedAt,
      });
      if (upsertErr) throw upsertErr;
      return { conflict: null };
    }
    if (data && data.conflict) {
      return {
        conflict: {
          id: s.id,
          entityType: 'tracking_sessions',
          entityId: s.id,
          localPayload: item.payload,
          remotePayload: data.active_session as Record<string, unknown>,
          detectedAt: new Date().toISOString(),
        },
      };
    }
    return { conflict: null };
  }

  if (item.entityType === 'tracking_sessions') {
    const s = item.payload as unknown as TrackingSession;
    if (item.baseUpdatedAt) {
      const { data: remote } = await supabase
        .from('tracking_sessions')
        .select('*')
        .eq('id', s.id)
        .maybeSingle();

      if (
        remote &&
        new Date(remote.updated_at).getTime() > new Date(item.baseUpdatedAt).getTime()
      ) {
        return {
          conflict: {
            id: s.id,
            entityType: 'tracking_sessions',
            entityId: s.id,
            localPayload: item.payload,
            remotePayload: remote,
            detectedAt: new Date().toISOString(),
          },
        };
      }
    }

    const { error } = await supabase.from('tracking_sessions').upsert({
      id: s.id,
      user_id: userId,
      block_id: s.blockId,
      category: s.category,
      actual_start_at: s.actualStartAt,
      actual_end_at: s.actualEndAt,
      actual_duration_seconds: s.actualDurationSeconds,
      status: s.status,
      device_id: s.deviceId,
      updated_at: s.updatedAt,
    });
    if (error) throw error;
    return { conflict: null };
  }

  if (item.entityType === 'daily_blocks') {
    const b = item.payload as unknown as DailyBlock;
    const { error } = await supabase.from('daily_blocks').upsert({
      id: b.id,
      user_id: userId,
      planned_start_at: b.plannedStartAt,
      planned_end_at: b.plannedEndAt,
      category: b.category,
      status: b.status,
      created_at: b.createdAt,
      updated_at: b.updatedAt,
    });
    if (error) throw error;
    return { conflict: null };
  }

  if (item.entityType === 'user_settings') {
    const st = item.payload as unknown as UserSettings;
    const { error } = await supabase.from('user_settings').upsert({
      user_id: userId,
      start_time: st.startTime,
      end_time: st.endTime,
      focus_duration_minutes: st.focusDurationMinutes,
      walk_duration_minutes: st.walkDurationMinutes,
      lunch_start: st.lunchStart,
      lunch_end: st.lunchEnd,
      timezone: st.timezone,
      daily_focus_target: st.dailyFocusTarget,
      daily_movement_target: st.dailyMovementTarget,
      notifications_enabled: st.notificationsEnabled,
      updated_at: st.updatedAt,
    });
    if (error) throw error;
    return { conflict: null };
  }

  if (item.entityType === 'schedule_templates') {
    const tpl = item.payload as unknown as ScheduleTemplate;
    const { error } = await supabase.from('schedule_templates').upsert({
      id: tpl.id,
      user_id: userId,
      name: tpl.name,
      configuration: tpl.configuration,
      is_default: tpl.isDefault,
      updated_at: tpl.updatedAt,
    });
    if (error) throw error;
    return { conflict: null };
  }

  return { conflict: null };
}

async function pullLatestFromServer(userId: string): Promise<void> {
  if (!supabase) return;

  const { data: blocks, error: blocksErr } = await supabase
    .from('daily_blocks')
    .select('*')
    .eq('user_id', userId);

  if (blocksErr) throw blocksErr;

  if (blocks && blocks.length > 0) {
    const serverIds = new Set(blocks.map((r) => r.id as string));
    const localBlocks = await db.dailyBlocks.where('userId').equals(userId).toArray();
    const localSessions = await db.trackingSessions.where('userId').equals(userId).toArray();
    const referencedBlockIds = new Set(
      localSessions.map((s) => s.blockId).filter((id): id is string => Boolean(id))
    );

    // Remove duplicate unreferenced pending blocks that aren't on the server
    const staleIds = localBlocks
      .filter((b) => !serverIds.has(b.id) && b.status === 'pending' && !referencedBlockIds.has(b.id))
      .map((b) => b.id);

    if (staleIds.length > 0) {
      await db.dailyBlocks.bulkDelete(staleIds);
    }

    await db.dailyBlocks.bulkPut(
      blocks.map((r) => ({
        id: r.id,
        userId: r.user_id,
        plannedStartAt: r.planned_start_at,
        plannedEndAt: r.planned_end_at,
        category: r.category,
        status: r.status,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
      }))
    );
  }

  const { data: sessions, error: sessionsErr } = await supabase
    .from('tracking_sessions')
    .select('*')
    .eq('user_id', userId);

  if (sessionsErr) throw sessionsErr;

  if (sessions && sessions.length > 0) {
    await db.trackingSessions.bulkPut(
      sessions.map((r) => ({
        id: r.id,
        userId: r.user_id,
        blockId: r.block_id,
        category: r.category,
        actualStartAt: r.actual_start_at,
        actualEndAt: r.actual_end_at,
        actualDurationSeconds: r.actual_duration_seconds,
        status: r.status,
        deviceId: r.device_id,
        updatedAt: r.updated_at,
      }))
    );
  }
}
