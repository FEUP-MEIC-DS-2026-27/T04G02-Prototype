import { addDays, todayIso } from './calendar';
import { isRangeActive, type DateRange } from './dateRange';
import { isDeadlineInRange } from './deadlineFilter';

export type PeriodPreset = 'all' | 'last30' | 'ytd' | 'custom';

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
    { value: 'all', label: 'All time' },
    { value: 'last30', label: 'Last 30 days' },
    { value: 'ytd', label: 'Year to date' },
    { value: 'custom', label: 'Custom range' },
];

/**
 * How a project is matched against the period: 'running' keeps the projects that were
 * running at some point of it, 'deadline' only the ones due in it.
 */
export type PeriodMatch = 'running' | 'deadline';

export const PERIOD_MATCHES: { value: PeriodMatch; label: string }[] = [
    { value: 'running', label: 'Running' },
    { value: 'deadline', label: 'Deadline' },
];

/** The dates a preset covers, both ends included. Custom ranges are chosen by the user instead. */
export function presetRange(preset: Exclude<PeriodPreset, 'custom'>, today: string = todayIso()): DateRange {
    if (preset === 'last30') return { from: addDays(today, -29), to: today };
    if (preset === 'ytd') return { from: `${today.slice(0, 4)}-01-01`, to: today };
    return { from: '', to: '' };
}

/**
 * Whether a project was running at some point of the period, both ends included: it started
 * before the period ends and ended after it starts. A missing start or end leaves that side
 * of the project open (started long ago, or not finished).
 */
export function isRunningInPeriod(
    start: string | null | undefined,
    end: string | null | undefined,
    range: DateRange,
): boolean {
    if (!isRangeActive(range)) return true;
    const startDay = start?.slice(0, 10); // drop the time, if any
    const endDay = end?.slice(0, 10);
    return (!range.to || !startDay || startDay <= range.to)
        && (!range.from || !endDay || endDay >= range.from);
}

/**
 * Whether a project matches the period. Matching by deadline leaves out the projects
 * without one; matching by running time treats a missing date as an open end.
 */
export function isInPeriod(
    project: { start_date?: string | null; deadline?: string | null },
    range: DateRange,
    match: PeriodMatch,
): boolean {
    return match === 'deadline'
        ? isDeadlineInRange(project.deadline, range)
        : isRunningInPeriod(project.start_date, project.deadline, range);
}
