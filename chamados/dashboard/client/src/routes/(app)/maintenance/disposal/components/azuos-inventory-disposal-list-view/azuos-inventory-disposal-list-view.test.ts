import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import InventoryDisposalListView, {
  disposalReasonField,
  disposalSummaryOf,
  inventoryDisposalPanelFields,
} from './azuos-inventory-disposal-list-view.svelte';

function disposal(overrides: Partial<InventoryMovement> = {}): InventoryMovement {
  return {
    id: 1,
    itemId: 1,
    itemName: 'Cadeira giratória',
    itemUnit: 'unit',
    type: 'disposal',
    quantity: 2,
    balanceAfter: 5,
    reason: 'broken',
    note: 'Base rachou; sem conserto.',
    createdAt: '2026-09-15T12:00:00.000Z',
    createdBy: 'manutencao@azuos.local',
    ...overrides,
  };
}

function setup(
  over: {
    disposals?: InventoryMovement[];
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const disposals = over.disposals ?? [
    disposal(),
    disposal({ id: 2, itemName: 'Leite', reason: 'expired', quantity: 3, note: null }),
  ];
  const actions = { ...dataViewActionsOf(() => vi.fn()), onRetry: vi.fn(), onRegister: vi.fn() };
  render(InventoryDisposalListView, {
    props: {
      data: {
        disposals,
        visibleDisposals: disposals,
        units: 5,
        items: ['Cadeira giratória', 'Leite'],
        authors: [],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', disposals.length),
          cardCounts: { month: 0, emptied: 0, broken: 1, expired: 1 },
          indicatorCounts: { lost: 0, 'with-note': 1 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosInventoryDisposalListView', () => {
  // feliz
  it('shows what was discarded, how much, why and what was left', () => {
    setup();

    expect(screen.getByText('Cadeira giratória')).toBeInTheDocument();
    expect(screen.getByText('Base rachou; sem conserto.')).toBeInTheDocument();
    expect(screen.getByText('2 descartes · 5 unidades')).toBeInTheDocument();
  });

  // feliz
  it('filters by the "broken" card and asks to register another disposal', async () => {
    const actions = setup();

    await userEvent.click(screen.getByRole('button', { name: /Quebrados 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('broken');
    await userEvent.click(screen.getByRole('button', { name: 'Registrar descarte' }));
    expect(actions.onRegister).toHaveBeenCalledOnce();
  });

  // feliz
  it('offers the reason beside the search, and the product, the person and the date in the panel', () => {
    expect(disposalReasonField('lost').value).toBe('lost');
    expect(inventoryDisposalPanelFields({}, ['Leite'], []).map((field) => field.key)).toEqual([
      'item',
      'author',
      'createdIn',
    ]);
  });

  // feliz
  it('lists the same disposals in the table', () => {
    setup({ layout: 'table' });

    expect(screen.getByRole('columnheader', { name: 'Quem registrou' })).toBeInTheDocument();
    expect(screen.getByText('Leite')).toBeInTheDocument();
  });

  // triste
  it('speaks in the singular for one disposal of one unit', () => {
    expect(disposalSummaryOf(1, 1)).toBe('1 descarte · 1 unidade');
  });

  // triste
  it('says nothing was discarded yet, without blaming a filter', () => {
    setup({ disposals: [], state: { isEmpty: true } });
    expect(screen.getByText('Nenhum descarte registrado')).toBeInTheDocument();
  });

  // triste
  it('says the list was cut', () => {
    setup({ state: { isTruncated: true } });
    expect(screen.getByText(/Os mais antigos continuam guardados/)).toBeInTheDocument();
  });
});
