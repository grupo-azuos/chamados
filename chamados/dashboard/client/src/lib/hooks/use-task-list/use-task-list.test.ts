import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { taskFixture } from '$lib/utils/task-fixture.test-support';
import Harness from './use-task-list-harness.test.svelte';
import { monthRange, shiftMonth, type TaskListModel } from './use-task-list.svelte';

vi.mock('$lib/api/tasks.api', () => ({
  tasksApi: {
    list: vi.fn(),
    setStatus: vi.fn(),
    setStage: vi.fn(),
    setStepDone: vi.fn(),
    removeLink: vi.fn(),
    restore: vi.fn(),
    remove: vi.fn(),
  },
}));
vi.mock('$lib/api/tickets.api', () => ({
  ticketsApi: { teamOptions: vi.fn(() => Promise.resolve([])) },
}));

const { tasksApi } = await import('$lib/api/tasks.api');

function pageOf(items = [taskFixture()], total = items.length) {
  return { items, total, page: 1, pageSize: 200, alerts: { overdue: 0, dueSoon: 0 } };
}

function mount(): TaskListModel {
  let model!: TaskListModel;
  render(Harness, { props: { onReady: (ready: TaskListModel) => (model = ready) } });

  return model;
}

async function mountLoaded(): Promise<TaskListModel> {
  const model = mount();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

describe('task month helpers', () => {
  // feliz
  it('gives the first and last day of a month, February included', () => {
    expect(monthRange('2026-11')).toEqual({ from: '2026-11-01', to: '2026-11-30' });
    expect(monthRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });

  // triste
  it('crosses the turn of the year both ways', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01');
    expect(shiftMonth('2027-01', -1)).toBe('2026-12');
  });
});

describe('useTaskListModel', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.mocked(tasksApi.list).mockReset().mockResolvedValue(pageOf());
  });

  // feliz
  it('brings what fits in the cut at once, in use, and pages the cards on screen', async () => {
    const model = await mountLoaded();

    expect(tasksApi.list).toHaveBeenCalledWith(
      expect.objectContaining({ area: 'infra', archived: 'hide', page: 1, pageSize: 200 }),
    );
    expect(model.data.tasks).toHaveLength(1);
    expect(model.data.visibleTasks).toHaveLength(1);
  });

  // feliz
  it('filters by the card on screen, and sends the owner and the situation to the server', async () => {
    vi.mocked(tasksApi.list).mockResolvedValue(
      pageOf([taskFixture(), taskFixture({ id: 2, status: 'done' })]),
    );
    const model = await mountLoaded();

    model.actions.onCardToggle('done');
    flushSync();
    expect(model.data.tasks.map((task) => task.id)).toEqual([2]);
    expect(tasksApi.list).toHaveBeenCalledTimes(1);

    model.actions.onFeaturedChange('person-ana');
    model.actions.onPanelFilterChange('status', 'open');
    await waitFor(() =>
      expect(tasksApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ ownerId: 'person-ana', status: 'open' }),
      ),
    );
  });

  // triste
  it('separates no task at all from a cut that hid everything', async () => {
    vi.mocked(tasksApi.list).mockResolvedValue(pageOf([]));
    expect((await mountLoaded()).state.isEmpty).toBe(true);

    vi.mocked(tasksApi.list).mockResolvedValue(pageOf());
    const filtered = await mountLoaded();
    filtered.actions.onIndicatorToggle('unowned');
    flushSync();
    expect(filtered.state.isFilteredOut).toBe(true);
  });

  // triste
  it('shows the reason the list did not load', async () => {
    vi.mocked(tasksApi.list).mockRejectedValue(new ApiError(500, 'Servidor fora.'));
    const model = mount();

    await waitFor(() => expect(model.state.error).toBe('Servidor fora.'));
  });
});
