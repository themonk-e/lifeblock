import {
  DEFAULT_SCHEDULE_CONFIG,
  generateDailySchedule,
} from '../core/schedule';
import {
  getDefaultTimezone,
  getDayOfWeekFromDateKey,
  getLocalDateKey,
} from '../core/timezone';
import {
  completeSession,
  editHistoricalSession,
  getActiveSession,
  interruptSession,
  resumeInterruptedBlock,
  skipBlock,
  startBlock,
} from '../core/tracker';
import {
  DailyBlock,
  ScheduleTemplate,
  SessionStatus,
  TrackingCategory,
  TrackingSession,
  UserSettings,
} from '../core/types';
import { db, LifeBlockDatabase, SyncConflict } from './database';

export const LOCAL_USER_ID = '00000000-0000-4000-8000-000000000001';

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export class LifeBlockRepository {
  constructor(private readonly database: LifeBlockDatabase = db) {}

  async getOrCreateDeviceId(): Promise<string> {
    const existing = await this.database.syncMeta.get('deviceId');
    if (existing && typeof existing.value === 'string') {
      return existing.value;
    }
    const deviceId = generateUuid();
    await this.database.syncMeta.put({ key: 'deviceId', value: deviceId });
    return deviceId;
  }

  async getActiveUserId(): Promise<string> {
    const existing = await this.database.syncMeta.get('userId');
    if (existing && typeof existing.value === 'string') {
      return existing.value;
    }
    return LOCAL_USER_ID;
  }

  async setActiveUserId(userId: string): Promise<void> {
    await this.database.syncMeta.put({ key: 'userId', value: userId });
  }

  async getOrCreateSettings(userId: string): Promise<UserSettings> {
    const existing = await this.database.userSettings.get(userId);
    if (existing) return existing;

    const defaults: UserSettings = {
      userId,
      ...DEFAULT_SCHEDULE_CONFIG,
      timezone: getDefaultTimezone(),
      dailyFocusTarget: 420,
      dailyMovementTarget: 56,
      notificationsEnabled: false,
      updatedAt: new Date().toISOString(),
    };
    await this.database.userSettings.put(defaults);
    return defaults;
  }

  async saveSettings(settings: UserSettings): Promise<void> {
    const nowIso = new Date().toISOString();
    const updated: UserSettings = { ...settings, updatedAt: nowIso };
    await this.database.transaction(
      'rw',
      this.database.userSettings,
      this.database.syncQueue,
      async () => {
        await this.database.userSettings.put(updated);
        await this.database.syncQueue.add({
          entityType: 'user_settings',
          entityId: updated.userId,
          operation: 'upsert',
          payload: updated as unknown as Record<string, unknown>,
          baseUpdatedAt: settings.updatedAt,
          createdAt: nowIso,
          status: 'pending',
        });
      }
    );
  }

  async getTemplates(userId: string): Promise<ScheduleTemplate[]> {
    return this.database.scheduleTemplates.where('userId').equals(userId).toArray();
  }

  async saveTemplate(template: ScheduleTemplate): Promise<void> {
    const nowIso = new Date().toISOString();
    const updated: ScheduleTemplate = { ...template, updatedAt: nowIso };
    await this.database.transaction(
      'rw',
      this.database.scheduleTemplates,
      this.database.syncQueue,
      async () => {
        await this.database.scheduleTemplates.put(updated);
        await this.database.syncQueue.add({
          entityType: 'schedule_templates',
          entityId: updated.id,
          operation: 'upsert',
          payload: updated as unknown as Record<string, unknown>,
          baseUpdatedAt: template.updatedAt,
          createdAt: nowIso,
          status: 'pending',
        });
      }
    );
  }

  async getAllBlocks(userId: string): Promise<DailyBlock[]> {
    return this.database.dailyBlocks.where('userId').equals(userId).toArray();
  }

  async getAllSessions(userId: string): Promise<TrackingSession[]> {
    return this.database.trackingSessions.where('userId').equals(userId).toArray();
  }

  async getActiveSessionForUser(userId: string): Promise<TrackingSession | null> {
    const sessions = await this.database.trackingSessions
      .where('[userId+status]')
      .equals([userId, 'active'])
      .toArray();
    return sessions[0] ?? null;
  }

  /**
   * Ensures planned blocks exist for the given local dateKey.
   * Uses a matching weekday/weekend ScheduleTemplate if configured, otherwise UserSettings.
   */
  async ensureScheduleForDate(
    userId: string,
    dateKey: string,
    settings: UserSettings
  ): Promise<DailyBlock[]> {
    const allBlocks = await this.getAllBlocks(userId);
    const existingForDate = allBlocks.filter(
      (b) => getLocalDateKey(b.plannedStartAt, settings.timezone) === dateKey
    );

    if (existingForDate.length > 0) {
      return existingForDate.sort(
        (a, b) => new Date(a.plannedStartAt).getTime() - new Date(b.plannedStartAt).getTime()
      );
    }

    const templates = await this.getTemplates(userId);
    const dow = getDayOfWeekFromDateKey(dateKey);
    const matchedTemplate = templates.find((t) =>
      t.configuration.daysOfWeek?.includes(dow)
    );

    const config = matchedTemplate ? matchedTemplate.configuration : settings;
    const generated = generateDailySchedule({
      dateKey,
      config,
      timeZone: settings.timezone,
      userId,
    });

    if (generated.blocks.length > 0) {
      await this.database.transaction(
        'rw',
        this.database.dailyBlocks,
        this.database.syncQueue,
        async () => {
          await this.database.dailyBlocks.bulkPut(generated.blocks);
          const nowIso = new Date().toISOString();
          for (const block of generated.blocks) {
            await this.database.syncQueue.add({
              entityType: 'daily_blocks',
              entityId: block.id,
              operation: 'upsert',
              payload: block as unknown as Record<string, unknown>,
              baseUpdatedAt: null,
              createdAt: nowIso,
              status: 'pending',
            });
          }
        }
      );
    }

    return generated.blocks;
  }

  async startBlockTracking(params: {
    userId: string;
    block: DailyBlock | null;
    category: TrackingCategory;
    nowIso?: string;
  }): Promise<{ session: TrackingSession; updatedBlock: DailyBlock | null }> {
    const deviceId = await this.getOrCreateDeviceId();
    const sessions = await this.getAllSessions(params.userId);
    const result = startBlock({
      userId: params.userId,
      deviceId,
      block: params.block,
      category: params.category,
      existingSessions: sessions,
      nowIso: params.nowIso,
    });

    await this.database.transaction(
      'rw',
      this.database.trackingSessions,
      this.database.dailyBlocks,
      this.database.syncQueue,
      async () => {
        await this.database.trackingSessions.put(result.session);
        if (result.updatedBlock) {
          await this.database.dailyBlocks.put(result.updatedBlock);
        }
        await this.database.syncQueue.add({
          entityType: 'tracking_sessions',
          entityId: result.session.id,
          operation: 'rpc_start',
          payload: result.session as unknown as Record<string, unknown>,
          baseUpdatedAt: null,
          createdAt: result.session.updatedAt,
          status: 'pending',
        });
      }
    );

    return result;
  }

  async completeActiveSession(params: {
    userId: string;
    nowIso?: string;
  }): Promise<{ session: TrackingSession; updatedBlock: DailyBlock | null } | null> {
    const sessions = await this.getAllSessions(params.userId);
    const active = getActiveSession(sessions);
    if (!active) return null;

    const block = active.blockId
      ? (await this.database.dailyBlocks.get(active.blockId)) ?? null
      : null;

    const result = completeSession({
      activeSession: active,
      associatedBlock: block,
      nowIso: params.nowIso,
    });

    await this.persistFinishResult(result.session, result.updatedBlock, active.updatedAt);
    return result;
  }

  async interruptActiveSession(params: {
    userId: string;
    nowIso?: string;
  }): Promise<{ session: TrackingSession; updatedBlock: DailyBlock | null } | null> {
    const sessions = await this.getAllSessions(params.userId);
    const active = getActiveSession(sessions);
    if (!active) return null;

    const block = active.blockId
      ? (await this.database.dailyBlocks.get(active.blockId)) ?? null
      : null;

    const result = interruptSession({
      activeSession: active,
      associatedBlock: block,
      nowIso: params.nowIso,
    });

    await this.persistFinishResult(result.session, result.updatedBlock, active.updatedAt);
    return result;
  }

  private async persistFinishResult(
    session: TrackingSession,
    updatedBlock: DailyBlock | null,
    baseSessionUpdatedAt: string
  ): Promise<void> {
    await this.database.transaction(
      'rw',
      this.database.trackingSessions,
      this.database.dailyBlocks,
      this.database.syncQueue,
      async () => {
        await this.database.trackingSessions.put(session);
        await this.database.syncQueue.add({
          entityType: 'tracking_sessions',
          entityId: session.id,
          operation: 'upsert',
          payload: session as unknown as Record<string, unknown>,
          baseUpdatedAt: baseSessionUpdatedAt,
          createdAt: session.updatedAt,
          status: 'pending',
        });

        if (updatedBlock) {
          await this.database.dailyBlocks.put(updatedBlock);
          await this.database.syncQueue.add({
            entityType: 'daily_blocks',
            entityId: updatedBlock.id,
            operation: 'upsert',
            payload: updatedBlock as unknown as Record<string, unknown>,
            baseUpdatedAt: null,
            createdAt: updatedBlock.updatedAt,
            status: 'pending',
          });
        }
      }
    );
  }

  async skipPlannedBlock(block: DailyBlock, nowIso?: string): Promise<DailyBlock> {
    const updated = skipBlock(block, nowIso);
    await this.database.transaction(
      'rw',
      this.database.dailyBlocks,
      this.database.syncQueue,
      async () => {
        await this.database.dailyBlocks.put(updated);
        await this.database.syncQueue.add({
          entityType: 'daily_blocks',
          entityId: updated.id,
          operation: 'upsert',
          payload: updated as unknown as Record<string, unknown>,
          baseUpdatedAt: block.updatedAt,
          createdAt: updated.updatedAt,
          status: 'pending',
        });
      }
    );
    return updated;
  }

  async resumeBlock(params: {
    userId: string;
    block: DailyBlock;
    nowIso?: string;
  }): Promise<{ session: TrackingSession; updatedBlock: DailyBlock | null }> {
    const deviceId = await this.getOrCreateDeviceId();
    const sessions = await this.getAllSessions(params.userId);
    const result = resumeInterruptedBlock({
      userId: params.userId,
      deviceId,
      block: params.block,
      existingSessions: sessions,
      nowIso: params.nowIso,
    });

    await this.database.transaction(
      'rw',
      this.database.trackingSessions,
      this.database.dailyBlocks,
      this.database.syncQueue,
      async () => {
        await this.database.trackingSessions.put(result.session);
        if (result.updatedBlock) {
          await this.database.dailyBlocks.put(result.updatedBlock);
        }
        await this.database.syncQueue.add({
          entityType: 'tracking_sessions',
          entityId: result.session.id,
          operation: 'rpc_start',
          payload: result.session as unknown as Record<string, unknown>,
          baseUpdatedAt: null,
          createdAt: result.session.updatedAt,
          status: 'pending',
        });
      }
    );

    return result;
  }

  async updateHistoricalSession(params: {
    session: TrackingSession;
    actualStartAt: string;
    actualEndAt: string;
    category: TrackingCategory;
    status: Exclude<SessionStatus, 'active'>;
  }): Promise<TrackingSession> {
    const updated = editHistoricalSession(params);
    await this.database.transaction(
      'rw',
      this.database.trackingSessions,
      this.database.syncQueue,
      async () => {
        await this.database.trackingSessions.put(updated);
        await this.database.syncQueue.add({
          entityType: 'tracking_sessions',
          entityId: updated.id,
          operation: 'upsert',
          payload: updated as unknown as Record<string, unknown>,
          baseUpdatedAt: params.session.updatedAt,
          createdAt: updated.updatedAt,
          status: 'pending',
        });
      }
    );
    return updated;
  }

  async getPendingSyncCount(): Promise<number> {
    return this.database.syncQueue.where('status').equals('pending').count();
  }

  async getConflicts(): Promise<SyncConflict[]> {
    const record = await this.database.syncMeta.get('conflicts');
    return Array.isArray(record?.value) ? (record.value as SyncConflict[]) : [];
  }

  async exportLedgerJson(userId: string): Promise<string> {
    const [settings, templates, dailyBlocks, trackingSessions] = await Promise.all([
      this.database.userSettings.get(userId),
      this.getTemplates(userId),
      this.getAllBlocks(userId),
      this.getAllSessions(userId),
    ]);
    return JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        settings,
        templates,
        dailyBlocks,
        trackingSessions,
      },
      null,
      2
    );
  }

  async importLedgerJson(userId: string, rawJson: string): Promise<void> {
    const parsed = JSON.parse(rawJson) as {
      settings?: UserSettings;
      templates?: ScheduleTemplate[];
      dailyBlocks?: DailyBlock[];
      trackingSessions?: TrackingSession[];
    };

    await this.database.transaction(
      'rw',
      this.database.userSettings,
      this.database.scheduleTemplates,
      this.database.dailyBlocks,
      this.database.trackingSessions,
      async () => {
        if (parsed.settings) {
          await this.database.userSettings.put({ ...parsed.settings, userId });
        }
        if (Array.isArray(parsed.templates)) {
          await this.database.scheduleTemplates.bulkPut(
            parsed.templates.map((t) => ({ ...t, userId }))
          );
        }
        if (Array.isArray(parsed.dailyBlocks)) {
          await this.database.dailyBlocks.bulkPut(
            parsed.dailyBlocks.map((b) => ({ ...b, userId }))
          );
        }
        if (Array.isArray(parsed.trackingSessions)) {
          await this.database.trackingSessions.bulkPut(
            parsed.trackingSessions.map((s) => ({ ...s, userId }))
          );
        }
      }
    );
  }
}

export const repository = new LifeBlockRepository(db);
