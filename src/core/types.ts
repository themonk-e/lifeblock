export type TrackingCategory = 'FOCUS' | 'WALK';

export type BlockStatus = 'pending' | 'active' | 'completed' | 'skipped' | 'interrupted';

export type SessionStatus = 'active' | 'completed' | 'interrupted';

export type PeriodFilter = 'DAY' | 'WEEK' | 'MONTH' | 'YEAR';

export interface ScheduleConfig {
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  focusDurationMinutes: number;
  walkDurationMinutes: number;
  lunchStart: string; // HH:mm
  lunchEnd: string; // HH:mm
}

export interface UserSettings extends ScheduleConfig {
  userId: string;
  timezone: string; // IANA timezone
  dailyFocusTarget: number; // minutes
  dailyMovementTarget: number; // minutes
  notificationsEnabled: boolean;
  updatedAt: string; // UTC ISO
}

export interface ScheduleTemplate {
  id: string;
  userId: string;
  name: string;
  configuration: ScheduleConfig & {
    daysOfWeek?: number[]; // 0 (Sun) - 6 (Sat)
  };
  isDefault: boolean;
  updatedAt: string;
}

export interface DailyBlock {
  id: string;
  userId: string;
  plannedStartAt: string; // UTC ISO
  plannedEndAt: string; // UTC ISO
  category: TrackingCategory;
  status: BlockStatus;
  createdAt: string; // UTC ISO
  updatedAt: string; // UTC ISO
}

export interface TrackingSession {
  id: string;
  userId: string;
  blockId: string | null;
  category: TrackingCategory;
  actualStartAt: string; // UTC ISO
  actualEndAt: string | null; // UTC ISO
  actualDurationSeconds: number;
  status: SessionStatus;
  deviceId: string;
  updatedAt: string; // UTC ISO
}

export interface LunchExclusion {
  kind: 'LUNCH';
  startAt: string;
  endAt: string;
  durationMinutes: number;
}

export interface BufferInterval {
  kind: 'BUFFER';
  startAt: string;
  endAt: string;
  durationMinutes: number;
}

export interface GeneratedSchedule {
  dateKey: string;
  blocks: DailyBlock[];
  lunch: LunchExclusion | null;
  buffers: BufferInterval[];
  totalFocusBlocks: number;
  totalWalkBlocks: number;
  remainingBufferMinutes: number;
}

export interface DailySummary {
  dateKey: string;
  actualFocusSeconds: number;
  actualWalkSeconds: number;
  completedFocusBlocks: number;
  completedWalkBlocks: number;
  totalScheduledBlocks: number;
  completedPlannedBlocks: number;
  skippedBlocks: number;
  interruptedSessions: number;
  completionPercentage: number;
}

export interface PeriodAnalytics {
  filter: PeriodFilter;
  startDateKey: string;
  endDateKey: string;
  actualFocusSeconds: number;
  actualWalkSeconds: number;
  completedFocusBlocks: number;
  completedWalkBlocks: number;
  interruptedSessions: number;
  skippedBlocks: number;
  totalScheduledBlocks: number;
  completedPlannedBlocks: number;
  completionPercentage: number;
  dailyBreakdown: DailySummary[];
}

export interface LifetimeAnalytics {
  totalTrackedDays: number;
  lifetimeFocusSeconds: number;
  lifetimeWalkSeconds: number;
  totalCompletedBlocks: number;
  totalInterruptedSessions: number;
  dailyHeatmap: Array<{
    dateKey: string;
    focusSeconds: number;
    walkSeconds: number;
    completedBlocks: number;
  }>;
}
