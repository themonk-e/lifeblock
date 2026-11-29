import { describe, expect, it } from 'vitest';
import { DEFAULT_SCHEDULE_CONFIG, generateDailySchedule } from '../schedule';

describe('generateDailySchedule', () => {
  it('generates 28 focus blocks, 28 walk blocks, and 4m buffer for default 10:30-19:30 schedule', () => {
    const result = generateDailySchedule({
      dateKey: '2026-11-29',
      config: DEFAULT_SCHEDULE_CONFIG,
      timeZone: 'Asia/Kolkata',
      userId: 'user-1',
    });

    expect(result.totalFocusBlocks).toBe(28);
    expect(result.totalWalkBlocks).toBe(28);
    expect(result.blocks).toHaveLength(56);
    expect(result.remainingBufferMinutes).toBe(4);
    expect(result.lunch).not.toBeNull();
    expect(result.lunch?.durationMinutes).toBe(60);
  });

  it('excludes the lunch interval so no block overlaps 14:30-15:30', () => {
    const result = generateDailySchedule({
      dateKey: '2026-11-29',
      config: DEFAULT_SCHEDULE_CONFIG,
      timeZone: 'UTC',
      userId: 'user-1',
    });

    const lunchStart = new Date(result.lunch!.startAt).getTime();
    const lunchEnd = new Date(result.lunch!.endAt).getTime();

    for (const block of result.blocks) {
      const bStart = new Date(block.plannedStartAt).getTime();
      const bEnd = new Date(block.plannedEndAt).getTime();
      const overlaps = bStart < lunchEnd && bEnd > lunchStart;
      expect(overlaps).toBe(false);
    }
  });

  it('handles partial trailing windows as buffer without emitting truncated blocks', () => {
    const result = generateDailySchedule({
      dateKey: '2026-11-29',
      config: {
        startTime: '09:00',
        endTime: '09:25',
        focusDurationMinutes: 15,
        walkDurationMinutes: 2,
        lunchStart: '12:00',
        lunchEnd: '13:00',
      },
      timeZone: 'UTC',
      userId: 'user-1',
    });

    // 15m FOCUS + 2m WALK = 17m; remaining 8m < 15m FOCUS -> 8m buffer
    expect(result.totalFocusBlocks).toBe(1);
    expect(result.totalWalkBlocks).toBe(1);
    expect(result.remainingBufferMinutes).toBe(8);
  });
});
