import { describe, expect, it } from 'vitest';
import { isInPeriod, isRunningInPeriod, presetRange } from '../src/periodFilter';

const NOVEMBER = { from: '2026-11-01', to: '2026-11-30' };

describe('isRunningInPeriod', () => {
  it.each([
    ['ended before the period', '2026-09-01', '2026-10-31', false],
    ['ends in the period', '2026-10-01', '2026-11-15', true],
    ['starts and ends in the period', '2026-11-05', '2026-11-20', true],
    ['starts in the period', '2026-11-15', '2027-01-31', true],
    ['runs through the whole period', '2026-10-01', '2027-01-31', true],
    ['starts after the period', '2026-12-01', '2026-12-31', false],
    ['ends on its first day', '2026-10-01', '2026-11-01', true],
    ['starts on its last day', '2026-11-30', '2026-12-31', true],
  ])('a project that %s: %s', (_case, start, end, expected) => {
    expect(isRunningInPeriod(start, end, NOVEMBER)).toBe(expected);
  });

  it.each([
    ['no start, ended in the period', null, '2026-11-10', true],
    ['no start, ended before it', undefined, '2026-10-10', false],
    ['no end, started in the period', '2026-11-10', null, true],
    ['no end, started after it', '2026-12-10', undefined, false],
    ['no dates at all', null, null, true],
  ])('treats a missing date as open: %s', (_case, start, end, expected) => {
    expect(isRunningInPeriod(start, end, NOVEMBER)).toBe(expected);
  });

  it('keeps every project when no period is chosen', () => {
    expect(isRunningInPeriod('2020-01-01', '2020-02-01', { from: '', to: '' })).toBe(true);
  });

  it('works with one open end and with timestamps', () => {
    expect(isRunningInPeriod('2026-01-01', '2026-03-01', { from: '2026-04-01', to: '' })).toBe(false);
    expect(isRunningInPeriod('2026-01-01', '2026-03-01', { from: '', to: '2026-01-01' })).toBe(true);
    expect(isRunningInPeriod('2026-12-01T00:00:00.000000Z', null, NOVEMBER)).toBe(false);
  });
});

describe('presetRange', () => {
  it('covers the last 30 days, today included', () => {
    expect(presetRange('last30', '2026-12-03')).toEqual({ from: '2026-11-04', to: '2026-12-03' });
  });

  it('covers the year so far', () => {
    expect(presetRange('ytd', '2026-12-03')).toEqual({ from: '2026-01-01', to: '2026-12-03' });
  });

  it('leaves both ends open for all time', () => {
    expect(presetRange('all', '2026-12-03')).toEqual({ from: '', to: '' });
  });
});

describe('isInPeriod', () => {
  const range = { from: '2026-06-01', to: '2026-06-30' };
  const spansJune = { start_date: '2026-01-01', deadline: '2026-12-31' };
  const dueInJune = { start_date: '2026-01-01', deadline: '2026-06-15' };
  const undated = { start_date: null, deadline: null };

  it.each([
    [spansJune, 'running', true],
    [spansJune, 'deadline', false],
    [dueInJune, 'running', true],
    [dueInJune, 'deadline', true],
    [undated, 'running', true],
    [undated, 'deadline', false],
  ] as const)('%o matched by %s: %s', (project, match, expected) => {
    expect(isInPeriod(project, range, match)).toBe(expected);
  });

  it('keeps every project when the range is empty, whatever the match', () => {
    expect(isInPeriod(undated, { from: '', to: '' }, 'deadline')).toBe(true);
    expect(isInPeriod(undated, { from: '', to: '' }, 'running')).toBe(true);
  });
});
