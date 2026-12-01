import {
  CurriculumSeed,
  LearningProgress,
  PlannedLearningSession,
} from '../domain/learning.types';

function deterministicUuid(seedStr: string): string {
  // Deterministic UUID v4-formatted hash from userId + activityId + date
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < seedStr.length; i++) {
    const ch = seedStr.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 0x01000193);
    h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, '0');
  const a = hex(h1);
  const b = hex(h2);
  const c = hex(h1 ^ h2);
  const d = hex(Math.imul(h1, 31) ^ h2);
  return `${a}-${b.slice(0, 4)}-4${b.slice(5, 8)}-8${c.slice(1, 4)}-${c.slice(4, 8)}${d}`;
}

/**
 * Deterministically and idempotently generates PlannedLearningSession rows
 * from curriculum seed data, preserving existing completed or manually rescheduled sessions.
 */
export function generatePlannedLearningSessions(params: {
  userId: string;
  programId: string;
  seed: CurriculumSeed;
  existingSessions: PlannedLearningSession[];
  progressList: LearningProgress[];
  nowIso?: string;
}): {
  toInsert: PlannedLearningSession[];
  allSessions: PlannedLearningSession[];
} {
  const {
    userId,
    programId,
    seed,
    existingSessions,
    progressList,
    nowIso = new Date().toISOString(),
  } = params;

  const existingByKey = new Map<string, PlannedLearningSession>();
  for (const s of existingSessions) {
    existingByKey.set(`${s.activityId}::${s.originalPlannedDate}`, s);
  }

  const progressByActivity = new Map<string, LearningProgress>();
  for (const p of progressList) {
    progressByActivity.set(p.activityId, p);
  }

  const toInsert: PlannedLearningSession[] = [];
  const allSessions: PlannedLearningSession[] = [...existingSessions];

  for (const act of seed.activities) {
    if (!act.isMandatory) continue;

    const key = `${act.id}::${act.activityDate}`;
    if (existingByKey.has(key)) {
      continue;
    }

    const prog = progressByActivity.get(act.id);
    const created: PlannedLearningSession = {
      id: deterministicUuid(`${userId}::${act.id}::${act.activityDate}`),
      userId,
      programId,
      activityId: act.id,
      plannedDate: act.activityDate,
      plannedStartTime: null,
      plannedEndTime: null,
      plannedMinutes: act.plannedMinutes,
      status: prog?.status ?? 'NOT_STARTED',
      originalPlannedDate: act.activityDate,
      isManuallyRescheduled: false,
      rescheduleReason: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    toInsert.push(created);
    allSessions.push(created);
  }

  return { toInsert, allSessions };
}

/**
 * Marks past-day uncompleted sessions as MISSED without moving future sessions.
 */
export function detectMissedSessions(
  sessions: PlannedLearningSession[],
  todayDateKey: string,
  progressMap: Map<string, LearningProgress>,
  nowIso = new Date().toISOString()
): PlannedLearningSession[] {
  const updated: PlannedLearningSession[] = [];
  for (const s of sessions) {
    const progStatus = progressMap.get(s.activityId)?.status ?? s.status;
    if (
      s.plannedDate < todayDateKey &&
      (progStatus === 'NOT_STARTED' || progStatus === 'IN_PROGRESS') &&
      s.status !== 'MISSED'
    ) {
      updated.push({
        ...s,
        status: 'MISSED',
        updatedAt: nowIso,
      });
    }
  }
  return updated;
}

export function rescheduleLearningSession(params: {
  session: PlannedLearningSession;
  newPlannedDate: string;
  reason: string;
  nowIso?: string;
}): PlannedLearningSession {
  const { session, newPlannedDate, reason, nowIso = new Date().toISOString() } = params;
  return {
    ...session,
    plannedDate: newPlannedDate,
    status: session.status === 'MISSED' ? 'NOT_STARTED' : 'RESCHEDULED',
    isManuallyRescheduled: true,
    rescheduleReason: reason.trim() || 'Manually rescheduled',
    updatedAt: nowIso,
  };
}

export function carryForwardSession(params: {
  session: PlannedLearningSession;
  targetDate: string;
  nowIso?: string;
}): PlannedLearningSession {
  return rescheduleLearningSession({
    session: params.session,
    newPlannedDate: params.targetDate,
    reason: 'Carried forward from backlog',
    nowIso: params.nowIso,
  });
}

/**
 * Recalculates only future, unstarted, non-manually-rescheduled sessions
 * when the user explicitly requests regeneration.
 */
export function regenerateFutureSessions(params: {
  sessions: PlannedLearningSession[];
  seed: CurriculumSeed;
  todayDateKey: string;
  nowIso?: string;
}): PlannedLearningSession[] {
  const { sessions, seed, todayDateKey, nowIso = new Date().toISOString() } = params;
  const activityById = new Map(seed.activities.map((a) => [a.id, a]));
  const updated: PlannedLearningSession[] = [];

  for (const s of sessions) {
    if (
      s.plannedDate > todayDateKey &&
      s.status === 'NOT_STARTED' &&
      !s.isManuallyRescheduled
    ) {
      const act = activityById.get(s.activityId);
      if (act) {
        updated.push({
          ...s,
          plannedDate: act.activityDate,
          plannedMinutes: act.plannedMinutes,
          updatedAt: nowIso,
        });
      }
    }
  }
  return updated;
}
