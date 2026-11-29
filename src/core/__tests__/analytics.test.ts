import { describe, expect, it } from 'vitest';
import { computeDailySummary } from '../analytics';
import { DailyBlock, TrackingSession } from '../types';

describe('analytics & timezone boundaries', () => {
  it('groups UTC timestamps into the user local timezone day and excludes interrupted/skipped from completed totals', () => {
    // 2026-11-29T19:00:00Z is 2026-11-30T00:30:00+05:30 in Asia/Kolkata
    const blocks: DailyBlock[] = [
      {
        id: 'b1',
        userId: 'u1',
        plannedStartAt: '2026-11-29T19:00:00.000Z',
        plannedEndAt: '2026-11-29T19:15:00.000Z',
        category: 'FOCUS',
        status: 'completed',
        createdAt: '2026-11-29T18:00:00.000Z',
        updatedAt: '2026-11-29T19:15:00.000Z',
      },
      {
        id: 'b2',
        userId: 'u1',
        plannedStartAt: '2026-11-29T19:15:00.000Z',
        plannedEndAt: '2026-11-29T19:17:00.000Z',
        category: 'WALK',
        status: 'skipped',
        createdAt: '2026-11-29T18:00:00.000Z',
        updatedAt: '2026-11-29T19:16:00.000Z',
      },
    ];

    const sessions: TrackingSession[] = [
      {
        id: 's1',
        userId: 'u1',
        blockId: 'b1',
        category: 'FOCUS',
        actualStartAt: '2026-11-29T19:00:00.000Z',
        actualEndAt: '2026-11-29T19:20:00.000Z',
        actualDurationSeconds: 1200,
        status: 'completed',
        deviceId: 'd1',
        updatedAt: '2026-11-29T19:20:00.000Z',
      },
      {
        id: 's2',
        userId: 'u1',
        blockId: null,
        category: 'FOCUS',
        actualStartAt: '2026-11-29T20:00:00.000Z',
        actualEndAt: '2026-11-29T20:05:00.000Z',
        actualDurationSeconds: 300,
        status: 'interrupted',
        deviceId: 'd1',
        updatedAt: '2026-11-29T20:05:00.000Z',
      },
    ];

    const summaryKolkata = computeDailySummary('2026-11-30', blocks, sessions, 'Asia/Kolkata');
    expect(summaryKolkata.actualFocusSeconds).toBe(1200);
    expect(summaryKolkata.interruptedSessions).toBe(1);
    expect(summaryKolkata.skippedBlocks).toBe(1);
    expect(summaryKolkata.completionPercentage).toBe(50);

    const summaryUtc = computeDailySummary('2026-11-30', blocks, sessions, 'UTC');
    expect(summaryUtc.actualFocusSeconds).toBe(0);
    expect(summaryUtc.totalScheduledBlocks).toBe(0);
  });
});
