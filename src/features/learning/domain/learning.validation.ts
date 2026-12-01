import { CurriculumSeed } from './learning.types';

export interface CurriculumValidationResult {
  valid: boolean;
  errors: string[];
  stats: {
    aiCourseHours: number;
    aiPracticalHours: number;
    sdCourseHours: number;
    sdPracticalHours: number;
    totalCoreHours: number;
    optionalStretchHours: number;
    uniqueDatesCount: number;
    weeksCount: number;
  };
}

export function validateCurriculumSeed(seed: CurriculumSeed): CurriculumValidationResult {
  const errors: string[] = [];

  let aiCourseMin = 0;
  let aiPracMin = 0;
  let sdCourseMin = 0;
  let sdPracMin = 0;
  let optionalMin = 0;

  const mandatoryDates = new Set<string>();
  const weekMinutes = new Map<number, number>();

  for (const act of seed.activities) {
    if (!act.isMandatory) {
      optionalMin += act.plannedMinutes;
      continue;
    }

    mandatoryDates.add(act.activityDate);
    weekMinutes.set(act.weekNumber, (weekMinutes.get(act.weekNumber) ?? 0) + act.plannedMinutes);

    if (act.trackCode === 'APPLIED_AI') {
      if (act.activityType === 'COURSE') aiCourseMin += act.plannedMinutes;
      else aiPracMin += act.plannedMinutes;
    } else if (act.trackCode === 'SYSTEM_DESIGN') {
      if (act.activityType === 'COURSE') sdCourseMin += act.plannedMinutes;
      else sdPracMin += act.plannedMinutes;
    }

    if (!act.title.trim()) errors.push(`Activity ${act.id} missing title`);
    if (!act.instructions.trim()) errors.push(`Activity ${act.id} missing instructions`);
    if (!act.expectedEvidence.trim()) errors.push(`Activity ${act.id} missing expectedEvidence`);
  }

  const aiCourseHours = aiCourseMin / 60;
  const aiPracticalHours = aiPracMin / 60;
  const sdCourseHours = sdCourseMin / 60;
  const sdPracticalHours = sdPracMin / 60;
  const totalCoreHours = (aiCourseMin + aiPracMin + sdCourseMin + sdPracMin) / 60;
  const optionalStretchHours = optionalMin / 60;

  if (Math.abs(aiCourseHours - 100) > 0.01) {
    errors.push(`Expected AI course hours 100, got ${aiCourseHours}`);
  }
  if (Math.abs(aiPracticalHours - 160) > 0.01) {
    errors.push(`Expected AI practical hours 160, got ${aiPracticalHours}`);
  }
  if (Math.abs(sdCourseHours - 57) > 0.01) {
    errors.push(`Expected SD course hours 57, got ${sdCourseHours}`);
  }
  if (Math.abs(sdPracticalHours - 203) > 0.01) {
    errors.push(`Expected SD practical hours 203, got ${sdPracticalHours}`);
  }
  if (Math.abs(totalCoreHours - 520) > 0.01) {
    errors.push(`Expected total core hours 520, got ${totalCoreHours}`);
  }
  if (weekMinutes.size !== 26) {
    errors.push(`Expected 26 weeks, got ${weekMinutes.size}`);
  }
  for (const [wk, mins] of weekMinutes.entries()) {
    if (Math.abs(mins / 60 - 20) > 0.01) {
      errors.push(`Week ${wk} expected 20h, got ${mins / 60}h`);
    }
  }
  if (mandatoryDates.size !== 182) {
    errors.push(`Expected 182 unique programme dates, got ${mandatoryDates.size}`);
  }

  return {
    valid: errors.length === 0,
    errors,
    stats: {
      aiCourseHours,
      aiPracticalHours,
      sdCourseHours,
      sdPracticalHours,
      totalCoreHours,
      optionalStretchHours,
      uniqueDatesCount: mandatoryDates.size,
      weeksCount: weekMinutes.size,
    },
  };
}
