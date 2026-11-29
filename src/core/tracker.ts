import {
  DailyBlock,
  SessionStatus,
  TrackingCategory,
  TrackingSession,
} from './types';

export class ActiveSessionConflictError extends Error {
  public readonly activeSession: TrackingSession;

  constructor(activeSession: TrackingSession) {
    super('An active tracking session is already in progress. Resolve it before starting another.');
    this.name = 'ActiveSessionConflictError';
    this.activeSession = activeSession;
  }
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function calculateDurationSeconds(startIso: string, endIso: string): number {
  const startMs = new Date(startIso).getTime();
  const endMs = new Date(endIso).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) {
    return 0;
  }
  return Math.max(0, Math.round((endMs - startMs) / 1000));
}

export function getActiveSession(sessions: TrackingSession[]): TrackingSession | null {
  return sessions.find((s) => s.status === 'active') ?? null;
}

export function getElapsedSeconds(session: TrackingSession, nowIso: string): number {
  if (session.status !== 'active' && session.actualEndAt) {
    return session.actualDurationSeconds;
  }
  return calculateDurationSeconds(session.actualStartAt, nowIso);
}

export function getNextPendingBlock(blocks: DailyBlock[]): DailyBlock | null {
  const sorted = [...blocks].sort(
    (a, b) => new Date(a.plannedStartAt).getTime() - new Date(b.plannedStartAt).getTime()
  );
  return sorted.find((b) => b.status === 'pending') ?? null;
}

export interface StartResult {
  session: TrackingSession;
  updatedBlock: DailyBlock | null;
}

/**
 * Rule 1, 2, 3, 12: Enforces single active session and records actualStartAt.
 */
export function startBlock(params: {
  userId: string;
  deviceId: string;
  block: DailyBlock | null;
  category: TrackingCategory;
  existingSessions: TrackingSession[];
  nowIso?: string;
  sessionId?: string;
}): StartResult {
  const {
    userId,
    deviceId,
    block,
    category,
    existingSessions,
    nowIso = new Date().toISOString(),
    sessionId = generateUuid(),
  } = params;

  const active = getActiveSession(existingSessions);
  if (active) {
    throw new ActiveSessionConflictError(active);
  }

  const session: TrackingSession = {
    id: sessionId,
    userId,
    blockId: block ? block.id : null,
    category: block ? block.category : category,
    actualStartAt: nowIso,
    actualEndAt: null,
    actualDurationSeconds: 0,
    status: 'active',
    deviceId,
    updatedAt: nowIso,
  };

  const updatedBlock: DailyBlock | null = block
    ? {
        ...block,
        status: 'active',
        updatedAt: nowIso,
      }
    : null;

  return { session, updatedBlock };
}

export interface FinishResult {
  session: TrackingSession;
  updatedBlock: DailyBlock | null;
}

/**
 * Rule 4, 5, 6, 7: Completes an active session and computes duration from timestamps.
 * Never automatically starts the next block.
 */
export function completeSession(params: {
  activeSession: TrackingSession;
  associatedBlock: DailyBlock | null;
  nowIso?: string;
}): FinishResult {
  const { activeSession, associatedBlock, nowIso = new Date().toISOString() } = params;

  const durationSeconds = calculateDurationSeconds(activeSession.actualStartAt, nowIso);
  const session: TrackingSession = {
    ...activeSession,
    actualEndAt: nowIso,
    actualDurationSeconds: durationSeconds,
    status: 'completed',
    updatedAt: nowIso,
  };

  const updatedBlock: DailyBlock | null = associatedBlock
    ? {
        ...associatedBlock,
        status: 'completed',
        updatedAt: nowIso,
      }
    : null;

  return { session, updatedBlock };
}

/**
 * Rule 9: Interrupts an active session, preserving elapsed actual duration separately.
 */
export function interruptSession(params: {
  activeSession: TrackingSession;
  associatedBlock: DailyBlock | null;
  nowIso?: string;
}): FinishResult {
  const { activeSession, associatedBlock, nowIso = new Date().toISOString() } = params;

  const durationSeconds = calculateDurationSeconds(activeSession.actualStartAt, nowIso);
  const session: TrackingSession = {
    ...activeSession,
    actualEndAt: nowIso,
    actualDurationSeconds: durationSeconds,
    status: 'interrupted',
    updatedAt: nowIso,
  };

  const updatedBlock: DailyBlock | null = associatedBlock
    ? {
        ...associatedBlock,
        status: 'interrupted',
        updatedAt: nowIso,
      }
    : null;

  return { session, updatedBlock };
}

/**
 * Rule 8: Skipped blocks count as zero actual duration.
 */
export function skipBlock(block: DailyBlock, nowIso = new Date().toISOString()): DailyBlock {
  return {
    ...block,
    status: 'skipped',
    updatedAt: nowIso,
  };
}

/**
 * Resumes an interrupted block by creating a fresh active session linked to that block,
 * preserving the prior interrupted session in the ledger.
 */
export function resumeInterruptedBlock(params: {
  userId: string;
  deviceId: string;
  block: DailyBlock;
  existingSessions: TrackingSession[];
  nowIso?: string;
  sessionId?: string;
}): StartResult {
  return startBlock({
    userId: params.userId,
    deviceId: params.deviceId,
    block: params.block,
    category: params.block.category,
    existingSessions: params.existingSessions,
    nowIso: params.nowIso,
    sessionId: params.sessionId,
  });
}

/**
 * Edits a historical session and recalculates actualDurationSeconds from timestamps.
 */
export function editHistoricalSession(params: {
  session: TrackingSession;
  actualStartAt: string;
  actualEndAt: string;
  category: TrackingCategory;
  status: Exclude<SessionStatus, 'active'>;
  nowIso?: string;
}): TrackingSession {
  const { session, actualStartAt, actualEndAt, category, status, nowIso = new Date().toISOString() } = params;

  if (new Date(actualEndAt).getTime() < new Date(actualStartAt).getTime()) {
    throw new Error('Actual end time cannot be earlier than actual start time.');
  }

  return {
    ...session,
    actualStartAt,
    actualEndAt,
    category,
    status,
    actualDurationSeconds: calculateDurationSeconds(actualStartAt, actualEndAt),
    updatedAt: nowIso,
  };
}
