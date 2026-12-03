import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { dayLabel, monthLabel } from '../src/calendar';
import ProjectStatusTracker from '../src/ProjectStatusTracker';
import { installFakeProjectsApi, type FakeProject } from './support/fakeProjectsApi';

// Chart.js needs a real canvas, which jsdom lacks.
vi.mock('react-chartjs-2', () => {
  const fake = ({ data }: { data: { datasets: { data: number[] }[] } }) => (
    <div data-testid="status-chart">{data.datasets[0].data.join(',')}</div>
  );
  return { Doughnut: fake, Bar: fake };
});

const API = 'http://api.test';
const SSE = 'http://sse.test/events';

// Today is 2026-11-24 (see beforeEach)
const seed: FakeProject[] = [
  { id: 1, name: 'Last year', status: 'completed', start_date: '2025-03-01', deadline: '2025-12-15' },
  { id: 2, name: 'Spring', status: 'completed', start_date: '2026-03-01', deadline: '2026-06-30' },
  { id: 3, name: 'Autumn', status: 'active', start_date: '2026-09-01', deadline: '2026-12-20' },
  { id: 4, name: 'Next year', status: 'planned', start_date: '2027-01-10', deadline: '2027-06-30' },
];

async function renderDashboard() {
  installFakeProjectsApi(API, seed);
  render(<ProjectStatusTracker apiUrl={API} sseUrl={SSE} />);
  await screen.findByRole('cell', { name: 'Autumn' });
}

const period = () => screen.getByRole('combobox', { name: 'Period' });
const from = () => screen.getByRole('combobox', { name: 'Period from' });
const to = () => screen.getByRole('combobox', { name: 'Period to' });
const statCard = (label: string) => screen.getByText(label, { selector: 'p' }).nextElementSibling;
const shownNames = () => {
  const inventory = screen.getByRole('heading', { name: 'Project Inventory' }).parentElement!;
  return within(inventory)
    .queryAllByRole('cell', { name: (_, el) => el.classList.contains('fw-medium') })
    .map((cell) => cell.textContent)
    .sort(); // rows are ranked by alert level
};

/** Opens the field's calendar on the value's month. */
async function openOn(field: HTMLElement, value: string) {
  const user = userEvent.setup();
  await user.click(field);
  const calendar = within(screen.getByRole('dialog'));
  for (let i = 0; i < 24 && !calendar.queryByRole('grid', { name: monthLabel(value) }); i += 1) {
    const shown = new Date(`1 ${calendar.getByRole('grid').getAttribute('aria-label')} UTC`);
    const direction = shown < new Date(value) ? 'Next month' : 'Previous month';
    await user.click(calendar.getByRole('button', { name: direction }));
  }
  return { user, calendar };
}

async function setDate(field: HTMLElement, value: string) {
  const { user, calendar } = await openOn(field, value);
  await user.click(calendar.getByRole('button', { name: dayLabel(value) }));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 10, 24, 12) });
  return () => { vi.useRealTimers(); };
});

describe('period filter', () => {
  it('shows every project for all time, without the custom dates', async () => {
    await renderDashboard();

    expect(period()).toHaveDisplayValue('All time');
    expect(screen.queryByRole('combobox', { name: 'Period from' })).not.toBeInTheDocument();
    expect(shownNames()).toEqual(['Autumn', 'Last year', 'Next year', 'Spring']);
  });

  it('filters the inventory, totals and chart with a preset', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.selectOptions(period(), 'Year to date');
    expect(period()).toHaveDisplayValue('Year to date');
    expect(shownNames()).toEqual(['Autumn', 'Spring']);
    expect(screen.getByText(/^Showing/)).toHaveTextContent('Showing 2 of 4 projects.');
    expect(statCard('Total Projects')).toHaveTextContent('2');
    expect(statCard('Active')).toHaveTextContent('1');
    expect(statCard('Completed')).toHaveTextContent('1');
    expect(screen.getByTestId('status-chart')).toHaveTextContent('0,1,0,1,0');

    await user.selectOptions(period(), 'Last 30 days');
    expect(shownNames()).toEqual(['Autumn']);
  });

  it('filters by a custom range, keeping the projects that run through it', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.selectOptions(period(), 'Custom range');
    await setDate(from(), '2025-06-01');
    await setDate(to(), '2025-06-30');

    expect(shownNames()).toEqual(['Last year']);
  });

  it('disables the end dates before the start, and clears an end that a later start passes', async () => {
    const user = userEvent.setup();
    await renderDashboard();
    await user.selectOptions(period(), 'Custom range');
    await setDate(from(), '2026-03-15');

    const { calendar } = await openOn(to(), '2026-03-15');
    expect(calendar.getByRole('button', { name: dayLabel('2026-03-14') })).toBeDisabled();
    await user.click(calendar.getByRole('button', { name: dayLabel('2026-03-15') }));
    expect(to()).toHaveTextContent('2026-03-15');

    await setDate(from(), '2026-04-01');
    expect(to()).toHaveTextContent('Any date');
    expect(shownNames()).toEqual(['Autumn', 'Next year', 'Spring']);
  });

  it('says when the period has no projects, and keeps the filter to pick another', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.selectOptions(period(), 'Custom range');
    await setDate(from(), '2028-01-01');

    expect(shownNames()).toEqual([]);
    expect(screen.getAllByText('No project data available for the selected period.')).toHaveLength(2); // chart and table
    expect(period()).toBeEnabled();

    await user.selectOptions(period(), 'Year to date');
    expect(shownNames()).toEqual(['Autumn', 'Spring']);
  });

  it('goes back to every project with All time or Clear filters', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    await user.selectOptions(period(), 'Last 30 days');
    await user.selectOptions(period(), 'All time');
    expect(shownNames()).toHaveLength(4);

    await user.selectOptions(period(), 'Custom range');
    await setDate(from(), '2026-09-01');
    await user.click(screen.getByRole('button', { name: 'Clear filters' }));

    expect(period()).toHaveDisplayValue('All time');
    expect(screen.queryByRole('combobox', { name: 'Period from' })).not.toBeInTheDocument();
    expect(shownNames()).toHaveLength(4);
  });
});
