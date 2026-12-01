import { describe, expect, it } from 'vitest';
import { CURRICULUM_V1 } from '../data/curriculum';
import { validateCurriculumSeed } from '../domain/learning.validation';

describe('curriculum-v1 seed reconciliation', () => {
  it('validates 520 core hours, 26 weeks, 182 dates, and exact AI/SD splits', () => {
    const result = validateCurriculumSeed(CURRICULUM_V1);
    expect(result.errors).toEqual([]);
    expect(result.valid).toBe(true);
    expect(result.stats.aiCourseHours).toBe(100);
    expect(result.stats.aiPracticalHours).toBe(160);
    expect(result.stats.sdCourseHours).toBe(57);
    expect(result.stats.sdPracticalHours).toBe(203);
    expect(result.stats.totalCoreHours).toBe(520);
    expect(result.stats.optionalStretchHours).toBe(156);
    expect(result.stats.weeksCount).toBe(26);
    expect(result.stats.uniqueDatesCount).toBe(182);
  });
});
