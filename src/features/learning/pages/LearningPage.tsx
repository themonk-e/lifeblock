import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart2,
  Check,
  Play,
  RotateCcw,
} from 'lucide-react';
import { formatDurationCompact } from '../../../core/timezone';
import { TrackingSession } from '../../../core/types';
import { BrutalButton, MetricCard } from '../../../components/BrutalPrimitives';
import { CURRICULUM_V1 } from '../data/curriculum';
import {
  LearningActivity,
  LearningActivityStatus,
  LearningNote,
  LearningProgram,
  LearningProgress,
  LearningSessionLink,
  PlannedLearningSession,
} from '../domain/learning.types';
import { LearningAnalyticsSummary } from '../services/learningAnalyticsService';
import { getActualSecondsForActivity } from '../services/learningTimeService';
import { LearningActivityDetail } from '../components/LearningActivityDetail';
import { LearningAnalyticsPanel } from '../components/LearningAnalyticsPanel';

interface LearningPageProps {
  program: LearningProgram | null;
  todayKey: string;
  plannedSessions: PlannedLearningSession[];
  progressList: LearningProgress[];
  sessionLinks: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  notes: LearningNote[];
  analytics: LearningAnalyticsSummary;
  activeConflictPrompt: {
    activityId: string;
    plannedSessionId: string;
    activeSession: TrackingSession;
  } | null;
  onDismissConflict: () => void;
  onConfirmSwitchSession: () => Promise<void>;
  onStartFocus: (activityId: string, plannedSessionId: string) => Promise<void>;
  onMarkStatus: (activityId: string, status: LearningActivityStatus) => Promise<void>;
  onReschedule: (
    session: PlannedLearningSession,
    newDate: string,
    reason: string
  ) => Promise<void>;
  onCarryForward: (session: PlannedLearningSession) => Promise<void>;
  onAddNote: (activityId: string, note: string) => Promise<void>;
  onUnlink: (linkId: string) => Promise<void>;
}

export function LearningPage({
  program,
  todayKey,
  plannedSessions,
  progressList,
  sessionLinks,
  trackingSessions,
  notes,
  analytics,
  activeConflictPrompt,
  onDismissConflict,
  onConfirmSwitchSession,
  onStartFocus,
  onMarkStatus,
  onReschedule,
  onCarryForward,
  onAddNote,
  onUnlink,
}: LearningPageProps) {
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const [showAnalytics, setShowAnalytics] = useState(false);

  const activityById = useMemo(
    () => new Map(CURRICULUM_V1.activities.map((a) => [a.id, a])),
    []
  );
  const progressByActivity = useMemo(
    () => new Map(progressList.map((p) => [p.activityId, p])),
    [progressList]
  );

  const todaySessions = useMemo(
    () =>
      plannedSessions
        .filter((s) => s.plannedDate === todayKey)
        .sort((a, b) => {
          const aa = activityById.get(a.activityId)?.displayOrder ?? 0;
          const bb = activityById.get(b.activityId)?.displayOrder ?? 0;
          return aa - bb;
        }),
    [plannedSessions, todayKey, activityById]
  );

  const missedSessions = useMemo(
    () =>
      plannedSessions
        .filter((s) => s.status === 'MISSED')
        .sort((a, b) => a.plannedDate.localeCompare(b.plannedDate)),
    [plannedSessions]
  );

  const currentWeek = useMemo(() => {
    const firstToday = todaySessions[0]
      ? activityById.get(todaySessions[0].activityId)?.weekNumber
      : undefined;
    if (firstToday) return firstToday;
    if (todayKey < CURRICULUM_V1.startDate) return 1;
    if (todayKey > CURRICULUM_V1.endDate) return 26;
    const diffDays = Math.floor(
      (new Date(`${todayKey}T00:00:00Z`).getTime() -
        new Date(`${CURRICULUM_V1.startDate}T00:00:00Z`).getTime()) /
        86400000
    );
    return Math.min(26, Math.max(1, Math.floor(diffDays / 7) + 1));
  }, [todaySessions, activityById, todayKey]);

  const nextSession = useMemo(
    () =>
      todaySessions.find((s) => {
        const st = progressByActivity.get(s.activityId)?.status ?? s.status;
        return st === 'NOT_STARTED' || st === 'IN_PROGRESS';
      }) ?? null,
    [todaySessions, progressByActivity]
  );

  const todayPlannedMinutes = todaySessions.reduce((sum, s) => sum + s.plannedMinutes, 0);
  const todayActualSeconds = todaySessions.reduce(
    (sum, s) =>
      sum +
      getActualSecondsForActivity({
        activityId: s.activityId,
        links: sessionLinks,
        trackingSessions,
      }),
    0
  );
  const todayCompletedMinutes = todaySessions.reduce((sum, s) => {
    const st = progressByActivity.get(s.activityId)?.status ?? s.status;
    return st === 'COMPLETED' ? sum + s.plannedMinutes : sum;
  }, 0);

  const selectedActivity: LearningActivity | null = selectedActivityId
    ? activityById.get(selectedActivityId) ?? null
    : null;
  const selectedPlannedSession = selectedActivity
    ? plannedSessions.find((s) => s.activityId === selectedActivity.id) ?? null
    : null;

  return (
    <div className="space-y-6">
      {/* Programme Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-2 border-ink pb-4">
        <div>
          <div className="text-xs font-black uppercase tracking-widest opacity-70">
            Week {currentWeek} of 26 • {todayKey}
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
            {program?.name ?? CURRICULUM_V1.programName}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          <div className="brutal-card-sm bg-white px-3 py-1.5 text-xs font-black tabular-nums">
            {analytics.coreCompletionPercentage}% • {analytics.remainingCoreHours.toFixed(1)}h left
          </div>
          <BrutalButton
            variant={showAnalytics ? 'primary' : 'default'}
            onClick={() => setShowAnalytics(!showAnalytics)}
          >
            <BarChart2 className="h-4 w-4" />
            {showAnalytics ? 'Hide Analytics' : 'Analytics'}
          </BrutalButton>
        </div>
      </div>

      {/* Active Session Conflict Prompt */}
      {activeConflictPrompt && (
        <div className="brutal-card bg-interrupted p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-black">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              A {activeConflictPrompt.activeSession.category} timer is already active. Complete it
              and switch to this learning activity?
            </span>
          </div>
          <div className="flex gap-2">
            <BrutalButton variant="primary" onClick={onConfirmSwitchSession}>
              Complete & Switch
            </BrutalButton>
            <BrutalButton variant="default" onClick={onDismissConflict}>
              Continue Current
            </BrutalButton>
          </div>
        </div>
      )}

      {/* Track Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="brutal-card bg-focus p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider">
              Applied AI Engineering
            </span>
            <span className="border-2 border-ink bg-white px-2 py-0.5 text-xs font-black tabular-nums">
              {analytics.appliedAi.completionPercentage}%
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-bold tabular-nums">
            <div>
              <div className="opacity-70 uppercase text-[10px]">Planned</div>
              <div className="text-base font-black">{analytics.appliedAi.plannedHours}h</div>
            </div>
            <div>
              <div className="opacity-70 uppercase text-[10px]">Completed</div>
              <div className="text-base font-black">
                {analytics.appliedAi.completedHours.toFixed(1)}h
              </div>
            </div>
            <div>
              <div className="opacity-70 uppercase text-[10px]">Remaining</div>
              <div className="text-base font-black">
                {analytics.appliedAi.remainingHours.toFixed(1)}h
              </div>
            </div>
          </div>
        </div>

        <div className="brutal-card bg-walk p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-black uppercase tracking-wider">System Design</span>
            <span className="border-2 border-ink bg-white px-2 py-0.5 text-xs font-black tabular-nums">
              {analytics.systemDesign.completionPercentage}%
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2 text-xs font-bold tabular-nums">
            <div>
              <div className="opacity-70 uppercase text-[10px]">Planned</div>
              <div className="text-base font-black">{analytics.systemDesign.plannedHours}h</div>
            </div>
            <div>
              <div className="opacity-70 uppercase text-[10px]">Completed</div>
              <div className="text-base font-black">
                {analytics.systemDesign.completedHours.toFixed(1)}h
              </div>
            </div>
            <div>
              <div className="opacity-70 uppercase text-[10px]">Remaining</div>
              <div className="text-base font-black">
                {analytics.systemDesign.remainingHours.toFixed(1)}h
              </div>
            </div>
          </div>
        </div>
      </div>

      {showAnalytics && <LearningAnalyticsPanel analytics={analytics} />}

      {/* Today's Hours Summary */}
      <div className="grid grid-cols-3 gap-3">
        <MetricCard
          label="Today Planned"
          value={`${(todayPlannedMinutes / 60).toFixed(1)}h`}
          sublabel={`${todaySessions.length} activities`}
        />
        <MetricCard
          label="Today Actual Focus"
          value={formatDurationCompact(todayActualSeconds)}
          tone="primary"
        />
        <MetricCard
          label="Today Remaining"
          value={`${Math.max(0, (todayPlannedMinutes - todayCompletedMinutes) / 60).toFixed(1)}h`}
          tone="break"
        />
      </div>

      {/* Clear Next Activity Banner */}
      {nextSession && (() => {
        const act = activityById.get(nextSession.activityId);
        if (!act) return null;
        return (
          <div className="brutal-card bg-white p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[11px] font-black uppercase text-primary">
                <ArrowRight className="h-3.5 w-3.5" /> Study Next ({act.plannedMinutes} min)
              </div>
              <div className="text-base sm:text-lg font-black">{act.title}</div>
              {act.subsectionName && (
                <div className="text-xs font-bold opacity-75">{act.subsectionName}</div>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <BrutalButton
                variant="primary"
                onClick={() => onStartFocus(act.id, nextSession.id)}
              >
                <Play className="h-3.5 w-3.5" /> Start Focus
              </BrutalButton>
              <BrutalButton variant="default" onClick={() => setSelectedActivityId(act.id)}>
                Open Details
              </BrutalButton>
            </div>
          </div>
        );
      })()}

      {/* Today's Learning Schedule */}
      <div className="space-y-2.5">
        <h2 className="text-sm font-black uppercase tracking-widest">
          Today&apos;s Learning Schedule ({todaySessions.length})
        </h2>

        {todaySessions.length === 0 ? (
          <div className="brutal-card bg-white p-4 text-xs font-bold opacity-75">
            No mandatory curriculum sessions scheduled for {todayKey}. Browse the Curriculum tab
            or carry forward from backlog below.
          </div>
        ) : (
          todaySessions.map((ps) => {
            const act = activityById.get(ps.activityId);
            if (!act) return null;
            const status = progressByActivity.get(act.id)?.status ?? ps.status;
            const actualSecs = getActualSecondsForActivity({
              activityId: act.id,
              links: sessionLinks,
              trackingSessions,
            });

            return (
              <div
                key={ps.id}
                className={`brutal-card-sm p-4 flex flex-wrap items-center justify-between gap-3 ${
                  status === 'COMPLETED'
                    ? 'bg-focus/50'
                    : act.trackCode === 'APPLIED_AI'
                      ? 'bg-white'
                      : 'bg-white'
                }`}
              >
                <div
                  className="flex-1 min-w-[220px] cursor-pointer"
                  onClick={() => setSelectedActivityId(act.id)}
                >
                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-black uppercase">
                    <span
                      className={`border border-ink px-1.5 py-0.5 ${
                        act.trackCode === 'APPLIED_AI' ? 'bg-focus' : 'bg-walk'
                      }`}
                    >
                      {act.trackCode === 'APPLIED_AI' ? 'AI' : 'SD'}
                    </span>
                    <span className="border border-ink bg-canvas px-1.5 py-0.5">
                      {act.activityType}
                    </span>
                    <span className="border border-ink bg-break px-1.5 py-0.5">{status}</span>
                    <span className="tabular-nums opacity-75">
                      Planned: {act.plannedMinutes}m • Actual: {formatDurationCompact(actualSecs)}
                    </span>
                  </div>
                  <div className="mt-1.5 text-sm font-black hover:underline">{act.title}</div>
                  {act.courseName && (
                    <div className="text-xs font-bold opacity-70">{act.courseName}</div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  <BrutalButton
                    variant="primary"
                    onClick={() => onStartFocus(act.id, ps.id)}
                  >
                    <Play className="h-3.5 w-3.5" /> Start Focus
                  </BrutalButton>
                  {status !== 'COMPLETED' && (
                    <BrutalButton
                      variant="focus"
                      onClick={() => onMarkStatus(act.id, 'COMPLETED')}
                    >
                      <Check className="h-3.5 w-3.5" /> Complete
                    </BrutalButton>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Backlog (Missed Tasks) */}
      {missedSessions.length > 0 && (
        <div className="brutal-card bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b-2 border-ink pb-2">
            <h2 className="text-sm font-black uppercase tracking-wider">
              Backlog — Missed Activities ({missedSessions.length})
            </h2>
            <span className="text-xs font-bold opacity-70">
              {analytics.backlogHours.toFixed(1)}h total
            </span>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto">
            {missedSessions.slice(0, 20).map((ms) => {
              const act = activityById.get(ms.activityId);
              if (!act) return null;
              return (
                <div
                  key={ms.id}
                  className="border-2 border-ink bg-interrupted/30 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-mono text-[11px] font-black">{ms.plannedDate}</div>
                    <div
                      className="text-xs font-black cursor-pointer hover:underline"
                      onClick={() => setSelectedActivityId(act.id)}
                    >
                      {act.title} ({act.plannedMinutes}m)
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <BrutalButton variant="primary" onClick={() => onCarryForward(ms)}>
                      <RotateCcw className="h-3 w-3" /> Carry to Today
                    </BrutalButton>
                    <BrutalButton
                      variant="default"
                      onClick={() => onMarkStatus(act.id, 'SKIPPED')}
                    >
                      Skip
                    </BrutalButton>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {selectedActivity && (
        <LearningActivityDetail
          activity={selectedActivity}
          plannedSession={selectedPlannedSession}
          status={
            progressByActivity.get(selectedActivity.id)?.status ??
            selectedPlannedSession?.status ??
            'NOT_STARTED'
          }
          links={sessionLinks}
          trackingSessions={trackingSessions}
          notes={notes.filter((n) => n.activityId === selectedActivity.id)}
          onStartFocus={async () => {
            if (selectedPlannedSession) {
              await onStartFocus(selectedActivity.id, selectedPlannedSession.id);
            }
          }}
          onMarkStatus={(st) => onMarkStatus(selectedActivity.id, st)}
          onReschedule={async (newDate, reason) => {
            if (selectedPlannedSession) {
              await onReschedule(selectedPlannedSession, newDate, reason);
            }
          }}
          onAddNote={(txt) => onAddNote(selectedActivity.id, txt)}
          onUnlink={onUnlink}
          onClose={() => setSelectedActivityId(null)}
        />
      )}
    </div>
  );
}
