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
import InventoryListView, {
  inventoryDetailOf,
  inventoryPanelFields,
} from './azuos-inventory-list-view.svelte';

function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 1,
    name: 'Cadeira giratória',
    category: 'furniture',
    unit: 'unit',
    location: 'Sala da contabilidade',
    department: null,
    userId: null,
    userName: null,
    code: 'PAT-0101',
    note: null,
    photoUrl: 'https://r2.exemplo/foto.webp',
    balance: 3,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'manutencao@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...overrides,
  };
}

function setup(
  over: {
    items?: InventoryItem[];
    layout?: 'card' | 'table';
    deleting?: InventoryItem | null;
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const items = over.items ?? [item()];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onRegister: vi.fn(),
    onEdit: vi.fn(),
    onAskDelete: vi.fn(),
    onCancelDelete: vi.fn(),
    onConfirmDelete: vi.fn(),
  };
  render(InventoryListView, {
    props: {
      data: {
        items,
        visibleItems: items,
        people: [{ id: 'u-ana', name: 'Ana Prado', photo: null }],
        departments: ['Financeiro'],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', items.length),
          cardCounts: {
            'with-person': 0,
            'without-person': 1,
            'without-photo': 0,
            'out-of-stock': 0,
          },
          indicatorCounts: { 'without-place': 0, 'without-code': 0, recent: 0 },
        }),
        deleting: over.deleting ?? null,
      },
      state: { ...SETTLED_DATA_VIEW, isDeleting: false, deleteError: null, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosInventoryListView', () => {
  // feliz
  it('shows the product with its category, place and measure, and filters by a card', async () => {
    const actions = setup();

    expect(screen.getByText('Cadeira giratória')).toBeInTheDocument();
    expect(inventoryDetailOf(item())).toBe('Sala da contabilidade · Unidade');
    await userEvent.click(screen.getByRole('button', { name: /Sem responsável 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('without-person');
  });

  // feliz
  it('offers the person picker with the photo, the department and the measure in the panel', () => {
    const fields = inventoryPanelFields(
      { person: 'u-ana' },
      [{ id: 'u-ana', name: 'Ana Prado', photo: null }],
      ['TI'],
    );

    expect(fields.map((field) => [field.key, field.control])).toEqual([
      ['person', 'person'],
      ['department', 'select'],
      ['unit', 'select'],
    ]);
    expect(fields[0]?.value).toBe('u-ana');
  });

  // feliz
  it('opens the correction from anywhere on the card', async () => {
    const actions = setup();
    await userEvent.click(screen.getByRole('button', { name: /Editar Cadeira giratória/ }));
    expect(actions.onEdit).toHaveBeenCalledOnce();
  });

  // feliz
  it('opens the correction from the whole table row, and deletes from its menu', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(screen.getByRole('row', { name: 'Editar Cadeira giratória' }));
    expect(actions.onEdit).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Ações de Cadeira giratória' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Excluir' }));
    expect(actions.onAskDelete).toHaveBeenCalledOnce();
  });

  // feliz
  it('names the product in the deletion question', () => {
    setup({ deleting: item() });

    expect(screen.getByText(/"Cadeira giratória" sai do inventário/)).toBeInTheDocument();
  });

  // triste
  it('says nothing exists yet without blaming a filter, and offers to register', async () => {
    const actions = setup({ items: [], state: { isEmpty: true } });

    expect(screen.getByText('Nenhum produto cadastrado ainda')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Cadastrar produto' }).at(-1)!);
    expect(actions.onRegister).toHaveBeenCalled();
  });

  // triste
  it('says when the list does not show everything', () => {
    setup({ state: { isTruncated: true } });

    expect(screen.getByText(/A lista mostra os primeiros produtos/)).toBeInTheDocument();
  });

  // triste
  it('draws a product with nothing but a name (edge case)', () => {
    setup({ items: [item({ location: null, code: null, photoUrl: null, userName: null })] });

    expect(screen.getAllByText('Sem foto').length).toBeGreaterThan(0);
  });
});
