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
  conflictsCount: number;
  lastSyncedAt: string | null;
}

export async function getSyncStatus(): Promise<SyncStatus> {
  const pendingCount = await db.syncQueue.where('status').equals('pending').count();
  const conflictsMeta = await db.syncMeta.get('conflicts');
  const conflictsCount = Array.isArray(conflictsMeta?.value)
    ? conflictsMeta.value.length
    : 0;
  const lastMeta = await db.syncMeta.get('lastSyncedAt');
  const lastSyncedAt =
    typeof lastMeta?.value === 'string' ? lastMeta.value : null;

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
    conflictsCount,
    lastSyncedAt,
  };
}

/**
 * Processes pending outbox items against Supabase with conflict detection
 * and atomic single-active-session RPC enforcement.
 */
export async function runSyncCycle(userId: string): Promise<{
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

  const pendingItems = await db.syncQueue
    .where('status')
    .equals('pending')
    .sortBy('seq');

  let pushed = 0;
  const newConflicts: SyncConflict[] = [];

  for (const item of pendingItems) {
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
      if (item.seq !== undefined) {
        await db.syncQueue.update(item.seq, {
          status: 'failed',
          errorMessage: err instanceof Error ? err.message : 'Sync failed',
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

  await pullLatestFromServer(userId);
  await db.syncMeta.put({ key: 'lastSyncedAt', value: new Date().toISOString() });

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

  const { data: blocks } = await supabase
    .from('daily_blocks')
    .select('*')
    .eq('user_id', userId);

  if (blocks && blocks.length > 0) {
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

  const { data: sessions } = await supabase
    .from('tracking_sessions')
    .select('*')
    .eq('user_id', userId);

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
