import { useState } from 'react';
import { ExternalLink, Play, Check, SkipForward, Calendar, X, Unlink } from 'lucide-react';
import { formatDurationCompact } from '../../../core/timezone';
import { TrackingSession } from '../../../core/types';
import { BrutalButton } from '../../../components/BrutalPrimitives';
import {
  LearningActivity,
  LearningActivityStatus,
  LearningNote,
  LearningSessionLink,
  PlannedLearningSession,
} from '../domain/learning.types';
import { getActualSecondsForActivity } from '../services/learningTimeService';

interface LearningActivityDetailProps {
  activity: LearningActivity;
  plannedSession: PlannedLearningSession | null;
  status: LearningActivityStatus;
  links: LearningSessionLink[];
  trackingSessions: TrackingSession[];
  notes: LearningNote[];
  onStartFocus: () => Promise<void>;
  onMarkStatus: (status: LearningActivityStatus) => Promise<void>;
  onReschedule: (newDate: string, reason: string) => Promise<void>;
  onAddNote: (note: string) => Promise<void>;
  onUnlink: (linkId: string) => Promise<void>;
  onClose: () => void;
}

export function LearningActivityDetail({
  activity,
  plannedSession,
  status,
  links,
  trackingSessions,
  notes,
  onStartFocus,
  onMarkStatus,
  onReschedule,
  onAddNote,
  onUnlink,
  onClose,
}: LearningActivityDetailProps) {
  const [noteInput, setNoteInput] = useState('');
  const [rescheduleDate, setRescheduleDate] = useState(
    plannedSession?.plannedDate ?? activity.activityDate
  );
  const [rescheduleReason, setRescheduleReason] = useState('');
  const [showReschedule, setShowReschedule] = useState(false);

  const activityLinks = links.filter((l) => l.activityId === activity.id);
  const actualSeconds = getActualSecondsForActivity({
    activityId: activity.id,
    links,
    trackingSessions,
  });

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    await onAddNote(noteInput);
    setNoteInput('');
  };

  const handleRescheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onReschedule(rescheduleDate, rescheduleReason);
    setShowReschedule(false);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 overflow-y-auto">
      <div className="brutal-card w-full max-w-2xl bg-white p-5 my-8 space-y-4">
        <div className="flex items-start justify-between gap-3 border-b-2 border-ink pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-black uppercase">
              <span
                className={`border-2 border-ink px-2 py-0.5 ${
                  activity.trackCode === 'APPLIED_AI' ? 'bg-focus' : 'bg-walk'
                }`}
              >
                {activity.trackCode === 'APPLIED_AI' ? 'Applied AI' : 'System Design'}
              </span>
              <span className="border border-ink bg-canvas px-2 py-0.5">
                Week {activity.weekNumber}
              </span>
              <span className="border border-ink bg-canvas px-2 py-0.5">
                {activity.activityType}
              </span>
              <span className="border border-ink bg-break px-2 py-0.5">{status}</span>
            </div>
            <h2 className="mt-2 text-lg sm:text-xl font-black tracking-tight">
              {activity.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="brutal-btn bg-white p-1.5"
            aria-label="Close detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs font-bold">
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Planned Duration</div>
            <div className="tabular-nums font-black">{activity.plannedMinutes} min</div>
          </div>
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Actual Focus Time</div>
            <div className="tabular-nums font-black">{formatDurationCompact(actualSeconds)}</div>
          </div>
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Scheduled Date</div>
            <div className="font-mono font-black">
              {plannedSession?.plannedDate ?? activity.activityDate}
            </div>
          </div>
        </div>

        {(activity.courseName || activity.subsectionName) && (
          <div className="border-2 border-ink bg-canvas p-3 space-y-1 text-xs">
            {activity.courseName && (
              <div>
                <span className="font-black uppercase">Course: </span>
                <span className="font-bold">{activity.courseName}</span>
              </div>
            )}
            {activity.subsectionName && (
              <div>
                <span className="font-black uppercase">Subsection: </span>
                <span className="font-bold">{activity.subsectionName}</span>
              </div>
            )}
            {activity.courseUrl && (
              <a
                href={activity.courseUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-black text-primary underline pt-1"
              >
                Open in Educative <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
        )}

        <div className="space-y-2 text-xs">
          <div className="border-2 border-ink p-3 bg-white">
            <div className="font-black uppercase mb-1">Instructions & Objective</div>
            <p className="font-medium leading-relaxed">{activity.instructions}</p>
          </div>
          <div className="border-2 border-ink p-3 bg-white">
            <div className="font-black uppercase mb-1">Expected Completion Evidence</div>
            <p className="font-medium leading-relaxed">{activity.expectedEvidence}</p>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-2 border-t-2 border-ink pt-3">
          <BrutalButton variant="primary" onClick={onStartFocus}>
            <Play className="h-3.5 w-3.5" />
            Start Focus
          </BrutalButton>
          <BrutalButton variant="focus" onClick={() => onMarkStatus('COMPLETED')}>
            <Check className="h-3.5 w-3.5" />
            Mark Completed
          </BrutalButton>
          <BrutalButton variant="walk" onClick={() => onMarkStatus('PARTIALLY_COMPLETED')}>
            Partial
          </BrutalButton>
          <BrutalButton variant="default" onClick={() => setShowReschedule(!showReschedule)}>
            <Calendar className="h-3.5 w-3.5" />
            Reschedule
          </BrutalButton>
          <BrutalButton variant="default" onClick={() => onMarkStatus('SKIPPED')}>
            <SkipForward className="h-3.5 w-3.5" />
            Skip
          </BrutalButton>
        </div>

        {showReschedule && (
          <form
            onSubmit={handleRescheduleSubmit}
            className="border-2 border-ink bg-canvas p-3 flex flex-wrap items-end gap-2"
          >
            <label className="text-xs font-black uppercase">
              New Date
              <input
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="mt-1 block border-2 border-ink bg-white px-2 py-1 font-mono text-xs"
                required
              />
            </label>
            <label className="flex-1 min-w-[180px] text-xs font-black uppercase">
              Reason
              <input
                type="text"
                value={rescheduleReason}
                onChange={(e) => setRescheduleReason(e.target.value)}
                placeholder="e.g. Work conflict"
                className="mt-1 block w-full border-2 border-ink bg-white px-2 py-1 text-xs"
              />
            </label>
            <BrutalButton type="submit" variant="primary">
              Save Date
            </BrutalButton>
          </form>
        )}

        {/* Linked Focus Sessions */}
        {activityLinks.length > 0 && (
          <div className="border-2 border-ink bg-canvas p-3">
            <div className="text-xs font-black uppercase mb-2">
              Linked Focus Sessions ({activityLinks.length})
            </div>
            <div className="space-y-1.5">
              {activityLinks.map((lnk) => {
                const ts = trackingSessions.find((s) => s.id === lnk.existingTrackingSessionId);
                return (
                  <div
                    key={lnk.id}
                    className="flex items-center justify-between border border-ink bg-white px-2.5 py-1.5 text-xs font-bold"
                  >
                    <span className="tabular-nums">
                      {ts ? formatDurationCompact(ts.actualDurationSeconds) : 'Linked session'} (
                      {ts?.status ?? 'active'})
                    </span>
                    <button
                      type="button"
                      onClick={() => onUnlink(lnk.id)}
                      className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-ink hover:text-primary"
                    >
                      <Unlink className="h-3 w-3" /> Unlink
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Notes */}
        <div className="border-t-2 border-ink pt-3 space-y-2">
          <div className="text-xs font-black uppercase">Study Notes</div>
          <form onSubmit={handleAddNote} className="flex gap-2">
            <input
              type="text"
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Add takeaway, link to repo/diagram, or quiz reflection..."
              className="flex-1 border-2 border-ink bg-canvas px-3 py-1.5 text-xs font-bold"
            />
            <BrutalButton type="submit" variant="default">
              Add Note
            </BrutalButton>
          </form>
          {notes.length > 0 && (
            <div className="space-y-1.5 max-h-36 overflow-y-auto">
              {notes.map((n) => (
                <div key={n.id} className="border border-ink bg-canvas px-2.5 py-1.5 text-xs">
                  <div className="font-bold">{n.note}</div>
                  <div className="text-[10px] opacity-60">
                    {new Date(n.createdAt).toLocaleString()}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
