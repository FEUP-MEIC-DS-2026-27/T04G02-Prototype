import { isRangeActive, type DateRange } from './dateRange';

/**
 * Whether a project's deadline falls in the range, both ends included.
 *
 * Projects without a deadline only match when the range is empty. ISO dates sort
 * alphabetically, so comparing the strings avoids any timezone shift.
 */
export function isDeadlineInRange(deadline: string | null | undefined, range: DateRange): boolean {
    if (!isRangeActive(range)) return true;
    if (!deadline) return false;
    const day = deadline.slice(0, 10); // drop the time, if any
    return (!range.from || day >= range.from) && (!range.to || day <= range.to);
}
