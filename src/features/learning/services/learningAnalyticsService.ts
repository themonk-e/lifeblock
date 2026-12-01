import { TrackingSession } from '../../../core/types';
import {
  CurriculumSeed,
  LearningProgress,
  LearningSessionLink,
  LearningTrackCode,
  OptionalStretchSession,
  PlannedLearningSession,
} from '../domain/learning.types';
import { getTotalLinkedLearningSeconds } from './learningTimeService';

export interface TrackSummaryMetrics {
  trackCode: LearningTrackCode;
  plannedHours: number;
  completedHours: number;
  remainingHours: number;
  actualHours: number;
  completionPercentage: number;
  plannedCourseHours: number;
  actualCourseHours: number;
  completedCourseHours: number;
  plannedPracticalHours: number;
  actualPracticalHours: number;
  completedPracticalHours: number;
}

export interface LearningAnalyticsSummary {
  totalCoreHours: number;
  completedCoreHours: number;
  remainingCoreHours: number;
  actualCoreHours: number;
  coreCompletionPercentage: number;
  appliedAi: TrackSummaryMetrics;
  systemDesign: TrackSummaryMetrics;
  backlogHours: number;
  optionalStretchHours: number;
  weeklyCompletion: Array<{
    weekNumber: number;
    plannedHours: number;
    completedHours: number;
    completionPercentage: number;
  }>;
}

function computeTrackMetrics(params: {
  trackCode: LearningTrackCode;
  seed: CurriculumSeed;
  progressByActivity: Map<string, LearningProgress>;
  links: LearningSessionLink[];
  trackingSessions: TrackingSession[];
}): TrackSummaryMetrics {
  const { trackCode, seed, progressByActivity, links, trackingSessions } = params;
  const acts = seed.activities.filter((a) => a.isMandatory && a.trackCode === trackCode);

  let plannedMin = 0;
  let completedMin = 0;
  let plannedCourseMin = 0;
  let completedCourseMin = 0;
  let plannedPracMin = 0;
  let completedPracMin = 0;

  const courseIds = new Set<string>();
  const pracIds = new Set<string>();

  for (const a of acts) {
    const isDone = progressByActivity.get(a.id)?.status === 'COMPLETED';
    plannedMin += a.plannedMinutes;
    if (isDone) completedMin += a.plannedMinutes;

    if (a.activityType === 'COURSE') {
      courseIds.add(a.id);
      plannedCourseMin += a.plannedMinutes;
      if (isDone) completedCourseMin += a.plannedMinutes;
    } else {
      pracIds.add(a.id);
      plannedPracMin += a.plannedMinutes;
      if (isDone) completedPracMin += a.plannedMinutes;
    }
  }

  const actualCourseHours =
    getTotalLinkedLearningSeconds({ activityIds: courseIds, links, trackingSessions }) / 3600;
  const actualPracticalHours =
    getTotalLinkedLearningSeconds({ activityIds: pracIds, links, trackingSessions }) / 3600;

  const plannedHours = plannedMin / 60;
  const completedHours = completedMin / 60;

  return {
    trackCode,
    plannedHours,
    completedHours,
    remainingHours: Math.max(0, plannedHours - completedHours),
    actualHours: actualCourseHours + actualPracticalHours,
    completionPercentage: plannedMin > 0 ? Math.round((completedMin / plannedMin) * 1000) / 10 : 0,
    plannedCourseHours: plannedCourseMin / 60,
    actualCourseHours,
    completedCourseHours: completedCourseMin / 60,
    plannedPracticalHours: plannedPracMin / 60,
    actualPracticalHours,
    completedPracticalHours: completedPracMin / 60,
  };
}

export function computeLearningAnalytics(params: {
  seed: CurriculumSeed;
  plannedSessions: PlannedLearningSession[];
  progressList: LearningProgress[];
  links: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  optionalStretchSessions: OptionalStretchSession[];
}): LearningAnalyticsSummary {
  const {
    seed,
    plannedSessions,
    progressList,
    links,
    trackingSessions,
    optionalStretchSessions,
  } = params;

  const progressByActivity = new Map(progressList.map((p) => [p.activityId, p]));

  const appliedAi = computeTrackMetrics({
    trackCode: 'APPLIED_AI',
    seed,
    progressByActivity,
    links,
    trackingSessions,
  });

  const systemDesign = computeTrackMetrics({
    trackCode: 'SYSTEM_DESIGN',
    seed,
    progressByActivity,
    links,
    trackingSessions,
  });

  const totalCoreHours = appliedAi.plannedHours + systemDesign.plannedHours;
  const completedCoreHours = appliedAi.completedHours + systemDesign.completedHours;
  const actualCoreHours = appliedAi.actualHours + systemDesign.actualHours;

  let backlogMin = 0;
  for (const s of plannedSessions) {
    if (s.status === 'MISSED') {
      backlogMin += s.plannedMinutes;
    }
  }

  const optionalStretchMin = optionalStretchSessions.reduce(
    (sum, s) => sum + (s.actualMinutes || 0),
    0
  );

  const weeklyCompletion: LearningAnalyticsSummary['weeklyCompletion'] = [];
  for (let w = 1; w <= seed.totalWeeks; w++) {
    const wActs = seed.activities.filter((a) => a.isMandatory && a.weekNumber === w);
    const wPlannedMin = wActs.reduce((sum, a) => sum + a.plannedMinutes, 0);
    const wDoneMin = wActs.reduce(
      (sum, a) =>
        sum + (progressByActivity.get(a.id)?.status === 'COMPLETED' ? a.plannedMinutes : 0),
      0
    );
    weeklyCompletion.push({
      weekNumber: w,
      plannedHours: wPlannedMin / 60,
      completedHours: wDoneMin / 60,
      completionPercentage:
        wPlannedMin > 0 ? Math.round((wDoneMin / wPlannedMin) * 1000) / 10 : 0,
    });
  }

  return {
    totalCoreHours,
    completedCoreHours,
    remainingCoreHours: Math.max(0, totalCoreHours - completedCoreHours),
    actualCoreHours,
    coreCompletionPercentage:
      totalCoreHours > 0 ? Math.round((completedCoreHours / totalCoreHours) * 1000) / 10 : 0,
    appliedAi,
    systemDesign,
    backlogHours: backlogMin / 60,
    optionalStretchHours: optionalStretchMin / 60,
    weeklyCompletion,
  };
}
