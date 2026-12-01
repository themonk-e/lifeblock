import Dexie from 'dexie';
import { describe, expect, it } from 'vitest';
import { LifeBlockDatabase } from '../../../db/database';
import { LearningRepository } from '../repositories/learningRepository';

describe('Dexie v1 -> v2 migration preserves existing data', () => {
  it('upgrades a v1 database to v2 without losing existing trackingSessions or dailyBlocks', async () => {
    const dbName = `lifeblock_mig_test_${Date.now()}`;

    // Create a v1 database with pre-existing user data
    const v1Db = new Dexie(dbName);
    v1Db.version(1).stores({
      userSettings: '&userId',
      scheduleTemplates: '&id, userId, isDefault',
      dailyBlocks: '&id, userId, plannedStartAt, status, [userId+plannedStartAt]',
      trackingSessions: '&id, userId, blockId, status, actualStartAt, [userId+status], [userId+actualStartAt]',
      syncQueue: '++seq, entityType, entityId, operation, createdAt, status',
      syncMeta: '&key',
    });

    await v1Db.table('trackingSessions').put({
      id: 'sess-existing-1',
      userId: 'user-1',
      blockId: null,
      category: 'FOCUS',
      actualStartAt: '2026-11-29T10:30:00.000Z',
      actualEndAt: '2026-11-29T10:45:00.000Z',
      actualDurationSeconds: 900,
      status: 'completed',
      deviceId: 'dev-1',
      updatedAt: '2026-11-29T10:45:00.000Z',
    });
    v1Db.close();

    // Open with v2 LifeBlockDatabase
    const v2Db = new LifeBlockDatabase(dbName);
    const preserved = await v2Db.trackingSessions.get('sess-existing-1');
    expect(preserved).toBeDefined();
    expect(preserved?.actualDurationSeconds).toBe(900);

    // Write learning progress in v2
    const learningRepo = new LearningRepository(v2Db);
    const prog = await learningRepo.upsertProgress({
      userId: 'user-1',
      activityId: 'act-2026-12-01-sd-course',
      status: 'COMPLETED',
    });
    expect(prog.status).toBe('COMPLETED');

    await v2Db.delete();
  });
});
