import { describe, expect, it } from 'vitest';
import { LifeBlockDatabase } from '../database';
import { LifeBlockRepository } from '../repository';

describe('LifeBlockRepository offline persistence & reload recovery', () => {
  it('persists active session immediately and recovers it on a new repository instance', async () => {
    const dbName = `lifeblock_test_${Date.now()}`;
    const db1 = new LifeBlockDatabase(dbName);
    const repo1 = new LifeBlockRepository(db1);

    const userId = 'user-offline-1';
    const settings = await repo1.getOrCreateSettings(userId);
    const blocks = await repo1.ensureScheduleForDate(userId, '2026-11-29', settings);
    expect(blocks.length).toBeGreaterThan(0);

    await repo1.startBlockTracking({
      userId,
      block: blocks[0],
      category: blocks[0].category,
      nowIso: '2026-11-29T10:30:00.000Z',
    });

    // Simulate reload with fresh repository pointing to same IndexedDB
    const db2 = new LifeBlockDatabase(dbName);
    const repo2 = new LifeBlockRepository(db2);
    const recovered = await repo2.getActiveSessionForUser(userId);

    expect(recovered).not.toBeNull();
    expect(recovered?.status).toBe('active');
    expect(recovered?.blockId).toBe(blocks[0].id);

    const pendingQueue = await repo2.getPendingSyncCount();
    expect(pendingQueue).toBeGreaterThan(0);

    await db1.delete();
    await db2.delete();
  });
});
