import { addDays, todayIso } from './calendar';
import { isRangeActive, type DeadlineRange } from './deadlineFilter';

export type PeriodPreset = 'all' | 'last30' | 'ytd' | 'custom';

export const PERIOD_PRESETS: { value: PeriodPreset; label: string }[] = [
    { value: 'all', label: 'All time' },
    { value: 'last30', label: 'Last 30 days' },
    { value: 'ytd', label: 'Year to date' },
    { value: 'custom', label: 'Custom range' },
];

/** The dates a preset covers, both ends included. Custom ranges are chosen by the user instead. */
export function presetRange(preset: Exclude<PeriodPreset, 'custom'>, today: string = todayIso()): DeadlineRange {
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
    range: DeadlineRange,
): boolean {
    if (!isRangeActive(range)) return true;
    const startDay = start?.slice(0, 10); // drop the time, if any
    const endDay = end?.slice(0, 10);
    return (!range.to || !startDay || startDay <= range.to)
        && (!range.from || !endDay || endDay >= range.from);
}
