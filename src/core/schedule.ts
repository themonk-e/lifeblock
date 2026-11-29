import {
  BufferInterval,
  DailyBlock,
  GeneratedSchedule,
  LunchExclusion,
  ScheduleConfig,
  TrackingCategory,
} from './types';
import {
  localDateTimeToUtcIso,
  minutesToHHmm,
  parseTimeToMinutes,
} from './timezone';

export const DEFAULT_SCHEDULE_CONFIG: ScheduleConfig = {
  startTime: '10:30',
  endTime: '19:30',
  focusDurationMinutes: 15,
  walkDurationMinutes: 2,
  lunchStart: '14:30',
  lunchEnd: '15:30',
};

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

interface MinuteSegment {
  startMin: number;
  endMin: number;
}

/**
 * Dynamically generates daily planned blocks for a given local date,
 * excluding the configured lunch interval and recording any remaining buffer.
 * Never hardcodes block counts.
 */
export function generateDailySchedule(params: {
  dateKey: string;
  config: ScheduleConfig;
  timeZone: string;
  userId: string;
  nowIso?: string;
  idFactory?: () => string;
}): GeneratedSchedule {
  const {
    dateKey,
    config,
    timeZone,
    userId,
    nowIso = new Date().toISOString(),
    idFactory = generateUuid,
  } = params;

  const dayStartMin = parseTimeToMinutes(config.startTime);
  const dayEndMin = parseTimeToMinutes(config.endTime);
  const focusMin = Math.max(1, Math.floor(config.focusDurationMinutes));
  const walkMin = Math.max(1, Math.floor(config.walkDurationMinutes));
  const lunchStartMin = parseTimeToMinutes(config.lunchStart);
  const lunchEndMin = parseTimeToMinutes(config.lunchEnd);

  if (dayEndMin <= dayStartMin) {
    return {
      dateKey,
      blocks: [],
      lunch: null,
      buffers: [],
      totalFocusBlocks: 0,
      totalWalkBlocks: 0,
      remainingBufferMinutes: 0,
    };
  }

  const segments: MinuteSegment[] = [];
  let lunch: LunchExclusion | null = null;

  const hasValidLunch =
    lunchEndMin > lunchStartMin &&
    lunchStartMin < dayEndMin &&
    lunchEndMin > dayStartMin;

  if (hasValidLunch) {
    const clampedLunchStart = Math.max(dayStartMin, lunchStartMin);
    const clampedLunchEnd = Math.min(dayEndMin, lunchEndMin);

    if (clampedLunchStart > dayStartMin) {
      segments.push({ startMin: dayStartMin, endMin: clampedLunchStart });
    }

    lunch = {
      kind: 'LUNCH',
      startAt: localDateTimeToUtcIso(dateKey, minutesToHHmm(clampedLunchStart), timeZone),
      endAt: localDateTimeToUtcIso(dateKey, minutesToHHmm(clampedLunchEnd), timeZone),
      durationMinutes: clampedLunchEnd - clampedLunchStart,
    };

    if (clampedLunchEnd < dayEndMin) {
      segments.push({ startMin: clampedLunchEnd, endMin: dayEndMin });
    }
  } else {
    segments.push({ startMin: dayStartMin, endMin: dayEndMin });
  }

  const blocks: DailyBlock[] = [];
  const buffers: BufferInterval[] = [];
  let totalFocusBlocks = 0;
  let totalWalkBlocks = 0;
  let remainingBufferMinutes = 0;

  for (const seg of segments) {
    let cursor = seg.startMin;
    let nextCategory: TrackingCategory = 'FOCUS';

    while (cursor < seg.endMin) {
      const duration = nextCategory === 'FOCUS' ? focusMin : walkMin;
      if (cursor + duration > seg.endMin) {
        break;
      }

      const plannedStartAt = localDateTimeToUtcIso(dateKey, minutesToHHmm(cursor), timeZone);
      const plannedEndAt = localDateTimeToUtcIso(dateKey, minutesToHHmm(cursor + duration), timeZone);

      blocks.push({
        id: idFactory(),
        userId,
        plannedStartAt,
        plannedEndAt,
        category: nextCategory,
        status: 'pending',
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (nextCategory === 'FOCUS') {
        totalFocusBlocks += 1;
        nextCategory = 'WALK';
      } else {
        totalWalkBlocks += 1;
        nextCategory = 'FOCUS';
      }

      cursor += duration;
    }

    if (cursor < seg.endMin) {
      const bufDuration = seg.endMin - cursor;
      remainingBufferMinutes += bufDuration;
      buffers.push({
        kind: 'BUFFER',
        startAt: localDateTimeToUtcIso(dateKey, minutesToHHmm(cursor), timeZone),
        endAt: localDateTimeToUtcIso(dateKey, minutesToHHmm(seg.endMin), timeZone),
        durationMinutes: bufDuration,
      });
    }
  }

  return {
    dateKey,
    blocks,
    lunch,
    buffers,
    totalFocusBlocks,
    totalWalkBlocks,
    remainingBufferMinutes,
  };
}
