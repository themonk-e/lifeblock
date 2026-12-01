import React, { useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Calendar,
  Clock,
  GraduationCap,
  Infinity as InfinityIcon,
  Settings,
  X,
} from 'lucide-react';
import { getLocalDateKey } from './core/timezone';
import { useLedger } from './state/useLedger';
import { useLearning } from './features/learning/hooks/useLearning';
import { LearningPage } from './features/learning/pages/LearningPage';
import { CurriculumPage } from './features/learning/pages/CurriculumPage';
import { TodayScreen } from './screens/TodayScreen';
import { DashboardScreen } from './screens/DashboardScreen';
import { HistoryScreen } from './screens/HistoryScreen';
import { LifetimeScreen } from './screens/LifetimeScreen';
import { SettingsScreen } from './screens/SettingsScreen';

type TabId =
  | 'today'
  | 'learning'
  | 'curriculum'
  | 'dashboard'
  | 'history'
  | 'lifetime'
  | 'settings';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'today', label: 'Today', icon: Clock },
  { id: 'learning', label: 'Learning', icon: GraduationCap },
  { id: 'curriculum', label: 'Curriculum', icon: BookOpen },
  { id: 'dashboard', label: 'Dashboard', icon: BarChart3 },
  { id: 'history', label: 'History', icon: Calendar },
  { id: 'lifetime', label: 'Lifetime', icon: InfinityIcon },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function App() {
  const ledger = useLedger();
  const learning = useLearning({
    userId: ledger.userId,
    settings: ledger.settings,
    trackingSessions: ledger.sessions,
    onStartFocusBlock: ledger.startBlock,
    onCompleteActiveFocus: ledger.completeActive,
  });
  const [activeTab, setActiveTab] = useState<TabId>('today');
  const [historyDate, setHistoryDate] = useState<string>(() =>
    getLocalDateKey(new Date().toISOString(), ledger.settings?.timezone ?? 'UTC')
  );

  const handleDrillDownDate = (dateKey: string) => {
    setHistoryDate(dateKey);
    setActiveTab('history');
  };

  if (ledger.loading || !ledger.settings) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="brutal-card bg-white px-6 py-4 text-sm font-black uppercase tracking-widest">
          Loading LIFEBLOCK Ledger...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas text-ink flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-60 md:flex-col md:fixed md:inset-y-0 border-r-2 border-ink bg-white p-4 justify-between">
        <div>
          <div className="border-2 border-ink bg-ink text-white px-3 py-2.5 mb-6">
            <div className="text-lg font-black tracking-tighter">LIFEBLOCK</div>
            <div className="text-[10px] font-bold uppercase tracking-widest opacity-80">
              Lifetime Time Ledger
            </div>
          </div>

          <nav className="space-y-2">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 border-2 border-ink text-xs font-black uppercase tracking-wider transition-colors ${
                    isActive
                      ? 'bg-primary text-white shadow-brutal-sm'
                      : 'bg-canvas text-ink hover:bg-muted'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="border-2 border-ink bg-canvas p-3 text-[11px] font-bold">
          <div className="uppercase opacity-70">Sync Queue</div>
          <div className="tabular-nums font-black">
            {ledger.syncStatus?.pendingCount ?? 0} pending
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 md:pl-60 pb-20 md:pb-8">
        <div className="mx-auto max-w-5xl p-4 sm:p-6 lg:p-8">
          {ledger.errorBanner && (
            <div className="mb-4 brutal-card-sm bg-interrupted px-4 py-3 flex items-center justify-between gap-2">
              <span className="text-xs font-black uppercase">{ledger.errorBanner}</span>
              <button
                type="button"
                onClick={ledger.clearError}
                className="border border-ink bg-white p-1"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'today' && (
            <TodayScreen
              settings={ledger.settings}
              blocks={ledger.blocks}
              sessions={ledger.sessions}
              onStartBlock={async (b, c) => {
                await ledger.startBlock(b, c);
              }}
              onCompleteActive={ledger.completeActive}
              onInterruptActive={ledger.interruptActive}
              onSkipBlock={ledger.skipPlanned}
              onResumeBlock={ledger.resumeBlock}
              onEditSession={ledger.editSession}
            />
          )}

          {activeTab === 'learning' && (
            <LearningPage
              program={learning.program}
              todayKey={learning.todayKey}
              plannedSessions={learning.plannedSessions}
              progressList={learning.progressList}
              sessionLinks={learning.sessionLinks}
              trackingSessions={ledger.sessions}
              notes={learning.notes}
              analytics={learning.analytics}
              activeConflictPrompt={learning.activeConflictPrompt}
              onDismissConflict={learning.dismissConflictPrompt}
              onConfirmSwitchSession={learning.confirmSwitchActiveSession}
              onStartFocus={learning.startFocusForActivity}
              onMarkStatus={learning.markActivityStatus}
              onReschedule={learning.rescheduleSession}
              onCarryForward={learning.carryForwardToToday}
              onAddNote={learning.addActivityNote}
              onUnlink={learning.unlinkSession}
            />
          )}

          {activeTab === 'curriculum' && (
            <CurriculumPage
              plannedSessions={learning.plannedSessions}
              progressList={learning.progressList}
              sessionLinks={learning.sessionLinks}
              trackingSessions={ledger.sessions}
              notes={learning.notes}
              onStartFocus={learning.startFocusForActivity}
              onMarkStatus={learning.markActivityStatus}
              onReschedule={learning.rescheduleSession}
              onAddNote={learning.addActivityNote}
              onUnlink={learning.unlinkSession}
            />
          )}

          {activeTab === 'dashboard' && (
            <DashboardScreen
              settings={ledger.settings}
              blocks={ledger.blocks}
              sessions={ledger.sessions}
              onDrillDownDate={handleDrillDownDate}
            />
          )}

          {activeTab === 'history' && (
            <HistoryScreen
              settings={ledger.settings}
              blocks={ledger.blocks}
              sessions={ledger.sessions}
              selectedDate={historyDate}
              onSelectDate={setHistoryDate}
              onEditSession={ledger.editSession}
            />
          )}

          {activeTab === 'lifetime' && (
            <LifetimeScreen
              settings={ledger.settings}
              blocks={ledger.blocks}
              sessions={ledger.sessions}
              onDrillDownDate={handleDrillDownDate}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsScreen
              userId={ledger.userId}
              settings={ledger.settings}
              templates={ledger.templates}
              syncStatus={ledger.syncStatus}
              conflicts={ledger.conflicts}
              onSaveSettings={ledger.saveSettings}
              onSaveTemplate={ledger.saveTemplate}
              onTriggerSync={ledger.triggerSync}
              onReloadAll={ledger.reloadAll}
            />
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t-2 border-ink bg-white flex overflow-x-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex-1 min-w-[64px] flex flex-col items-center justify-center py-2.5 text-[10px] font-black uppercase ${
                isActive ? 'bg-primary text-white' : 'bg-white text-ink'
              }`}
            >
              <Icon className="h-4 w-4 mb-0.5" />
              {item.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
