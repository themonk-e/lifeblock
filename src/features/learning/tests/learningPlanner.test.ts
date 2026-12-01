import { describe, expect, it } from 'vitest';
import { CURRICULUM_V1 } from '../data/curriculum';
import {
  carryForwardSession,
  detectMissedSessions,
  generatePlannedLearningSessions,
  rescheduleLearningSession,
} from '../services/learningPlanner';

describe('learningPlanner', () => {
  it('generates planned sessions idempotently without duplicates', () => {
    const first = generatePlannedLearningSessions({
      userId: 'u1',
      programId: 'p1',
      seed: CURRICULUM_V1,
      existingSessions: [],
      progressList: [],
    });

    expect(first.toInsert).toHaveLength(520); // 546 total - 26 optional stretch

    const second = generatePlannedLearningSessions({
      userId: 'u1',
      programId: 'p1',
      seed: CURRICULUM_V1,
      existingSessions: first.allSessions,
      progressList: [],
    });

    expect(second.toInsert).toHaveLength(0);
    expect(second.allSessions).toHaveLength(520);
  });

  it('marks past uncompleted sessions as MISSED without moving future sessions, and supports carry-forward', () => {
    const { allSessions } = generatePlannedLearningSessions({
      userId: 'u1',
      programId: 'p1',
      seed: CURRICULUM_V1,
      existingSessions: [],
      progressList: [],
    });

    const missed = detectMissedSessions(allSessions, '2026-12-03', new Map());
    expect(missed.length).toBeGreaterThan(0);
    expect(missed.every((m) => m.plannedDate < '2026-12-03')).toBe(true);

    const carried = carryForwardSession({
      session: missed[0],
      targetDate: '2026-12-03',
    });
    expect(carried.plannedDate).toBe('2026-12-03');
    expect(carried.originalPlannedDate).toBe(missed[0].originalPlannedDate);
    expect(carried.isManuallyRescheduled).toBe(true);

    const rescheduled = rescheduleLearningSession({
      session: allSessions[10],
      newPlannedDate: '2026-12-10',
      reason: 'Travel day',
    });
    expect(rescheduled.rescheduleReason).toBe('Travel day');
  });
});
