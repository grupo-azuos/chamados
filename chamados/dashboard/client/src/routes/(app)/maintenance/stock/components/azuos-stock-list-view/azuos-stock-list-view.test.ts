import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import { groupStock, type StockGroup } from '$lib/utils/inventory-stock-group.util';
import StockListView, { stockDetailOf, stockFeaturedField } from './azuos-stock-list-view.svelte';

function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 1,
    name: 'Café torrado e moído 500 g',
    category: 'pantry',
    unit: 'package',
    location: 'Copa',
    department: null,
    userId: null,
    userName: null,
    code: null,
    note: null,
    photoUrl: null,
    balance: 7,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'manutencao@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...overrides,
  };
}

const sugar = item({ id: 2, name: 'Açúcar refinado', unit: 'kilogram', balance: 0 });

function setup(
  over: {
    groups?: StockGroup[];
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const groups = over.groups ?? groupStock([item(), sugar]);
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onEntry: vi.fn(),
    onExit: vi.fn(),
    onOpenInventory: vi.fn(),
  };
  render(StockListView, {
    props: {
      data: {
        groups,
        visibleGroups: groups,
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', groups.length),
          cardCounts: { 'in-stock': 1, 'out-of-stock': 1, linked: 0, 'in-use': 0 },
          indicatorCounts: { 'last-one': 0, 'without-place': 0 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosStockListView', () => {
  // feliz
  it('shows how much there is of each product, and filters by the "out of stock" card', async () => {
    const actions = setup();

    expect(screen.getByText('Pacote')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Sem estoque 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('out-of-stock');
    expect(stockFeaturedField('pantry').value).toBe('pantry');
  });

  // feliz
  it('asks for an entry and for an exit of the product that was clicked', async () => {
    const actions = setup();

    await userEvent.click(screen.getAllByRole('button', { name: 'Entrada' })[0]!);
    expect(actions.onEntry).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'Café torrado e moído 500 g' }),
    );
    await userEvent.click(screen.getAllByRole('button', { name: 'Saída' })[0]!);
    expect(actions.onExit).toHaveBeenCalledOnce();
  });

  // feliz
  it('moves the product from the menu of the table row', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(
      screen.getByRole('button', { name: 'Movimentar Café torrado e moído 500 g' }),
    );
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Saída' }));
    expect(actions.onExit).toHaveBeenCalledOnce();
  });

  // feliz
  it('shows CADEIRA and cadeira as one card with how many are in use', () => {
    const [chairs] = groupStock([
      item({ name: 'Cadeira', balance: 2 }),
      item({ id: 3, name: 'CADEIRA', balance: 1 }),
    ]);

    expect(stockDetailOf(chairs!)).toBe('Mercadinho · 2 em uso');
  });

  // triste
  it('does not offer to take from what ran out', () => {
    setup();

    expect(screen.getAllByRole('button', { name: 'Saída' })[1]).toBeDisabled();
  });

  // triste
  it('points to the inventory when there is no product at all', async () => {
    const actions = setup({ groups: [], state: { isEmpty: true } });

    await userEvent.click(screen.getByRole('button', { name: 'Abrir o inventário' }));
    expect(actions.onOpenInventory).toHaveBeenCalledOnce();
  });

  // triste
  it('says when the list came cut, and shows the reason of a failure', () => {
    setup({ state: { isTruncated: true } });
    expect(screen.getByText(/A lista mostra os primeiros produtos/)).toBeInTheDocument();
  });
});
