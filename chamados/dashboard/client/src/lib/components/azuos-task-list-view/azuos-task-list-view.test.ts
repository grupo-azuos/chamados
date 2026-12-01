import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type TaskListModel } from '$lib/hooks/use-task-list/use-task-list.svelte';
import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
} from '$lib/utils/data-view.fixture.test-support';
import { TEST_NOW, taskFixture } from '$lib/utils/task-fixture.test-support';
import TaskListView, { taskOwnerField, taskPanelFields } from './azuos-task-list-view.svelte';

function setup(
  over: Partial<TaskListModel['data']> = {},
  state: Partial<TaskListModel['state']> = {},
  layout: 'card' | 'table' = 'card',
) {
  const tasks = over.tasks ?? [taskFixture()];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onViewChange: vi.fn(),
    onMonthChange: vi.fn(),
    onRangeChange: vi.fn(),
    onShiftWindow: vi.fn(),
    onWindowToday: vi.fn(),
    onZoom: vi.fn(),
    onOpen: vi.fn(),
    onClose: vi.fn(),
    onMove: vi.fn(),
    onStage: vi.fn(),
    onToggleStep: vi.fn(),
    onRemoveLink: vi.fn(),
    onAskRemove: vi.fn(),
    onCancelRemove: vi.fn(),
    onConfirmRemove: vi.fn(),
    onRestore: vi.fn(),
    onRetry: vi.fn(),
    onNew: vi.fn(),
    onRefuse: vi.fn(),
    map: { onPeopleChange: vi.fn(), onIslandMove: vi.fn(), onResetLayout: vi.fn() },
    onNewStage: vi.fn(),
    onEditStage: vi.fn(),
  };
  render(TaskListView, {
    props: {
      data: {
        area: 'infra',
        view: 'list',
        tasks,
        visibleTasks: tasks,
        total: tasks.length,
        alerts: { overdue: 1, dueSoon: 0 },
        listView: dataViewStateOf({
          paging: dataViewPagingOf(layout, tasks.length),
          cardCounts: { open: 1, overdue: 1, 'due-soon': 0, done: 0 },
          indicatorCounts: { unowned: 0, 'pending-steps': 1, linked: 1 },
        }),
        month: '2026-11',
        window: { from: '2026-11-16', to: '2026-12-20' },
        zoom: 'month',
        map: { peopleIds: [], positions: {} },
        stages: [],
        people: [],
        selected: null,
        removing: null,
        today: '2026-11-23',
        now: TEST_NOW,
        ...over,
      },
      state: {
        isLoading: false,
        isRefetching: false,
        isEmpty: false,
        isFilteredOut: false,
        hasFilter: false,
        isTruncated: false,
        isMutating: false,
        error: null,
        actionError: null,
        ...state,
      },
      actions,
    },
  });

  return actions;
}

describe('AzuosTaskListView', () => {
  // feliz
  it('lists the tasks in cards, filters by the overdue card, switches the mode and creates one', async () => {
    const actions = setup();

    expect(screen.getByText('Trocar o switch da sala 2')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Atrasadas 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('overdue');
    await userEvent.click(screen.getByRole('button', { name: 'Ver em quadro' }));
    expect(actions.onViewChange).toHaveBeenCalledWith('board');
    await userEvent.click(screen.getByRole('button', { name: 'Nova tarefa' }));
    expect(actions.onNew).toHaveBeenCalled();
  });

  // feliz
  it('opens the task from the whole table row', async () => {
    const actions = setup({}, {}, 'table');

    await userEvent.click(screen.getAllByRole('row').at(-1)!);
    expect(actions.onOpen).toHaveBeenCalled();
  });

  // feliz
  it('offers the owner with the photo beside the search, and the rest in the panel', () => {
    expect(taskOwnerField('person-ana', []).control).toBe('person');
    expect(
      taskPanelFields({}, [{ id: 4, label: 'Testes' } as never]).map((field) => field.key),
    ).toEqual(['status', 'origin', 'mine', 'archived']);
    expect(taskPanelFields({}, [{ id: 4, label: 'Testes' } as never])[0]?.options.at(-1)).toEqual({
      value: 'stage:4',
      label: 'Testes',
    });
  });

  // feliz
  it('draws the calendar in place of the list, even with no task in the month', () => {
    setup({ view: 'calendar', tasks: [] }, { isEmpty: true });

    expect(screen.queryByText('Nenhuma tarefa ainda')).not.toBeInTheDocument();
  });

  // triste
  it('shows the skeleton while the list loads, never "no tasks"', () => {
    setup({ tasks: [] }, { isLoading: true });

    expect(screen.getByLabelText('Carregando tarefas')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByText('Nenhuma tarefa ainda')).not.toBeInTheDocument();
  });

  // triste
  it('explains the empty list and the list emptied by the cuts', () => {
    setup({ tasks: [] }, { isFilteredOut: true, hasFilter: true });

    expect(screen.getByText('Nenhuma tarefa encontrada')).toBeInTheDocument();
  });

  // triste
  it('shows the error with a retry, and the failure of an action', async () => {
    const actions = setup({}, { error: 'Servidor fora.', actionError: 'Não deu para mover.' });

    expect(screen.getByText('Não deu para mover.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(actions.onRetry).toHaveBeenCalled();
  });
});
