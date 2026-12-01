import { getElapsedSeconds } from '../../../core/tracker';
import { TrackingSession } from '../../../core/types';
import { LearningSessionLink } from '../domain/learning.types';

/**
 * Derives actual learning seconds strictly from linked existing FOCUS TrackingSessions.
 * Never double-counts a TrackingSession even if queried across activities.
 */
export function getActualSecondsForActivity(params: {
  activityId: string;
  links: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  nowIso?: string;
}): number {
  const { activityId, links, trackingSessions, nowIso = new Date().toISOString() } = params;
  const sessionMap = new Map(trackingSessions.map((s) => [s.id, s]));
  const seenSessionIds = new Set<string>();
  let totalSeconds = 0;

  for (const link of links) {
    if (link.activityId !== activityId) continue;
    if (seenSessionIds.has(link.existingTrackingSessionId)) continue;
    seenSessionIds.add(link.existingTrackingSessionId);

    const ts = sessionMap.get(link.existingTrackingSessionId);
    if (!ts) continue;

    if (ts.status === 'active') {
      totalSeconds += getElapsedSeconds(ts, nowIso);
    } else {
      totalSeconds += ts.actualDurationSeconds;
    }
  }

  return totalSeconds;
}

export function getTotalLinkedLearningSeconds(params: {
  activityIds: Set<string>;
  links: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  nowIso?: string;
}): number {
  const { activityIds, links, trackingSessions, nowIso = new Date().toISOString() } = params;
  const sessionMap = new Map(trackingSessions.map((s) => [s.id, s]));
  const seenSessionIds = new Set<string>();
  let totalSeconds = 0;

  for (const link of links) {
    if (!activityIds.has(link.activityId)) continue;
    if (seenSessionIds.has(link.existingTrackingSessionId)) continue;
    seenSessionIds.add(link.existingTrackingSessionId);

    const ts = sessionMap.get(link.existingTrackingSessionId);
    if (!ts) continue;

    totalSeconds += ts.status === 'active'
      ? getElapsedSeconds(ts, nowIso)
      : ts.actualDurationSeconds;
  }

  return totalSeconds;
}
