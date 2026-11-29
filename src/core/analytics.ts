import {
  DailyBlock,
  DailySummary,
  LifetimeAnalytics,
  PeriodAnalytics,
  PeriodFilter,
  TrackingSession,
} from './types';
import {
  addDaysToDateKey,
  getDayOfWeekFromDateKey,
  getLocalDateKey,
} from './timezone';

/**
 * Computes daily metrics grouped by the user's local timezone.
 * - FOCUS: sum of completed focus session durations
 * - WALK: sum of completed walking session durations
 * - Interrupted sessions are counted separately
 * - Skipped blocks contribute 0 duration
 * - Completion % = completed planned blocks / total scheduled blocks
 */
export function computeDailySummary(
  dateKey: string,
  blocks: DailyBlock[],
  sessions: TrackingSession[],
  timeZone: string
): DailySummary {
  const dayBlocks = blocks.filter(
    (b) => getLocalDateKey(b.plannedStartAt, timeZone) === dateKey
  );
  const daySessions = sessions.filter(
    (s) => getLocalDateKey(s.actualStartAt, timeZone) === dateKey
  );

  let actualFocusSeconds = 0;
  let actualWalkSeconds = 0;
  let interruptedSessions = 0;

  for (const s of daySessions) {
    if (s.status === 'completed') {
      if (s.category === 'FOCUS') {
        actualFocusSeconds += s.actualDurationSeconds;
      } else {
        actualWalkSeconds += s.actualDurationSeconds;
      }
    } else if (s.status === 'interrupted') {
      interruptedSessions += 1;
    }
  }

  const completedFocusBlocks = dayBlocks.filter(
    (b) => b.category === 'FOCUS' && b.status === 'completed'
  ).length;
  const completedWalkBlocks = dayBlocks.filter(
    (b) => b.category === 'WALK' && b.status === 'completed'
  ).length;
  const skippedBlocks = dayBlocks.filter((b) => b.status === 'skipped').length;

  const totalScheduledBlocks = dayBlocks.length;
  const completedPlannedBlocks = completedFocusBlocks + completedWalkBlocks;
  const completionPercentage =
    totalScheduledBlocks > 0
      ? Math.round((completedPlannedBlocks / totalScheduledBlocks) * 100)
      : 0;

  return {
    dateKey,
    actualFocusSeconds,
    actualWalkSeconds,
    completedFocusBlocks,
    completedWalkBlocks,
    totalScheduledBlocks,
    completedPlannedBlocks,
    skippedBlocks,
    interruptedSessions,
    completionPercentage,
  };
}

export function getPeriodRange(
  filter: PeriodFilter,
  anchorDateKey: string
): { startDateKey: string; endDateKey: string; dateKeys: string[] } {
  let startDateKey = anchorDateKey;
  let endDateKey = anchorDateKey;

  if (filter === 'WEEK') {
    const dow = getDayOfWeekFromDateKey(anchorDateKey); // 0 Sun..6 Sat
    const mondayOffset = dow === 0 ? -6 : 1 - dow;
    startDateKey = addDaysToDateKey(anchorDateKey, mondayOffset);
    endDateKey = addDaysToDateKey(startDateKey, 6);
  } else if (filter === 'MONTH') {
    const [y, m] = anchorDateKey.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    startDateKey = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-01`;
    endDateKey = `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;
  } else if (filter === 'YEAR') {
    const [y] = anchorDateKey.split('-').map(Number);
    startDateKey = `${String(y).padStart(4, '0')}-01-01`;
    endDateKey = `${String(y).padStart(4, '0')}-12-31`;
  }

  const dateKeys: string[] = [];
  let cursor = startDateKey;
  while (cursor <= endDateKey) {
    dateKeys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
  }

  return { startDateKey, endDateKey, dateKeys };
}

export function computePeriodAnalytics(
  filter: PeriodFilter,
  anchorDateKey: string,
  blocks: DailyBlock[],
  sessions: TrackingSession[],
  timeZone: string
): PeriodAnalytics {
  const { startDateKey, endDateKey, dateKeys } = getPeriodRange(filter, anchorDateKey);

  const dailyBreakdown = dateKeys.map((dk) =>
    computeDailySummary(dk, blocks, sessions, timeZone)
  );

  let actualFocusSeconds = 0;
  let actualWalkSeconds = 0;
  let completedFocusBlocks = 0;
  let completedWalkBlocks = 0;
  let interruptedSessions = 0;
  let skippedBlocks = 0;
  let totalScheduledBlocks = 0;
  let completedPlannedBlocks = 0;

  for (const day of dailyBreakdown) {
    actualFocusSeconds += day.actualFocusSeconds;
    actualWalkSeconds += day.actualWalkSeconds;
    completedFocusBlocks += day.completedFocusBlocks;
    completedWalkBlocks += day.completedWalkBlocks;
    interruptedSessions += day.interruptedSessions;
    skippedBlocks += day.skippedBlocks;
    totalScheduledBlocks += day.totalScheduledBlocks;
    completedPlannedBlocks += day.completedPlannedBlocks;
  }

  const completionPercentage =
    totalScheduledBlocks > 0
      ? Math.round((completedPlannedBlocks / totalScheduledBlocks) * 100)
      : 0;

  return {
    filter,
    startDateKey,
    endDateKey,
    actualFocusSeconds,
    actualWalkSeconds,
    completedFocusBlocks,
    completedWalkBlocks,
    interruptedSessions,
    skippedBlocks,
    totalScheduledBlocks,
    completedPlannedBlocks,
    completionPercentage,
    dailyBreakdown,
  };
}

export function computeLifetimeAnalytics(
  blocks: DailyBlock[],
  sessions: TrackingSession[],
  timeZone: string
): LifetimeAnalytics {
  const dayMap = new Map<
    string,
    { focusSeconds: number; walkSeconds: number; completedBlocks: number }
  >();

  let lifetimeFocusSeconds = 0;
  let lifetimeWalkSeconds = 0;
  let totalInterruptedSessions = 0;

  for (const s of sessions) {
    const dk = getLocalDateKey(s.actualStartAt, timeZone);
    const entry = dayMap.get(dk) ?? { focusSeconds: 0, walkSeconds: 0, completedBlocks: 0 };

    if (s.status === 'completed') {
      if (s.category === 'FOCUS') {
        entry.focusSeconds += s.actualDurationSeconds;
        lifetimeFocusSeconds += s.actualDurationSeconds;
      } else {
        entry.walkSeconds += s.actualDurationSeconds;
        lifetimeWalkSeconds += s.actualDurationSeconds;
      }
      dayMap.set(dk, entry);
    } else if (s.status === 'interrupted') {
      totalInterruptedSessions += 1;
    }
  }

  let totalCompletedBlocks = 0;
  for (const b of blocks) {
    if (b.status === 'completed') {
      totalCompletedBlocks += 1;
      const dk = getLocalDateKey(b.plannedStartAt, timeZone);
      const entry = dayMap.get(dk) ?? { focusSeconds: 0, walkSeconds: 0, completedBlocks: 0 };
      entry.completedBlocks += 1;
      dayMap.set(dk, entry);
    }
  }

  const dailyHeatmap = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([dateKey, vals]) => ({
      dateKey,
      ...vals,
    }));

  return {
    totalTrackedDays: dayMap.size,
    lifetimeFocusSeconds,
    lifetimeWalkSeconds,
    totalCompletedBlocks,
    totalInterruptedSessions,
    dailyHeatmap,
  };
}
