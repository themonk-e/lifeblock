import { describe, expect, it } from 'vitest';
import {
  ActiveSessionConflictError,
  completeSession,
  editHistoricalSession,
  interruptSession,
  resumeInterruptedBlock,
  skipBlock,
  startBlock,
} from '../tracker';
import { DailyBlock } from '../types';

const sampleBlock: DailyBlock = {
  id: 'block-1',
  userId: 'user-1',
  plannedStartAt: '2026-11-29T10:30:00.000Z',
  plannedEndAt: '2026-11-29T10:45:00.000Z',
  category: 'FOCUS',
  status: 'pending',
  createdAt: '2026-11-29T10:00:00.000Z',
  updatedAt: '2026-11-29T10:00:00.000Z',
};

describe('manual tracking engine', () => {
  it('records actual duration from timestamps (15m planned vs 22m actual)', () => {
    const started = startBlock({
      userId: 'user-1',
      deviceId: 'dev-1',
      block: sampleBlock,
      category: 'FOCUS',
      existingSessions: [],
      nowIso: '2026-11-29T10:30:00.000Z',
      sessionId: 'sess-1',
    });

    const finished = completeSession({
      activeSession: started.session,
      associatedBlock: started.updatedBlock,
      nowIso: '2026-11-29T10:52:00.000Z',
    });

    expect(finished.session.status).toBe('completed');
    expect(finished.session.actualDurationSeconds).toBe(22 * 60);
    expect(finished.updatedBlock?.status).toBe('completed');
  });

  it('prevents starting a second block while one is active', () => {
    const started = startBlock({
      userId: 'user-1',
      deviceId: 'dev-1',
      block: sampleBlock,
      category: 'FOCUS',
      existingSessions: [],
      nowIso: '2026-11-29T10:30:00.000Z',
    });

    expect(() =>
      startBlock({
        userId: 'user-1',
        deviceId: 'dev-1',
        block: null,
        category: 'WALK',
        existingSessions: [started.session],
        nowIso: '2026-11-29T10:35:00.000Z',
      })
    ).toThrow(ActiveSessionConflictError);
  });

  it('supports interrupt and resume while preserving the interrupted session', () => {
    const started = startBlock({
      userId: 'user-1',
      deviceId: 'dev-1',
      block: sampleBlock,
      category: 'FOCUS',
      existingSessions: [],
      nowIso: '2026-11-29T10:30:00.000Z',
      sessionId: 'sess-int',
    });

    const interrupted = interruptSession({
      activeSession: started.session,
      associatedBlock: started.updatedBlock,
      nowIso: '2026-11-29T10:35:00.000Z',
    });

    expect(interrupted.session.status).toBe('interrupted');
    expect(interrupted.session.actualDurationSeconds).toBe(300);
    expect(interrupted.updatedBlock?.status).toBe('interrupted');

    const resumed = resumeInterruptedBlock({
      userId: 'user-1',
      deviceId: 'dev-1',
      block: interrupted.updatedBlock!,
      existingSessions: [interrupted.session],
      nowIso: '2026-11-29T10:40:00.000Z',
      sessionId: 'sess-resumed',
    });

    expect(resumed.session.status).toBe('active');
    expect(resumed.session.id).toBe('sess-resumed');
  });

  it('marks skipped blocks with zero actual duration and edits historical sessions cleanly', () => {
    const skipped = skipBlock(sampleBlock, '2026-11-29T10:31:00.000Z');
    expect(skipped.status).toBe('skipped');

    const edited = editHistoricalSession({
      session: {
        id: 'sess-1',
        userId: 'user-1',
        blockId: 'block-1',
        category: 'FOCUS',
        actualStartAt: '2026-11-29T10:30:00.000Z',
        actualEndAt: '2026-11-29T10:45:00.000Z',
        actualDurationSeconds: 900,
        status: 'completed',
        deviceId: 'dev-1',
        updatedAt: '2026-11-29T10:45:00.000Z',
      },
      actualStartAt: '2026-11-29T10:30:00.000Z',
      actualEndAt: '2026-11-29T10:50:00.000Z',
      category: 'FOCUS',
      status: 'completed',
    });

    expect(edited.actualDurationSeconds).toBe(1200);
  });
});
