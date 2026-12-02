import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import ProjectStatusTracker from '../src/ProjectStatusTracker';
import { installFakeProjectsApi, type FakeProject } from './support/fakeProjectsApi';

// Chart.js needs a real canvas, which jsdom lacks. Expose the labels and values it receives.
vi.mock('react-chartjs-2', () => {
  const fake = (type: string) =>
    ({ data }: { data: { labels: string[]; datasets: { data: number[] }[] } }) => (
      <div data-testid="status-chart" data-chart-type={type} data-labels={data.labels.join('|')}>
        {data.datasets[0].data.join(',')}
      </div>
    );
  return { Doughnut: fake('doughnut'), Bar: fake('bar') };
});

const API = 'http://api.test';
const SSE = 'http://sse.test/events';

const seed: FakeProject[] = [
  { id: 1, name: 'Planned project', status: 'planned', programme: 'FCT' },
  { id: 2, name: 'Active project', status: 'active', programme: 'FCT' },
  { id: 3, name: 'On hold project', status: 'on_hold', programme: 'Horizon Europe' },
  { id: 4, name: 'Completed project', status: 'completed', programme: 'Horizon Europe' },
  { id: 5, name: 'Cancelled project', status: 'cancelled', programme: 'FCT' },
];

async function renderDashboard() {
  installFakeProjectsApi(API, seed);
  render(<ProjectStatusTracker apiUrl={API} sseUrl={SSE} />);
  await screen.findByRole('cell', { name: 'Planned project' });
}

const legendItem = (label: string) => screen.getByRole('button', { name: label });
const chart = () => screen.getByTestId('status-chart');

describe('status chart legend', () => {
  it('hides a status when clicked and shows it again when clicked a second time', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    expect(screen.getByText('Click a status to hide or show it.')).toBeInTheDocument();
    expect(chart()).toHaveAttribute('data-labels', 'Planned|Active|On Hold|Completed|Cancelled');
    expect(chart()).toHaveTextContent('1,1,1,1,1');
    expect(legendItem('Cancelled')).toHaveAttribute('aria-pressed', 'true');

    await user.click(legendItem('Cancelled'));

    expect(legendItem('Cancelled')).toHaveAttribute('aria-pressed', 'false');
    expect(legendItem('Cancelled')).toHaveStyle({ textDecoration: 'line-through' });
    expect(chart()).toHaveAttribute('data-labels', 'Planned|Active|On Hold|Completed');
    expect(chart()).toHaveTextContent('1,1,1,1');
    expect(chart()).not.toHaveAttribute('data-labels', /Cancelled/);

    await user.click(legendItem('Cancelled'));

    expect(legendItem('Cancelled')).toHaveAttribute('aria-pressed', 'true');
    expect(legendItem('Cancelled')).toHaveStyle({ textDecoration: 'none' });
    expect(chart()).toHaveAttribute('data-labels', 'Planned|Active|On Hold|Completed|Cancelled');
    expect(chart()).toHaveTextContent('1,1,1,1,1');
  });

  it('keeps only the remaining status when the other three are hidden', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    for (const status of ['Planned', 'On Hold', 'Completed']) {
      await user.click(legendItem(status));
    }

    expect(chart()).toHaveAttribute('data-labels', 'Active|Cancelled');
    expect(chart()).toHaveTextContent('1,1');

    await user.click(legendItem('Cancelled'));

    // The chart gets only the active status, so the bar scale recalculates from one bar.
    expect(chart()).toHaveAttribute('data-labels', 'Active');
    expect(chart()).toHaveTextContent('1');
    expect(legendItem('Active')).toHaveAttribute('aria-pressed', 'true');
    expect(legendItem('Planned')).toHaveAttribute('aria-pressed', 'false');
    expect(legendItem('On Hold')).toHaveAttribute('aria-pressed', 'false');
    expect(legendItem('Completed')).toHaveAttribute('aria-pressed', 'false');
    expect(legendItem('Cancelled')).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows an empty state when every status is hidden, and recovers when one is shown', async () => {
    const user = userEvent.setup();
    await renderDashboard();

    for (const status of ['Planned', 'Active', 'On Hold', 'Completed', 'Cancelled']) {
      await user.click(legendItem(status));
    }

    expect(screen.queryByTestId('status-chart')).not.toBeInTheDocument();
    expect(screen.getByText('No statuses selected. Click a status in the legend to display data.')).toBeInTheDocument();

    await user.click(legendItem('Completed'));

    expect(screen.queryByText('No statuses selected. Click a status in the legend to display data.')).not.toBeInTheDocument();
    expect(chart()).toHaveAttribute('data-labels', 'Completed');
    expect(chart()).toHaveTextContent('1');
  });

  it('keeps hidden statuses hidden when another dashboard filter changes', async () => {
    const user = userEvent.setup();
    await renderDashboard();
    await user.click(legendItem('Cancelled'));

    await user.selectOptions(screen.getByRole('combobox', { name: 'Funding programme' }), 'FCT');

    expect(legendItem('Cancelled')).toHaveAttribute('aria-pressed', 'false');
    expect(chart()).toHaveAttribute('data-labels', 'Planned|Active|On Hold|Completed');
    expect(chart()).toHaveTextContent('1,1,0,0');
  });
});
