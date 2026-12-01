export type LearningProgramStatus = 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export type LearningTrackCode = 'APPLIED_AI' | 'SYSTEM_DESIGN';

export type LearningActivityType =
  | 'COURSE'
  | 'CODING'
  | 'EXPERIMENT'
  | 'PROJECT'
  | 'SYSTEM_DESIGN'
  | 'REVISION'
  | 'MOCK_INTERVIEW'
  | 'DOCUMENTATION';

export type LearningActivityStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'SKIPPED'
  | 'MISSED'
  | 'RESCHEDULED';

export interface LearningProgram {
  id: string;
  userId: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  timezone: string;
  totalCoreHours: number;
  weeklyCoreHours: number;
  curriculumVersion: string;
  status: LearningProgramStatus;
  createdAt: string;
  updatedAt: string;
}

export interface LearningTrack {
  id: string;
  programId: string;
  code: LearningTrackCode;
  name: string;
  targetHours: number;
  courseHours: number;
  practicalHours: number;
  displayOrder: number;
}

export interface LearningModule {
  id: string;
  trackId: string;
  trackCode: LearningTrackCode;
  weekNumber: number;
  title: string;
  description: string;
  startDate: string;
  endDate: string;
  plannedHours: number;
  displayOrder: number;
}

export interface LearningActivity {
  id: string;
  moduleId: string;
  trackId: string;
  trackCode: LearningTrackCode;
  weekNumber: number;
  activityDate: string; // YYYY-MM-DD
  title: string;
  activityType: LearningActivityType;
  courseName: string | null;
  subsectionName: string | null;
  courseUrl: string | null;
  instructions: string;
  expectedEvidence: string;
  plannedMinutes: number;
  isMandatory: boolean;
  displayOrder: number;
  curriculumVersion: string;
}

export interface CurriculumCourseRef {
  trackCode: LearningTrackCode;
  sequence: number;
  name: string;
  publishedDuration: string;
  url: string | null;
}

export interface CurriculumSeed {
  version: string;
  programName: string;
  startDate: string;
  endDate: string;
  totalWeeks: number;
  totalDays: number;
  totalCoreHours: number;
  weeklyCoreHours: number;
  courses: CurriculumCourseRef[];
  tracks: LearningTrack[];
  modules: LearningModule[];
  activities: LearningActivity[];
}

export interface PlannedLearningSession {
  id: string;
  userId: string;
  programId: string;
  activityId: string;
  plannedDate: string; // YYYY-MM-DD
  plannedStartTime: string | null;
  plannedEndTime: string | null;
  plannedMinutes: number;
  status: LearningActivityStatus;
  originalPlannedDate: string;
  isManuallyRescheduled: boolean;
  rescheduleReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LearningProgress {
  id: string;
  userId: string;
  activityId: string;
  status: LearningActivityStatus;
  completedAt: string | null;
  completionNotes: string | null;
  evidenceUrl: string | null;
  updatedAt: string;
}

export interface LearningSessionLink {
  id: string;
  userId: string;
  plannedSessionId: string;
  activityId: string;
  existingTrackingSessionId: string;
  linkedAt: string;
}

export interface LearningNote {
  id: string;
  userId: string;
  activityId: string;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export interface OptionalStretchSession {
  id: string;
  userId: string;
  programId: string;
  activityId: string | null;
  plannedDate: string;
  plannedMinutes: number;
  actualMinutes: number;
  status: LearningActivityStatus;
  updatedAt: string;
}
