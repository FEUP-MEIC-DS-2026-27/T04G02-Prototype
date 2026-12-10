/** An inclusive range of 'YYYY-MM-DD' dates. An empty string leaves that end open. */
export interface DateRange {
    from: string;
    to: string;
}

/** The range that filters nothing. */
export const ANY_DATE: DateRange = { from: '', to: '' };

export const isRangeActive = ({ from, to }: DateRange): boolean => from !== '' || to !== '';
