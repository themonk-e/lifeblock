import { useCallback, useEffect, useState } from 'react';
import {
  DailyBlock,
  ScheduleTemplate,
  SessionStatus,
  TrackingCategory,
  TrackingSession,
  UserSettings,
} from '../core/types';
import { formatLocalTime, getLocalDateKey } from '../core/timezone';
import { getActiveSession, getNextPendingBlock } from '../core/tracker';
import { computeDailySummary } from '../core/analytics';
import { repository } from '../db/repository';
import { SyncConflict } from '../db/database';
import { getSyncStatus, runSyncCycle, SyncStatus } from '../sync/syncEngine';
import { drainWidgetPendingActions, pushWidgetSnapshot } from '../bridge/widgetBridge';
import { supabase } from '../sync/supabaseClient';

export function useLedger() {
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string>('');
  const [settings, setSettings] = useState<UserSettings | null>(null);
  const [templates, setTemplates] = useState<ScheduleTemplate[]>([]);
  const [blocks, setBlocks] = useState<DailyBlock[]>([]);
  const [sessions, setSessions] = useState<TrackingSession[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus | null>(null);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const reloadAll = useCallback(async () => {
    let activeUid = await repository.getActiveUserId();
    let isAuthenticated = false;
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.user?.id) {
        activeUid = data.session.user.id;
        isAuthenticated = true;
        await repository.setActiveUserId(activeUid);
      }
    }

    const loadedSettings = await repository.getOrCreateSettings(activeUid);
    const todayKey = getLocalDateKey(new Date().toISOString(), loadedSettings.timezone);

    // Pull/push with Supabase before generating today's schedule so devices share the same block IDs
    if (isAuthenticated && (typeof navigator === 'undefined' || navigator.onLine)) {
      await runSyncCycle(activeUid);
    }

    // Drain any native Android widget actions recorded while app was backgrounded
    const widgetActions = await drainWidgetPendingActions();
    for (const act of widgetActions) {
      try {
        if (act.action === 'START') {
          const allBlocks = await repository.getAllBlocks(activeUid);
          const targetBlock = act.blockId
            ? allBlocks.find((b) => b.id === act.blockId) ?? null
            : null;
          await repository.startBlockTracking({
            userId: activeUid,
            block: targetBlock,
            category: act.category,
            nowIso: act.timestampUtc,
          });
        } else if (act.action === 'COMPLETE') {
          await repository.completeActiveSession({
            userId: activeUid,
            nowIso: act.timestampUtc,
          });
        }
      } catch {
        // Ignore stale widget conflicts
      }
    }

    await repository.ensureScheduleForDate(activeUid, todayKey, loadedSettings);

    // Push newly generated schedule blocks if authenticated & online
    if (isAuthenticated && (typeof navigator === 'undefined' || navigator.onLine)) {
      const pendingNow = await repository.getPendingSyncCount();
      if (pendingNow > 0) {
        await runSyncCycle(activeUid);
      }
    }

    const [loadedTemplates, allBlocks, allSessions, sStatus, loadedConflicts] =
      await Promise.all([
        repository.getTemplates(activeUid),
        repository.getAllBlocks(activeUid),
        repository.getAllSessions(activeUid),
        getSyncStatus(),
        repository.getConflicts(),
      ]);

    setUserId(activeUid);
    setSettings(loadedSettings);
    setTemplates(loadedTemplates);
    setBlocks(allBlocks);
    setSessions(allSessions);
    setSyncStatus(sStatus);
    setConflicts(loadedConflicts);
    setLoading(false);

    // Push updated snapshot to Android compact widget
    const activeSession = getActiveSession(allSessions);
    const todayBlocks = allBlocks.filter(
      (b) => getLocalDateKey(b.plannedStartAt, loadedSettings.timezone) === todayKey
    );
    const nextBlock = getNextPendingBlock(todayBlocks);
    const todaySummary = computeDailySummary(
      todayKey,
      allBlocks,
      allSessions,
      loadedSettings.timezone
    );

    await pushWidgetSnapshot({
      isActive: Boolean(activeSession),
      activeSessionId: activeSession?.id ?? null,
      activeCategory: activeSession?.category ?? null,
      activeStartAt: activeSession?.actualStartAt ?? null,
      nextBlockId: nextBlock?.id ?? null,
      nextCategory: nextBlock?.category ?? null,
      nextPlannedStartLabel: nextBlock
        ? formatLocalTime(nextBlock.plannedStartAt, loadedSettings.timezone)
        : null,
      nextPlannedEndLabel: nextBlock
        ? formatLocalTime(nextBlock.plannedEndAt, loadedSettings.timezone)
        : null,
      todayFocusSeconds: todaySummary.actualFocusSeconds,
      todayWalkSeconds: todaySummary.actualWalkSeconds,
      updatedAt: new Date().toISOString(),
    });
  }, []);

  useEffect(() => {
    void reloadAll();

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        void reloadAll();
      }
    };

    window.addEventListener('focus', handleVisibilityOrFocus);
    window.addEventListener('online', handleVisibilityOrFocus);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('online', handleVisibilityOrFocus);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, [reloadAll]);

  const triggerSync = useCallback(async () => {
    if (!userId) return;
    await runSyncCycle(userId);
    await reloadAll();
  }, [userId, reloadAll]);

  const startBlock = useCallback(
    async (
      block: DailyBlock | null,
      category: TrackingCategory
    ): Promise<TrackingSession | null> => {
      setErrorBanner(null);
      try {
        const res = await repository.startBlockTracking({ userId, block, category });
        await reloadAll();
        void runSyncCycle(userId);
        return res.session;
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to start session.');
        return null;
      }
    },
    [userId, reloadAll]
  );

  const completeActive = useCallback(async () => {
    setErrorBanner(null);
    await repository.completeActiveSession({ userId });
    await reloadAll();
    void runSyncCycle(userId);
  }, [userId, reloadAll]);

  const interruptActive = useCallback(async () => {
    setErrorBanner(null);
    await repository.interruptActiveSession({ userId });
    await reloadAll();
    void runSyncCycle(userId);
  }, [userId, reloadAll]);

  const skipPlanned = useCallback(
    async (block: DailyBlock) => {
      setErrorBanner(null);
      await repository.skipPlannedBlock(block);
      await reloadAll();
      void runSyncCycle(userId);
    },
    [userId, reloadAll]
  );

  const resumeBlock = useCallback(
    async (block: DailyBlock) => {
      setErrorBanner(null);
      try {
        await repository.resumeBlock({ userId, block });
        await reloadAll();
        void runSyncCycle(userId);
      } catch (err) {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to resume block.');
      }
    },
    [userId, reloadAll]
  );

  const editSession = useCallback(
    async (params: {
      session: TrackingSession;
      actualStartAt: string;
      actualEndAt: string;
      category: TrackingCategory;
      status: Exclude<SessionStatus, 'active'>;
    }) => {
      await repository.updateHistoricalSession(params);
      await reloadAll();
      void runSyncCycle(userId);
    },
    [userId, reloadAll]
  );

  const saveSettings = useCallback(
    async (updated: UserSettings) => {
      await repository.saveSettings(updated);
      await reloadAll();
      void runSyncCycle(userId);
    },
    [userId, reloadAll]
  );

  const saveTemplate = useCallback(
    async (template: ScheduleTemplate) => {
      await repository.saveTemplate(template);
      await reloadAll();
      void runSyncCycle(userId);
    },
    [userId, reloadAll]
  );

  return {
    loading,
    userId,
    settings,
    templates,
    blocks,
    sessions,
    syncStatus,
    conflicts,
    errorBanner,
    clearError: () => setErrorBanner(null),
    reloadAll,
    triggerSync,
    startBlock,
    completeActive,
    interruptActive,
    skipPlanned,
    resumeBlock,
    editSession,
    saveSettings,
    saveTemplate,
  };
}
