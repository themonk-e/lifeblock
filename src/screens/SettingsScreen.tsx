import React, { useState } from 'react';
import { ScheduleTemplate, UserSettings } from '../core/types';
import { repository } from '../db/repository';
import { SyncConflict } from '../db/database';
import { SyncStatus } from '../sync/syncEngine';
import { isSupabaseConfigured, supabase } from '../sync/supabaseClient';
import { BrutalButton } from '../components/BrutalPrimitives';
import { Download, RefreshCw, Upload } from 'lucide-react';

interface SettingsScreenProps {
  userId: string;
  settings: UserSettings;
  templates: ScheduleTemplate[];
  syncStatus: SyncStatus | null;
  conflicts: SyncConflict[];
  onSaveSettings: (updated: UserSettings) => Promise<void>;
  onSaveTemplate: (template: ScheduleTemplate) => Promise<void>;
  onTriggerSync: () => Promise<void>;
  onReloadAll: () => Promise<void>;
}

export function SettingsScreen({
  userId,
  settings,
  templates,
  syncStatus,
  conflicts,
  onSaveSettings,
  onSaveTemplate,
  onTriggerSync,
  onReloadAll,
}: SettingsScreenProps) {
  const [form, setForm] = useState<UserSettings>(settings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSavedNotice('Settings saved locally and queued for sync.');
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleCreateTemplate = async (kind: 'Weekday' | 'Weekend') => {
    const daysOfWeek = kind === 'Weekday' ? [1, 2, 3, 4, 5] : [0, 6];
    const existing = templates.find((t) => t.name === kind);
    await onSaveTemplate({
      id: existing?.id ?? crypto.randomUUID(),
      userId,
      name: kind,
      isDefault: kind === 'Weekday',
      updatedAt: existing?.updatedAt ?? new Date().toISOString(),
      configuration: {
        startTime: form.startTime,
        endTime: form.endTime,
        focusDurationMinutes: form.focusDurationMinutes,
        walkDurationMinutes: form.walkDurationMinutes,
        lunchStart: form.lunchStart,
        lunchEnd: form.lunchEnd,
        daysOfWeek,
      },
    });
    setSavedNotice(`${kind} template saved from current schedule.`);
    setTimeout(() => setSavedNotice(null), 3000);
  };

  const handleExport = async () => {
    const json = await repository.exportLedgerJson(userId);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lifeblock-ledger-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    await repository.importLedgerJson(userId, text);
    await onReloadAll();
    setSavedNotice('Ledger imported successfully.');
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthMessage(null);
    const { error } = await supabase.auth.signInWithPassword({
      email: authEmail,
      password: authPassword,
    });
    if (error) {
      setAuthMessage(error.message);
    } else {
      setAuthMessage('Signed in! Synchronizing...');
      await onReloadAll();
      await onTriggerSync();
    }
  };

  const handleSignUp = async () => {
    if (!supabase) return;
    setAuthMessage(null);
    const { error } = await supabase.auth.signUp({
      email: authEmail,
      password: authPassword,
    });
    setAuthMessage(
      error ? error.message : 'Account created. Check email if confirmation is enabled.'
    );
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    await onReloadAll();
  };

  return (
    <div className="space-y-6">
      <div className="border-b-2 border-ink pb-4">
        <div className="text-xs font-black uppercase tracking-widest opacity-70">
          Configuration & Sync
        </div>
        <h1 className="text-2xl sm:text-3xl font-black tracking-tight">Settings</h1>
      </div>

      {savedNotice && (
        <div className="brutal-card-sm bg-focus px-4 py-2.5 text-xs font-black uppercase">
          {savedNotice}
        </div>
      )}

      {/* Schedule Configuration */}
      <form onSubmit={handleSave} className="brutal-card bg-white p-5 space-y-4">
        <h2 className="text-sm font-black uppercase tracking-wider border-b-2 border-ink pb-2">
          Daily Schedule & Targets
        </h2>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-black uppercase">Day Start</span>
            <input
              type="time"
              value={form.startTime}
              onChange={(e) => setForm({ ...form, startTime: e.target.value })}
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Day End</span>
            <input
              type="time"
              value={form.endTime}
              onChange={(e) => setForm({ ...form, endTime: e.target.value })}
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Focus (min)</span>
            <input
              type="number"
              min={1}
              value={form.focusDurationMinutes}
              onChange={(e) =>
                setForm({ ...form, focusDurationMinutes: Number(e.target.value) || 15 })
              }
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Walking (min)</span>
            <input
              type="number"
              min={1}
              value={form.walkDurationMinutes}
              onChange={(e) =>
                setForm({ ...form, walkDurationMinutes: Number(e.target.value) || 2 })
              }
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Lunch Start</span>
            <input
              type="time"
              value={form.lunchStart}
              onChange={(e) => setForm({ ...form, lunchStart: e.target.value })}
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Lunch End</span>
            <input
              type="time"
              value={form.lunchEnd}
              onChange={(e) => setForm({ ...form, lunchEnd: e.target.value })}
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block">
            <span className="text-xs font-black uppercase">Timezone (IANA)</span>
            <input
              type="text"
              value={form.timezone}
              onChange={(e) => setForm({ ...form, timezone: e.target.value })}
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Focus Target (min/day)</span>
            <input
              type="number"
              min={1}
              value={form.dailyFocusTarget}
              onChange={(e) =>
                setForm({ ...form, dailyFocusTarget: Number(e.target.value) || 420 })
              }
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
          <label className="block">
            <span className="text-xs font-black uppercase">Walk Target (min/day)</span>
            <input
              type="number"
              min={1}
              value={form.dailyMovementTarget}
              onChange={(e) =>
                setForm({ ...form, dailyMovementTarget: Number(e.target.value) || 56 })
              }
              className="mt-1 w-full border-2 border-ink bg-canvas px-2.5 py-2 font-mono text-sm font-bold"
            />
          </label>
        </div>

        <label className="flex items-center gap-2 text-xs font-black uppercase">
          <input
            type="checkbox"
            checked={form.notificationsEnabled}
            onChange={(e) => setForm({ ...form, notificationsEnabled: e.target.checked })}
            className="h-4 w-4 border-2 border-ink"
          />
          Enable Manual Block Reminders (Never auto-starts or auto-completes)
        </label>

        <div className="flex flex-wrap gap-2 pt-2">
          <BrutalButton type="submit" variant="primary">
            Save Schedule Settings
          </BrutalButton>
          <BrutalButton variant="default" onClick={() => handleCreateTemplate('Weekday')}>
            Save as Weekday Template
          </BrutalButton>
          <BrutalButton variant="default" onClick={() => handleCreateTemplate('Weekend')}>
            Save as Weekend Template
          </BrutalButton>
        </div>
      </form>

      {/* Sync & Cloud Auth */}
      <div className="brutal-card bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-ink pb-2">
          <h2 className="text-sm font-black uppercase tracking-wider">
            Synchronization & Cloud Account
          </h2>
          <BrutalButton variant="default" onClick={onTriggerSync}>
            <RefreshCw className="h-3.5 w-3.5" />
            Sync Now
          </BrutalButton>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Network</div>
            <div>{syncStatus?.online ? 'ONLINE' : 'OFFLINE'}</div>
          </div>
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Pending Queue</div>
            <div className="tabular-nums">
              {(syncStatus?.pendingCount ?? 0) + (syncStatus?.failedCount ?? 0)} items
            </div>
          </div>
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Conflicts</div>
            <div className="tabular-nums">{conflicts.length}</div>
          </div>
          <div className="border-2 border-ink bg-canvas p-2.5">
            <div className="opacity-70 uppercase">Last Synced</div>
            <div className="truncate">
              {syncStatus?.lastSyncedAt
                ? new Date(syncStatus.lastSyncedAt).toLocaleTimeString()
                : 'Never'}
            </div>
          </div>
        </div>

        {syncStatus?.lastSyncError && (
          <div className="border-2 border-ink bg-interrupted px-3 py-2 text-xs font-bold">
            Sync Error: {syncStatus.lastSyncError}
          </div>
        )}

        {!isSupabaseConfigured ? (
          <p className="text-xs font-bold opacity-75">
            Running in local-only mode. Set <code>VITE_SUPABASE_URL</code> and{' '}
            <code>VITE_SUPABASE_ANON_KEY</code> to enable cross-device Supabase sync.
          </p>
        ) : syncStatus?.authenticated ? (
          <div className="flex items-center justify-between border-2 border-ink bg-focus p-3">
            <span className="text-xs font-black uppercase">
              Signed in to Supabase ({userId.slice(0, 8)}…)
            </span>
            <BrutalButton variant="default" onClick={handleSignOut}>
              Sign Out
            </BrutalButton>
          </div>
        ) : (
          <form onSubmit={handleSignIn} className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="email"
              placeholder="Email"
              value={authEmail}
              onChange={(e) => setAuthEmail(e.target.value)}
              className="border-2 border-ink bg-canvas px-2.5 py-2 text-xs font-bold"
              required
            />
            <input
              type="password"
              placeholder="Password"
              value={authPassword}
              onChange={(e) => setAuthPassword(e.target.value)}
              className="border-2 border-ink bg-canvas px-2.5 py-2 text-xs font-bold"
              required
            />
            <div className="flex gap-2">
              <BrutalButton type="submit" variant="primary">
                Sign In
              </BrutalButton>
              <BrutalButton variant="default" onClick={handleSignUp}>
                Sign Up
              </BrutalButton>
            </div>
          </form>
        )}

        {authMessage && (
          <div className="border-2 border-ink bg-walk px-3 py-2 text-xs font-bold">
            {authMessage}
          </div>
        )}
      </div>

      {/* Data Export / Import */}
      <div className="brutal-card bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-black uppercase tracking-wider">Data Portability</h2>
          <p className="text-xs font-bold opacity-70">
            Export or restore your full personal ledger as JSON.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BrutalButton variant="default" onClick={handleExport}>
            <Download className="h-4 w-4" />
            Export JSON
          </BrutalButton>
          <label className="brutal-btn bg-white px-3 py-2 text-xs sm:text-sm font-black uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer hover:bg-muted">
            <Upload className="h-4 w-4" />
            Import JSON
            <input
              type="file"
              accept="application/json"
              onChange={handleImport}
              className="hidden"
            />
          </label>
        </div>
      </div>
    </div>
  );
}
