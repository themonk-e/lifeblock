import Dexie, { Table } from 'dexie';
import {
  DailyBlock,
  ScheduleTemplate,
  TrackingSession,
  UserSettings,
} from '../core/types';

export type SyncEntityType =
  | 'user_settings'
  | 'schedule_templates'
  | 'daily_blocks'
  | 'tracking_sessions';

export type SyncOperation = 'upsert' | 'rpc_start';

export interface SyncQueueItem {
  seq?: number;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  payload: Record<string, unknown>;
  baseUpdatedAt: string | null;
  createdAt: string;
  status: 'pending' | 'failed' | 'conflict';
  errorMessage?: string;
}

export interface SyncMetaRecord {
  key: string;
  value: unknown;
}

export interface SyncConflict {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  localPayload: Record<string, unknown>;
  remotePayload: Record<string, unknown>;
  detectedAt: string;
}

export class LifeBlockDatabase extends Dexie {
  userSettings!: Table<UserSettings, string>;
  scheduleTemplates!: Table<ScheduleTemplate, string>;
  dailyBlocks!: Table<DailyBlock, string>;
  trackingSessions!: Table<TrackingSession, string>;
  syncQueue!: Table<SyncQueueItem, number>;
  syncMeta!: Table<SyncMetaRecord, string>;

  constructor(name = 'lifeblock_db') {
    super(name);

    // Version 1: Initial local-first ledger schema
    this.version(1).stores({
      userSettings: '&userId',
      scheduleTemplates: '&id, userId, isDefault',
      dailyBlocks: '&id, userId, plannedStartAt, status, [userId+plannedStartAt]',
      trackingSessions: '&id, userId, blockId, status, actualStartAt, [userId+status], [userId+actualStartAt]',
      syncQueue: '++seq, entityType, entityId, operation, createdAt, status',
      syncMeta: '&key',
    });
  }
}

export const db = new LifeBlockDatabase();
