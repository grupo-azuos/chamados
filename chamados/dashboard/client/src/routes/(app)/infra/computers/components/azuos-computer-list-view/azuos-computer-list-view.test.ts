import { type ComputerListItem } from '@template/shared/schemas/computer.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { computerOf } from '$lib/utils/computer.fixture.test-support';
import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import ComputerListView, {
  ALERT_FILTER_LABELS,
  computerDepartmentField,
  computerPanelFields,
} from './azuos-computer-list-view.svelte';

function renderView(
  over: {
    computers?: ComputerListItem[];
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW> & { exportError?: string | null };
  } = {},
) {
  const computers = over.computers ?? [computerOf({ id: 9, isOnline: true })];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onSortChange: vi.fn(),
    onRetry: vi.fn(),
    onOpen: vi.fn(),
    onRegister: vi.fn(),
    onExportReport: vi.fn(),
  };
  render(ComputerListView, {
    props: {
      data: {
        computers,
        visibleComputers: computers,
        total: computers.length,
        fetched: computers.length,
        neverSeen: 2,
        scheduledFor: {},
        departmentOptions: [{ value: 'none', label: 'Não informado' }],
        responsibleOptions: [],
        sort: { field: 'number', direction: 'asc' },
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', computers.length),
          cardCounts: { online: 1, critical: 0, attention: 3, alerts: 0 },
          indicatorCounts: {
            offline: 0,
            upgrade: 1,
            cpu: 0,
            memory: 0,
            'never-seen': 2,
            preventive: 0,
          },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosComputerListView', () => {
  // feliz
  it('shows the cards of the park, with the machines without the agent, and filters by one', async () => {
    const actions = renderView();

    expect(screen.getByText('2 sem o agente instalado')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Online agora 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('online');
    await userEvent.click(
      screen.getByRole('button', { name: 'Precisa de upgrade 1: filtrar a lista' }),
    );
    expect(actions.onIndicatorToggle).toHaveBeenCalledWith('upgrade');
  });

  // feliz
  it('keeps every filter it had, in the panel, with the person picker for the responsible', () => {
    const fields = computerPanelFields({ archived: 'yes' }, []);

    expect(fields.map((field) => field.key)).toEqual([
      'responsible',
      'connection',
      'health',
      'resource',
      'upgrade',
      'kind',
      'alert',
      'preventive',
      'archived',
    ]);
    expect(fields[0]).toMatchObject({
      control: 'person',
      options: [{ value: 'none', label: '(Sem responsável)' }],
    });
    expect(fields.at(-1)?.value).toBe('yes');
    expect(computerDepartmentField('8', []).key).toBe('department');
    expect(ALERT_FILTER_LABELS.disk).toBe('Disco quase cheio');
  });

  // feliz
  it('opens the machine from the whole table row, and registers and exports from the header', async () => {
    const actions = renderView({ layout: 'table' });

    await userEvent.click(screen.getAllByRole('row').at(-1)!);
    expect(actions.onOpen).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar computador' }));
    expect(actions.onRegister).toHaveBeenCalled();
  });

  // triste
  it('explains the empty park and keeps the failure of the report on screen', () => {
    renderView({ computers: [], state: { isEmpty: true, exportError: 'Sem permissão.' } });

    expect(screen.getByText('Nenhum computador cadastrado')).toBeInTheDocument();
    expect(screen.getByText('Sem permissão.')).toBeInTheDocument();
  });

  // triste
  it('says the list was cut', () => {
    renderView({ state: { isTruncated: true } });

    expect(screen.getByText(/Vieram 1 de 1 computadores/)).toBeInTheDocument();
  });
});
