import React, { useState } from 'react';
import { TrackingCategory, TrackingSession, SessionStatus } from '../core/types';
import { formatLocalTime24, getLocalDateKey } from '../core/timezone';
import { BrutalButton } from './BrutalPrimitives';
import { X } from 'lucide-react';

interface SessionEditModalProps {
  session: TrackingSession;
  timeZone: string;
  onSave: (params: {
    session: TrackingSession;
    actualStartAt: string;
    actualEndAt: string;
    category: TrackingCategory;
    status: Exclude<SessionStatus, 'active'>;
  }) => Promise<void>;
  onClose: () => void;
}

export function SessionEditModal({
  session,
  timeZone,
  onSave,
  onClose,
}: SessionEditModalProps) {
  const dateKey = getLocalDateKey(session.actualStartAt, timeZone);
  const [startHHmm, setStartHHmm] = useState(formatLocalTime24(session.actualStartAt, timeZone));
  const [endHHmm, setEndHHmm] = useState(
    session.actualEndAt ? formatLocalTime24(session.actualEndAt, timeZone) : startHHmm
  );
  const [category, setCategory] = useState<TrackingCategory>(session.category);
  const [status, setStatus] = useState<Exclude<SessionStatus, 'active'>>(
    session.status === 'interrupted' ? 'interrupted' : 'completed'
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const [sh, sm] = startHHmm.split(':').map(Number);
    const [eh, em] = endHHmm.split(':').map(Number);
    const startDate = new Date(session.actualStartAt);
    startDate.setHours(sh, sm, 0, 0);

    const endDate = new Date(session.actualStartAt);
    endDate.setHours(eh, em, 0, 0);

    if (endDate.getTime() < startDate.getTime()) {
      setError('End time must be after start time.');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        session,
        actualStartAt: startDate.toISOString(),
        actualEndAt: endDate.toISOString(),
        category,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update session.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4">
      <div className="brutal-card w-full max-w-md bg-white p-5">
        <div className="flex items-center justify-between border-b-2 border-ink pb-3">
          <div>
            <h2 className="text-lg font-black uppercase tracking-tight">Edit Session</h2>
            <p className="text-xs font-bold opacity-70 tabular-nums">{dateKey}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="brutal-btn bg-white p-1.5"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-black uppercase">Actual Start</span>
              <input
                type="time"
                value={startHHmm}
                onChange={(e) => setStartHHmm(e.target.value)}
                className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
                required
              />
            </label>
            <label className="block">
              <span className="text-xs font-black uppercase">Actual End</span>
              <input
                type="time"
                value={endHHmm}
                onChange={(e) => setEndHHmm(e.target.value)}
                className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-black uppercase">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TrackingCategory)}
                className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 text-sm font-bold"
              >
                <option value="FOCUS">FOCUS</option>
                <option value="WALK">WALK</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-black uppercase">Status</span>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as Exclude<SessionStatus, 'active'>)}
                className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 text-sm font-bold"
              >
                <option value="completed">Completed</option>
                <option value="interrupted">Interrupted</option>
              </select>
            </label>
          </div>

          {error && (
            <div className="border-2 border-ink bg-interrupted px-3 py-2 text-xs font-bold">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <BrutalButton variant="default" onClick={onClose}>
              Cancel
            </BrutalButton>
            <BrutalButton type="submit" variant="primary" disabled={saving}>
              {saving ? 'Saving...' : 'Save Changes'}
            </BrutalButton>
          </div>
        </form>
      </div>
    </div>
  );
}
