import { db, LifeBlockDatabase } from '../../../db/database';
import { CURRICULUM_V1 } from '../data/curriculum';
import {
  LearningActivityStatus,
  LearningNote,
  LearningProgram,
  LearningProgress,
  LearningSessionLink,
  OptionalStretchSession,
  PlannedLearningSession,
} from '../domain/learning.types';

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

export class LearningRepository {
  constructor(private readonly database: LifeBlockDatabase = db) {}

  async getOrCreateProgram(userId: string, timezone: string): Promise<LearningProgram> {
    const existing = await this.database.learningPrograms
      .where('userId')
      .equals(userId)
      .first();
    if (existing) return existing;

    const now = new Date().toISOString();
    const program: LearningProgram = {
      id: generateUuid(),
      userId,
      name: CURRICULUM_V1.programName,
      startDate: CURRICULUM_V1.startDate,
      endDate: CURRICULUM_V1.endDate,
      timezone,
      totalCoreHours: CURRICULUM_V1.totalCoreHours,
      weeklyCoreHours: CURRICULUM_V1.weeklyCoreHours,
      curriculumVersion: CURRICULUM_V1.version,
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    };

    await this.database.transaction(
      'rw',
      this.database.learningPrograms,
      this.database.syncQueue,
      async () => {
        await this.database.learningPrograms.put(program);
        await this.database.syncQueue.add({
          entityType: 'learning_programs',
          entityId: program.id,
          operation: 'upsert',
          payload: program as unknown as Record<string, unknown>,
          baseUpdatedAt: null,
          createdAt: now,
          status: 'pending',
        });
      }
    );

    return program;
  }

  async getPlannedSessions(userId: string): Promise<PlannedLearningSession[]> {
    return this.database.plannedLearningSessions.where('userId').equals(userId).toArray();
  }

  async savePlannedSessions(
    sessions: PlannedLearningSession[],
    queueSync = true
  ): Promise<void> {
    if (sessions.length === 0) return;
    const now = new Date().toISOString();
    await this.database.transaction(
      'rw',
      this.database.plannedLearningSessions,
      this.database.syncQueue,
      async () => {
        await this.database.plannedLearningSessions.bulkPut(sessions);
        if (queueSync) {
          for (const s of sessions) {
            await this.database.syncQueue.add({
              entityType: 'planned_learning_sessions',
              entityId: s.id,
              operation: 'upsert',
              payload: s as unknown as Record<string, unknown>,
              baseUpdatedAt: null,
              createdAt: now,
              status: 'pending',
            });
          }
        }
      }
    );
  }

  async getAllProgress(userId: string): Promise<LearningProgress[]> {
    return this.database.learningProgress.where('userId').equals(userId).toArray();
  }

  async upsertProgress(params: {
    userId: string;
    activityId: string;
    status: LearningActivityStatus;
    completionNotes?: string | null;
    evidenceUrl?: string | null;
  }): Promise<LearningProgress> {
    const now = new Date().toISOString();
    const existing = await this.database.learningProgress
      .where('[userId+activityId]')
      .equals([params.userId, params.activityId])
      .first();

    const record: LearningProgress = {
      id: existing?.id ?? generateUuid(),
      userId: params.userId,
      activityId: params.activityId,
      status: params.status,
      completedAt: params.status === 'COMPLETED' ? now : existing?.completedAt ?? null,
      completionNotes:
        params.completionNotes !== undefined
          ? params.completionNotes
          : existing?.completionNotes ?? null,
      evidenceUrl:
        params.evidenceUrl !== undefined
          ? params.evidenceUrl
          : existing?.evidenceUrl ?? null,
      updatedAt: now,
    };

    await this.database.transaction(
      'rw',
      this.database.learningProgress,
      this.database.syncQueue,
      async () => {
        await this.database.learningProgress.put(record);
        await this.database.syncQueue.add({
          entityType: 'learning_progress',
          entityId: record.id,
          operation: 'upsert',
          payload: record as unknown as Record<string, unknown>,
          baseUpdatedAt: existing?.updatedAt ?? null,
          createdAt: now,
          status: 'pending',
        });
      }
    );

    return record;
  }

  async getAllSessionLinks(userId: string): Promise<LearningSessionLink[]> {
    return this.database.learningSessionLinks.where('userId').equals(userId).toArray();
  }

  async linkTrackingSession(params: {
    userId: string;
    plannedSessionId: string;
    activityId: string;
    existingTrackingSessionId: string;
  }): Promise<LearningSessionLink> {
    const existing = (await this.getAllSessionLinks(params.userId)).find(
      (l) => l.existingTrackingSessionId === params.existingTrackingSessionId
    );

    const now = new Date().toISOString();
    const link: LearningSessionLink = {
      id: existing?.id ?? generateUuid(),
      userId: params.userId,
      plannedSessionId: params.plannedSessionId,
      activityId: params.activityId,
      existingTrackingSessionId: params.existingTrackingSessionId,
      linkedAt: now,
    };

    await this.database.transaction(
      'rw',
      this.database.learningSessionLinks,
      this.database.syncQueue,
      async () => {
        await this.database.learningSessionLinks.put(link);
        await this.database.syncQueue.add({
          entityType: 'learning_session_links',
          entityId: link.id,
          operation: 'upsert',
          payload: link as unknown as Record<string, unknown>,
          baseUpdatedAt: null,
          createdAt: now,
          status: 'pending',
        });
      }
    );

    return link;
  }

  async unlinkTrackingSession(linkId: string): Promise<void> {
    await this.database.learningSessionLinks.delete(linkId);
  }

  async getNotesForActivity(userId: string, activityId: string): Promise<LearningNote[]> {
    return (await this.database.learningNotes.where('userId').equals(userId).toArray())
      .filter((n) => n.activityId === activityId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async getAllNotes(userId: string): Promise<LearningNote[]> {
    return this.database.learningNotes.where('userId').equals(userId).toArray();
  }

  async addNote(userId: string, activityId: string, note: string): Promise<LearningNote> {
    const now = new Date().toISOString();
    const record: LearningNote = {
      id: generateUuid(),
      userId,
      activityId,
      note,
      createdAt: now,
      updatedAt: now,
    };

    await this.database.transaction(
      'rw',
      this.database.learningNotes,
      this.database.syncQueue,
      async () => {
        await this.database.learningNotes.put(record);
        await this.database.syncQueue.add({
          entityType: 'learning_notes',
          entityId: record.id,
          operation: 'upsert',
          payload: record as unknown as Record<string, unknown>,
          baseUpdatedAt: null,
          createdAt: now,
          status: 'pending',
        });
      }
    );

    return record;
  }

  async getOptionalStretchSessions(userId: string): Promise<OptionalStretchSession[]> {
    return this.database.optionalStretchSessions.where('userId').equals(userId).toArray();
  }

  async saveOptionalStretchSession(session: OptionalStretchSession): Promise<void> {
    const now = new Date().toISOString();
    const updated = { ...session, updatedAt: now };
    await this.database.transaction(
      'rw',
      this.database.optionalStretchSessions,
      this.database.syncQueue,
      async () => {
        await this.database.optionalStretchSessions.put(updated);
        await this.database.syncQueue.add({
          entityType: 'optional_stretch_sessions',
          entityId: updated.id,
          operation: 'upsert',
          payload: updated as unknown as Record<string, unknown>,
          baseUpdatedAt: session.updatedAt,
          createdAt: now,
          status: 'pending',
        });
      }
    );
  }
}

export const learningRepository = new LearningRepository(db);
