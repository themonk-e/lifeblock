import { useCallback, useEffect, useMemo, useState } from 'react';
import { getLocalDateKey } from '../../../core/timezone';
import { getActiveSession } from '../../../core/tracker';
import { DailyBlock, TrackingCategory, TrackingSession, UserSettings } from '../../../core/types';
import { runSyncCycle } from '../../../sync/syncEngine';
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
import { learningRepository } from '../repositories/learningRepository';
import { computeLearningAnalytics } from '../services/learningAnalyticsService';
import {
  carryForwardSession,
  detectMissedSessions,
  generatePlannedLearningSessions,
  regenerateFutureSessions,
  rescheduleLearningSession,
} from '../services/learningPlanner';

export function useLearning(params: {
  userId: string;
  settings: UserSettings | null;
  trackingSessions: TrackingSession[];
  onStartFocusBlock: (block: DailyBlock | null, category: TrackingCategory) => Promise<TrackingSession | null>;
  onCompleteActiveFocus: () => Promise<void>;
}) {
  const { userId, settings, trackingSessions, onStartFocusBlock, onCompleteActiveFocus } = params;
  const [loading, setLoading] = useState(true);
  const [program, setProgram] = useState<LearningProgram | null>(null);
  const [plannedSessions, setPlannedSessions] = useState<PlannedLearningSession[]>([]);
  const [progressList, setProgressList] = useState<LearningProgress[]>([]);
  const [sessionLinks, setSessionLinks] = useState<LearningSessionLink[]>([]);
  const [notes, setNotes] = useState<LearningNote[]>([]);
  const [optionalStretch, setOptionalStretch] = useState<OptionalStretchSession[]>([]);
  const [activeConflictPrompt, setActiveConflictPrompt] = useState<{
    activityId: string;
    plannedSessionId: string;
    activeSession: TrackingSession;
  } | null>(null);

  const timeZone = settings?.timezone ?? 'UTC';
  const todayKey = useMemo(
    () => getLocalDateKey(new Date().toISOString(), timeZone),
    [timeZone]
  );

  const reloadLearning = useCallback(async () => {
    if (!userId || !settings) return;
    const prog = await learningRepository.getOrCreateProgram(userId, settings.timezone);
    const [existingPlanned, existingProgress, links, allNotes, stretch] = await Promise.all([
      learningRepository.getPlannedSessions(userId),
      learningRepository.getAllProgress(userId),
      learningRepository.getAllSessionLinks(userId),
      learningRepository.getAllNotes(userId),
      learningRepository.getOptionalStretchSessions(userId),
    ]);

    const { toInsert, allSessions } = generatePlannedLearningSessions({
      userId,
      programId: prog.id,
      seed: CURRICULUM_V1,
      existingSessions: existingPlanned,
      progressList: existingProgress,
    });

    if (toInsert.length > 0) {
      // Save locally without flooding 520 sync items on first boot; user actions & progress sync immediately
      await learningRepository.savePlannedSessions(toInsert, false);
    }

    const progMap = new Map(existingProgress.map((p) => [p.activityId, p]));
    const missedUpdates = detectMissedSessions(allSessions, todayKey, progMap);
    if (missedUpdates.length > 0) {
      await learningRepository.savePlannedSessions(missedUpdates, true);
    }

    const finalPlanned = await learningRepository.getPlannedSessions(userId);
    setProgram(prog);
    setPlannedSessions(finalPlanned);
    setProgressList(existingProgress);
    setSessionLinks(links);
    setNotes(allNotes);
    setOptionalStretch(stretch);
    setLoading(false);
  }, [userId, settings, todayKey]);

  useEffect(() => {
    void reloadLearning();
  }, [reloadLearning]);

  const analytics = useMemo(
    () =>
      computeLearningAnalytics({
        seed: CURRICULUM_V1,
        plannedSessions,
        progressList,
        links: sessionLinks,
        trackingSessions,
        optionalStretchSessions: optionalStretch,
      }),
    [plannedSessions, progressList, sessionLinks, trackingSessions, optionalStretch]
  );

  const startFocusForActivity = useCallback(
    async (activityId: string, plannedSessionId: string) => {
      const currentActive = getActiveSession(trackingSessions);
      if (currentActive) {
        setActiveConflictPrompt({
          activityId,
          plannedSessionId,
          activeSession: currentActive,
        });
        return;
      }

      const created = await onStartFocusBlock(null, 'FOCUS');
      if (created) {
        await learningRepository.linkTrackingSession({
          userId,
          plannedSessionId,
          activityId,
          existingTrackingSessionId: created.id,
        });
        await learningRepository.upsertProgress({
          userId,
          activityId,
          status: 'IN_PROGRESS',
        });
        await reloadLearning();
        void runSyncCycle(userId);
      }
    },
    [trackingSessions, onStartFocusBlock, userId, reloadLearning]
  );

  const confirmSwitchActiveSession = useCallback(async () => {
    if (!activeConflictPrompt) return;
    const { activityId, plannedSessionId } = activeConflictPrompt;
    setActiveConflictPrompt(null);
    await onCompleteActiveFocus();
    const created = await onStartFocusBlock(null, 'FOCUS');
    if (created) {
      await learningRepository.linkTrackingSession({
        userId,
        plannedSessionId,
        activityId,
        existingTrackingSessionId: created.id,
      });
      await learningRepository.upsertProgress({
        userId,
        activityId,
        status: 'IN_PROGRESS',
      });
      await reloadLearning();
      void runSyncCycle(userId);
    }
  }, [activeConflictPrompt, onCompleteActiveFocus, onStartFocusBlock, userId, reloadLearning]);

  const markActivityStatus = useCallback(
    async (
      activityId: string,
      status: LearningActivityStatus,
      completionNotes?: string | null
    ) => {
      await learningRepository.upsertProgress({
        userId,
        activityId,
        status,
        completionNotes,
      });

      const matchingSessions = plannedSessions.filter((s) => s.activityId === activityId);
      if (matchingSessions.length > 0) {
        const now = new Date().toISOString();
        await learningRepository.savePlannedSessions(
          matchingSessions.map((s) => ({ ...s, status, updatedAt: now })),
          true
        );
      }
      await reloadLearning();
      void runSyncCycle(userId);
    },
    [userId, plannedSessions, reloadLearning]
  );

  const rescheduleSession = useCallback(
    async (session: PlannedLearningSession, newDate: string, reason: string) => {
      const updated = rescheduleLearningSession({
        session,
        newPlannedDate: newDate,
        reason,
      });
      await learningRepository.savePlannedSessions([updated], true);
      await reloadLearning();
      void runSyncCycle(userId);
    },
    [userId, reloadLearning]
  );

  const carryForwardToToday = useCallback(
    async (session: PlannedLearningSession) => {
      const updated = carryForwardSession({ session, targetDate: todayKey });
      await learningRepository.savePlannedSessions([updated], true);
      await reloadLearning();
      void runSyncCycle(userId);
    },
    [todayKey, userId, reloadLearning]
  );

  const addActivityNote = useCallback(
    async (activityId: string, text: string) => {
      if (!text.trim()) return;
      await learningRepository.addNote(userId, activityId, text.trim());
      await reloadLearning();
      void runSyncCycle(userId);
    },
    [userId, reloadLearning]
  );

  const unlinkSession = useCallback(
    async (linkId: string) => {
      await learningRepository.unlinkTrackingSession(linkId);
      await reloadLearning();
    },
    [reloadLearning]
  );

  const regenerateFuture = useCallback(async () => {
    const updated = regenerateFutureSessions({
      sessions: plannedSessions,
      seed: CURRICULUM_V1,
      todayDateKey: todayKey,
    });
    if (updated.length > 0) {
      await learningRepository.savePlannedSessions(updated, true);
      await reloadLearning();
    }
  }, [plannedSessions, todayKey, reloadLearning]);

  return {
    loading,
    program,
    todayKey,
    plannedSessions,
    progressList,
    sessionLinks,
    notes,
    optionalStretch,
    analytics,
    activeConflictPrompt,
    dismissConflictPrompt: () => setActiveConflictPrompt(null),
    confirmSwitchActiveSession,
    startFocusForActivity,
    markActivityStatus,
    rescheduleSession,
    carryForwardToToday,
    addActivityNote,
    unlinkSession,
    regenerateFuture,
  };
}
