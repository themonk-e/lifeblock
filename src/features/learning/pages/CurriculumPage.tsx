import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink } from 'lucide-react';
import { TrackingSession } from '../../../core/types';
import { CURRICULUM_V1 } from '../data/curriculum';
import {
  LearningActivity,
  LearningActivityStatus,
  LearningActivityType,
  LearningNote,
  LearningProgress,
  LearningSessionLink,
  LearningTrackCode,
  PlannedLearningSession,
} from '../domain/learning.types';
import { LearningActivityDetail } from '../components/LearningActivityDetail';

interface CurriculumPageProps {
  plannedSessions: PlannedLearningSession[];
  progressList: LearningProgress[];
  sessionLinks: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  notes: LearningNote[];
  onStartFocus: (activityId: string, plannedSessionId: string) => Promise<void>;
  onMarkStatus: (activityId: string, status: LearningActivityStatus) => Promise<void>;
  onReschedule: (
    session: PlannedLearningSession,
    newDate: string,
    reason: string
  ) => Promise<void>;
  onAddNote: (activityId: string, note: string) => Promise<void>;
  onUnlink: (linkId: string) => Promise<void>;
}

export function CurriculumPage({
  plannedSessions,
  progressList,
  sessionLinks,
  trackingSessions,
  notes,
  onStartFocus,
  onMarkStatus,
  onReschedule,
  onAddNote,
  onUnlink,
}: CurriculumPageProps) {
  const [trackFilter, setTrackFilter] = useState<'ALL' | LearningTrackCode>('ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'COURSE' | 'PRACTICAL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | LearningActivityStatus>('ALL');
  const [expandedWeeks, setExpandedWeeks] = useState<Set<number>>(() => new Set([1]));
  const [selectedActivity, setSelectedActivity] = useState<LearningActivity | null>(null);

  const progressMap = useMemo(
    () => new Map(progressList.map((p) => [p.activityId, p])),
    [progressList]
  );
  const plannedMap = useMemo(
    () => new Map(plannedSessions.map((s) => [s.activityId, s])),
    [plannedSessions]
  );

  const toggleWeek = (w: number) => {
    setExpandedWeeks((prev) => {
      const next = new Set(prev);
      if (next.has(w)) next.delete(w);
      else next.add(w);
      return next;
    });
  };

  const filteredActivities = useMemo(() => {
    return CURRICULUM_V1.activities.filter((act) => {
      if (trackFilter !== 'ALL' && act.trackCode !== trackFilter) return false;
      if (typeFilter === 'COURSE' && act.activityType !== 'COURSE') return false;
      if (typeFilter === 'PRACTICAL' && act.activityType === 'COURSE') return false;
      const st = progressMap.get(act.id)?.status ?? plannedMap.get(act.id)?.status ?? 'NOT_STARTED';
      if (statusFilter !== 'ALL' && st !== statusFilter) return false;
      return true;
    });
  }, [trackFilter, typeFilter, statusFilter, progressMap, plannedMap]);

  const activitiesByWeek = useMemo(() => {
    const map = new Map<number, LearningActivity[]>();
    for (const a of filteredActivities) {
      const arr = map.get(a.weekNumber) ?? [];
      arr.push(a);
      map.set(a.weekNumber, arr);
    }
    return map;
  }, [filteredActivities]);

  const weekNumbers = Array.from({ length: 26 }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-ink pb-4">
        <div className="text-xs font-black uppercase tracking-widest opacity-70">
          26-Week Programme • 520 Core Hours
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Curriculum</h1>
      </div>

      {/* Filters */}
      <div className="brutal-card bg-white p-4 flex flex-wrap gap-3 items-center">
        <select
          value={trackFilter}
          onChange={(e) => setTrackFilter(e.target.value as 'ALL' | LearningTrackCode)}
          className="border-2 border-ink bg-canvas px-2.5 py-1.5 text-xs font-black uppercase"
        >
          <option value="ALL">All Tracks</option>
          <option value="APPLIED_AI">Applied AI (260h)</option>
          <option value="SYSTEM_DESIGN">System Design (260h)</option>
        </select>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'COURSE' | 'PRACTICAL')}
          className="border-2 border-ink bg-canvas px-2.5 py-1.5 text-xs font-black uppercase"
        >
          <option value="ALL">Course + Practical</option>
          <option value="COURSE">Educative Courses Only (157h)</option>
          <option value="PRACTICAL">Practical Work Only (363h)</option>
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | LearningActivityStatus)}
          className="border-2 border-ink bg-canvas px-2.5 py-1.5 text-xs font-black uppercase"
        >
          <option value="ALL">All Statuses</option>
          <option value="NOT_STARTED">Not Started</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="COMPLETED">Completed</option>
          <option value="MISSED">Missed</option>
          <option value="SKIPPED">Skipped</option>
        </select>

        <span className="ml-auto text-xs font-black tabular-nums opacity-70">
          {filteredActivities.length} activities shown
        </span>
      </div>

      {/* Weeks Accordion */}
      <div className="space-y-3">
        {weekNumbers.map((wk) => {
          const weekActs = activitiesByWeek.get(wk) ?? [];
          if (weekActs.length === 0) return null;
          const isOpen = expandedWeeks.has(wk);
          const aiMod = CURRICULUM_V1.modules.find(
            (m) => m.weekNumber === wk && m.trackCode === 'APPLIED_AI'
          );
          const sdMod = CURRICULUM_V1.modules.find(
            (m) => m.weekNumber === wk && m.trackCode === 'SYSTEM_DESIGN'
          );

          return (
            <div key={wk} className="brutal-card bg-white">
              <button
                type="button"
                onClick={() => toggleWeek(wk)}
                className="w-full px-4 py-3 flex items-center justify-between text-left hover:bg-canvas"
              >
                <div>
                  <div className="flex items-center gap-2">
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4" />
                    ) : (
                      <ChevronRight className="h-4 w-4" />
                    )}
                    <span className="text-sm font-black uppercase">Week {wk}</span>
                    <span className="font-mono text-xs opacity-70">
                      {aiMod?.startDate} → {aiMod?.endDate}
                    </span>
                  </div>
                  <div className="mt-1 pl-6 text-xs font-bold opacity-75">
                    {aiMod?.title} • {sdMod?.title}
                  </div>
                </div>
                <span className="border-2 border-ink bg-canvas px-2 py-0.5 text-xs font-black tabular-nums">
                  {weekActs.length} items
                </span>
              </button>

              {isOpen && (
                <div className="border-t-2 border-ink p-3 space-y-2 bg-canvas">
                  {weekActs.map((act) => {
                    const st =
                      progressMap.get(act.id)?.status ??
                      plannedMap.get(act.id)?.status ??
                      'NOT_STARTED';
                    const typeBadge: Record<LearningActivityType, string> = {
                      COURSE: 'bg-break',
                      CODING: 'bg-focus',
                      EXPERIMENT: 'bg-focus',
                      PROJECT: 'bg-primary text-white',
                      SYSTEM_DESIGN: 'bg-walk',
                      REVISION: 'bg-muted',
                      MOCK_INTERVIEW: 'bg-walk',
                      DOCUMENTATION: 'bg-muted',
                    };

                    return (
                      <div
                        key={act.id}
                        className="border-2 border-ink bg-white px-3 py-2.5 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div
                          className="flex-1 min-w-[220px] cursor-pointer"
                          onClick={() => setSelectedActivity(act)}
                        >
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-black uppercase">
                            <span className="font-mono">{act.activityDate}</span>
                            <span
                              className={`border border-ink px-1.5 py-0.5 ${
                                act.trackCode === 'APPLIED_AI' ? 'bg-focus' : 'bg-walk'
                              }`}
                            >
                              {act.trackCode === 'APPLIED_AI' ? 'AI' : 'SD'}
                            </span>
                            <span className={`border border-ink px-1.5 py-0.5 ${typeBadge[act.activityType]}`}>
                              {act.activityType}
                            </span>
                            {!act.isMandatory && (
                              <span className="border border-ink bg-muted px-1.5 py-0.5">
                                OPTIONAL STRETCH
                              </span>
                            )}
                            <span className="border border-ink bg-canvas px-1.5 py-0.5">{st}</span>
                          </div>
                          <div className="mt-1 text-xs sm:text-sm font-black hover:underline">
                            {act.title} ({act.plannedMinutes}m)
                          </div>
                        </div>

                        {act.courseUrl && (
                          <a
                            href={act.courseUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="brutal-btn bg-white px-2.5 py-1 text-[11px] font-black uppercase inline-flex items-center gap-1"
                          >
                            Course <ExternalLink className="h-3 w-3" />
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {selectedActivity && (
        <LearningActivityDetail
          activity={selectedActivity}
          plannedSession={plannedMap.get(selectedActivity.id) ?? null}
          status={
            progressMap.get(selectedActivity.id)?.status ??
            plannedMap.get(selectedActivity.id)?.status ??
            'NOT_STARTED'
          }
          links={sessionLinks}
          trackingSessions={trackingSessions}
          notes={notes.filter((n) => n.activityId === selectedActivity.id)}
          onStartFocus={async () => {
            const ps = plannedMap.get(selectedActivity.id);
            if (ps) await onStartFocus(selectedActivity.id, ps.id);
          }}
          onMarkStatus={(st) => onMarkStatus(selectedActivity.id, st)}
          onReschedule={async (newDate, reason) => {
            const ps = plannedMap.get(selectedActivity.id);
            if (ps) await onReschedule(ps, newDate, reason);
          }}
          onAddNote={(txt) => onAddNote(selectedActivity.id, txt)}
          onUnlink={onUnlink}
          onClose={() => setSelectedActivity(null)}
        />
      )}
    </div>
  );
}
