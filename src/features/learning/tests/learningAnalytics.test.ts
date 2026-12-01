import { describe, expect, it } from 'vitest';
import { CURRICULUM_V1 } from '../data/curriculum';
import { computeLearningAnalytics } from '../services/learningAnalyticsService';
import { getActualSecondsForActivity } from '../services/learningTimeService';
import { TrackingSession } from '../../../core/types';
import { LearningProgress, LearningSessionLink } from '../domain/learning.types';

describe('learningAnalytics & session linking', () => {
  it('excludes optional stretch from 520h core completion and avoids double-counting linked focus sessions', () => {
    const act1 = CURRICULUM_V1.activities.find((a) => a.isMandatory && a.trackCode === 'APPLIED_AI')!;
    const progressList: LearningProgress[] = [
      {
        id: 'lp1',
        userId: 'u1',
        activityId: act1.id,
        status: 'COMPLETED',
        completedAt: '2026-12-02T12:00:00.000Z',
        completionNotes: null,
        evidenceUrl: null,
        updatedAt: '2026-12-02T12:00:00.000Z',
      },
    ];

    const trackingSessions: TrackingSession[] = [
      {
        id: 'ts1',
        userId: 'u1',
        blockId: null,
        category: 'FOCUS',
        actualStartAt: '2026-12-02T10:00:00.000Z',
        actualEndAt: '2026-12-02T10:45:00.000Z',
        actualDurationSeconds: 2700,
        status: 'completed',
        deviceId: 'd1',
        updatedAt: '2026-12-02T10:45:00.000Z',
      },
    ];

    // Even if duplicate links existed for same tracking session, time service dedupes by existingTrackingSessionId
    const links: LearningSessionLink[] = [
      {
        id: 'lnk1',
        userId: 'u1',
        plannedSessionId: 'ps1',
        activityId: act1.id,
        existingTrackingSessionId: 'ts1',
        linkedAt: '2026-12-02T10:00:00.000Z',
      },
      {
        id: 'lnk2',
        userId: 'u1',
        plannedSessionId: 'ps1',
        activityId: act1.id,
        existingTrackingSessionId: 'ts1',
        linkedAt: '2026-12-02T10:01:00.000Z',
      },
    ];

    expect(
      getActualSecondsForActivity({ activityId: act1.id, links, trackingSessions })
    ).toBe(2700);

    const summary = computeLearningAnalytics({
      seed: CURRICULUM_V1,
      plannedSessions: [],
      progressList,
      links,
      trackingSessions,
      optionalStretchSessions: [
        {
          id: 'opt1',
          userId: 'u1',
          programId: 'p1',
          activityId: null,
          plannedDate: '2026-12-06',
          plannedMinutes: 120,
          actualMinutes: 90,
          status: 'COMPLETED',
          updatedAt: '2026-12-06T18:00:00.000Z',
        },
      ],
    });

    expect(summary.totalCoreHours).toBe(520);
    expect(summary.completedCoreHours).toBeCloseTo(act1.plannedMinutes / 60, 5);
    expect(summary.optionalStretchHours).toBe(1.5);
    expect(summary.appliedAi.actualHours).toBeCloseTo(0.75, 5);
  });
});
