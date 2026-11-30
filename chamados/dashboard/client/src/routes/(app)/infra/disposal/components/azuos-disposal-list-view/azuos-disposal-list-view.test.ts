import { type Computer } from '@template/shared/schemas/computer.schema';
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
import { machineLabelOf } from '$lib/hooks/use-disposal-list/disposal-data-view.util';
import DisposalListView, {
  disposalDepartmentField,
  disposalPanelFields,
} from './azuos-disposal-list-view.svelte';

const DEFECT = computerOf({
  id: 9,
  disposedAt: '2026-08-09T12:00:00.000Z',
  disposalType: 'defect',
  disposalReason: 'Fonte queimada.',
});

function setup(
  over: {
    computers?: Computer[];
    layout?: 'card' | 'table';
    restoring?: Computer | null;
    state?: Partial<typeof SETTLED_DATA_VIEW> & { actionError?: string | null };
  } = {},
) {
  const computers = over.computers ?? [DEFECT];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onOpenMachine: vi.fn(),
    onAskRestore: vi.fn(),
    onCancelRestore: vi.fn(),
    onConfirmRestore: vi.fn(),
  };
  render(DisposalListView, {
    props: {
      data: {
        computers,
        visibleComputers: computers,
        departments: ['Financeiro'],
        responsibles: [],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', computers.length),
          cardCounts: { defect: 1, scrap: 0, month: 0, 'without-reason': 0 },
          indicatorCounts: { 'without-department': 1, 'with-responsible': 1 },
        }),
        restoring: over.restoring ?? null,
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosDisposalListView', () => {
  // feliz
  it('prefers the nickname the IT team gave, and falls back to the machine name', () => {
    expect(machineLabelOf(DEFECT)).toBe('Recepção — micro do balcão');
    expect(machineLabelOf(computerOf({ displayName: null }))).toBe('RECEPCAO-09');
  });

  // feliz
  it('shows why each machine left, and filters by the defect card', async () => {
    const actions = setup();

    expect(screen.getByText('Fonte queimada.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Com defeito 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('defect');
  });

  // feliz
  it('offers the department beside the search, and the kind, the person and the date in the panel', () => {
    expect(disposalDepartmentField('Financeiro', ['Financeiro']).value).toBe('Financeiro');
    expect(disposalPanelFields({}, []).map((field) => [field.key, field.control])).toEqual([
      ['kind', 'pills'],
      ['responsible', 'person'],
      ['disposedIn', 'select'],
    ]);
  });

  // feliz
  it('opens the record from the card and asks to restore from its menu', async () => {
    const actions = setup();

    await userEvent.click(screen.getByRole('button', { name: /Ver ficha de Recepção/ }));
    expect(actions.onOpenMachine).toHaveBeenCalledOnce();
    await userEvent.click(
      screen.getByRole('button', { name: 'Ações de Recepção — micro do balcão' }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Voltar ao inventário' }));
    expect(actions.onAskRestore).toHaveBeenCalledOnce();
  });

  // feliz
  it('opens the record from the whole table row', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(
      screen.getByRole('row', { name: 'Ver ficha de Recepção — micro do balcão' }),
    );
    expect(actions.onOpenMachine).toHaveBeenCalledOnce();
  });

  // feliz
  it('asks before putting a machine back, saying what changes', () => {
    setup({ restoring: DEFECT });

    expect(screen.getByText(/volta para as listas do dia a dia/)).toBeInTheDocument();
  });

  // triste
  it('explains where disposal happens when the list is empty', () => {
    setup({ computers: [], state: { isEmpty: true } });

    expect(screen.getByText(/descarte ele pela ficha dele/)).toBeInTheDocument();
  });

  // triste
  it('keeps the failure of a restore on screen, with the reason', () => {
    setup({ state: { actionError: 'Seu perfil não permite alterar o cadastro.' } });

    expect(
      screen.getAllByText('Seu perfil não permite alterar o cadastro.').length,
    ).toBeGreaterThan(0);
  });

  // triste
  it('says the machine is out of use when nobody told why', () => {
    setup({
      computers: [computerOf({ disposedAt: '2026-08-09T12:00:00.000Z', disposalType: null })],
    });

    expect(screen.getByText('Fora de uso')).toBeInTheDocument();
  });
});
