export const STUCK_THRESHOLD_DAYS = 30; // agreed limit: 1 month

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export interface StatusAge {
    /** Whole days in the current status, or null when unknown or not applicable. */
    days: number | null;
    label: string;
    stuck: boolean;
}

/** End states: the age of these projects is not tracked and they are never stuck. */
const TERMINAL = new Set(['completed', 'cancelled']);

const NOT_APPLICABLE: StatusAge = { days: null, label: '—', stuck: false };
const NO_DATE: StatusAge = { days: null, label: 'N/A', stuck: false };

export function getStatusAge(
    status: string,
    changedAt?: string | null,
    now: Date = new Date(),
): StatusAge {
    // Checked first, so finished projects are unaffected even when the date is missing.
    if (TERMINAL.has(status)) return NOT_APPLICABLE;

    if (!changedAt) return NO_DATE;

    const changed = new Date(changedAt);
    if (Number.isNaN(changed.getTime())) return NO_DATE;

    const days = Math.floor((now.getTime() - changed.getTime()) / MS_PER_DAY);
    if (days < 0) return NO_DATE; // date in the future: bad data

    return {
        days,
        label: `${days} ${days === 1 ? 'day' : 'days'} in status`,
        stuck: days > STUCK_THRESHOLD_DAYS,
    };
}