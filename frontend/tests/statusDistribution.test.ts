import { Chart } from 'chart.js';
import { describe, expect, it, vi } from 'vitest';
import {
    createStatusDistributionData,
    createStatusDistributionOptions,
    createDoughnutCenterPlugin,
    visibleProjectTotal,
    type Stats,
} from '../src/ProjectStatusTracker';
import { createBarOptions, createDoughnutOptions } from '../src/ProjectStatusTracker';


const stats: Stats = {
    total: 10,
    planned: 2,
    active: 3,
    on_hold: 1,
    completed: 3,
    cancelled: 1,
};

describe('status distribution chart', () => {
    it('maps project statistics to the chart datasets in the expected order', () => {
        const chart = createStatusDistributionData(stats);

        expect(chart.labels).toEqual(['Planned', 'Active', 'On Hold', 'Completed', 'Cancelled']);
        expect(chart.datasets[0].data).toEqual([2, 3, 1, 3, 1]);
        expect(chart.datasets[0].backgroundColor).toEqual(['#77827a', '#3f6fb0', '#c08c1a', '#0a7d5f', '#a8452c']);
    });

    it('leaves hidden statuses out of the labels, values and colours', () => {
        const chart = createStatusDistributionData(stats, new Set(['on_hold', 'cancelled']));

        expect(chart.labels).toEqual(['Planned', 'Active', 'Completed']);
        expect(chart.datasets[0].data).toEqual([2, 3, 3]);
        expect(chart.datasets[0].backgroundColor).toEqual(['#77827a', '#3f6fb0', '#0a7d5f']);
    });

    it('counts only the projects whose status is visible', () => {
        expect(visibleProjectTotal(stats)).toBe(10);
        expect(visibleProjectTotal(stats, new Set(['on_hold', 'cancelled']))).toBe(8);
        expect(visibleProjectTotal(stats, new Set(['planned', 'active', 'on_hold', 'completed', 'cancelled']))).toBe(0);
    });

    it('uses the visible total for tooltip percentages', () => {
        const options = createBarOptions(stats, new Set(['planned', 'on_hold', 'completed', 'cancelled']));
        const label = options.plugins.tooltip.callbacks.label;

        expect(label({ raw: 3 })).toBe(' 3 projects (100%)');
    });

    it('draws the total and its label at the center of the doughnut', () => {
        const ctx = {
            save: vi.fn(),
            restore: vi.fn(),
            fillText: vi.fn(),
            textAlign: '',
            textBaseline: '',
            fillStyle: '',
            font: '',
        };
        const plugin = createDoughnutCenterPlugin();
        const chart = {
            ctx,
            data: createStatusDistributionData(stats),
            getDatasetMeta: () => ({ data: [{ x: 50, y: 60 }] }),
        };

        plugin.afterDraw?.(chart as never, {} as never, {} as never);

        expect(ctx.fillText).toHaveBeenNthCalledWith(1, '10', 50, 53);
        expect(ctx.fillText).toHaveBeenNthCalledWith(2, 'projects', 50, 77);
    });

    it('reads the current visible total from the chart when no total is passed', () => {
        const ctx = {
            save: vi.fn(),
            restore: vi.fn(),
            fillText: vi.fn(),
            textAlign: '',
            textBaseline: '',
            fillStyle: '',
            font: '',
        };
        const plugin = createDoughnutCenterPlugin();
        const chart = {
            ctx,
            data: { datasets: [{ data: [2, 3, 3] }] },
            getDatasetMeta: () => ({ data: [{ x: 50, y: 60 }] }),
        };

        plugin.afterDraw?.(chart as never, {} as never, {} as never);

        expect(ctx.fillText).toHaveBeenNthCalledWith(1, '8', 50, 53);
        expect(ctx.fillText).toHaveBeenNthCalledWith(2, 'projects', 50, 77);
     });

    it('updates the center total when the chart data changes', () => {
        const ctx = { save: vi.fn(), restore: vi.fn(), fillText: vi.fn() };
        const plugin = createDoughnutCenterPlugin();
        const chart = {
            ctx,
            data: createStatusDistributionData(stats),
            getDatasetMeta: () => ({ data: [{ x: 50, y: 60 }] }),
        };
        plugin.afterDraw?.(chart as never, {} as never, {} as never);

        // A filter leaves one project: react-chartjs-2 updates the data, not the plugin
        chart.data = createStatusDistributionData({ total: 1, planned: 0, active: 1, on_hold: 0, completed: 0, cancelled: 0 });
        plugin.afterDraw?.(chart as never, {} as never, {} as never);

        expect(ctx.fillText).toHaveBeenNthCalledWith(3, '1', 50, 53);
        expect(ctx.fillText).toHaveBeenNthCalledWith(4, 'project', 50, 77);
    });

    it('formats tooltip values with their percentage of all projects', () => {
        const options = createStatusDistributionOptions(stats);
        const label = options.plugins.tooltip.callbacks.label;

        expect(label({ raw: 3 })).toBe(' 3 projects (30%)');
        expect(label({ raw: 5 })).toBe(' 5 projects (50%)');
    });

    it('avoids division by zero when there are no projects', () => {
        const options = createStatusDistributionOptions({
            total: 0,
            planned: 0,
            active: 0,
            on_hold: 0,
            completed: 0,
            cancelled: 0,
        });

        expect(options.plugins.tooltip.callbacks.label({ raw: 0 })).toBe(' 0 projects (0%)');
    });



    describe('chart options', () => {
    it('doughnut: responsive, legend at the bottom', () => {
        const options = createDoughnutOptions(stats);

        expect(options.responsive).toBe(true);
        expect(options.maintainAspectRatio).toBe(false);
        expect(options.animation).toBe(false);
        expect(options.plugins.legend.position).toBe('bottom');
    });

    it('bar: no legend, starts at zero and uses whole-number ticks', () => {
        const options = createBarOptions(stats);

        expect(options.animation).toBe(false);
        expect(options.plugins.legend.display).toBe(false);
        expect(options.scales.y.beginAtZero).toBe(true);
        expect(options.scales.y.ticks.precision).toBe(0);
    });

    it.each([
        ['doughnut', createDoughnutOptions],
        ['bar', createBarOptions],
    ])('%s: tooltip shows the percentage of all projects', (_name, create) => {
        const label = create(stats).plugins.tooltip.callbacks.label;

        expect(label({ raw: 3 })).toBe(' 3 projects (30%)');
    });

    it('rounds the percentage to a whole number', () => {
        const label = createBarOptions({ total: 3, planned: 1, active: 1, on_hold: 0, completed: 1, cancelled: 0 })
            .plugins.tooltip.callbacks.label;

        expect(label({ raw: 1 })).toBe(' 1 project (33%)');
        expect(label({ raw: 2 })).toBe(' 2 projects (67%)');
    });

    it('treats a missing raw value as zero', () => {
        expect(createBarOptions(stats).plugins.tooltip.callbacks.label({})).toBe(' 0 projects (0%)');
    });
});

    describe('hover tooltip', () => {
        it.each([
            ['doughnut', createDoughnutOptions],
            ['bar', createBarOptions],
        ])('%s: shows the status name, number of projects and percentage', (_name, create) => {
            const { title, label } = create(stats).plugins.tooltip.callbacks;

            expect(title([{ label: 'Active' }])).toBe('Active');
            expect(label({ label: 'Active', raw: 3 })).toBe(' 3 projects (30%)');
        });

        it('has no title when nothing is hovered', () => {
            expect(createDoughnutOptions(stats).plugins.tooltip.callbacks.title([])).toBe('');
        });

        it('is dismissed when the pointer leaves the chart', () => {
            // The charts keep Chart.js's default events, which hide the tooltip on mouseout.
            for (const options of [createDoughnutOptions(stats), createBarOptions(stats)]) {
                expect(options).not.toHaveProperty('events');
            }
            expect(Chart.defaults.events).toContain('mouseout');
        });
    });
});
