import { boardDrillSchema, drillParam } from '@template/shared/schemas/board-drill.schema';
import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-inventory-list-harness.test.svelte';
import { type InventoryListModel } from './use-inventory-list.svelte';

vi.mock('$lib/api/inventory-items.api', () => ({
  inventoryItemsApi: { list: vi.fn(), remove: vi.fn() },
}));

const { inventoryItemsApi } = await import('$lib/api/inventory-items.api');

/* O endereço da tela: com `?drill=`, a lista veio de um clique no Painel. */
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL(`http://localhost/maintenance/inventory${address.search}`);
    },
    data: {},
  },
}));

const DRILL = boardDrillSchema.parse({
  source: 'inventoryItems',
  groupBy: 'category',
  filterId: null,
  key: 'chair',
  label: 'Cadeira',
  title: 'Produtos por categoria',
});

function openFromBoard() {
  address.search = `?drill=${encodeURIComponent(drillParam(DRILL))}`;
}

function item(over: Partial<InventoryItem> = {}): InventoryItem {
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
    ...over,
  };
}

function page(items: InventoryItem[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

function mountModel(): InventoryListModel {
  let model!: InventoryListModel;
  render(Harness, { props: { onReady: (ready: InventoryListModel) => (model = ready) } });

  return model;
}

beforeEach(() => {
  vi.mocked(inventoryItemsApi.list)
    .mockReset()
    .mockResolvedValue(page([item()]));
  vi.mocked(inventoryItemsApi.remove).mockReset().mockResolvedValue(undefined);
});

describe('useInventoryListModel', () => {
  // feliz
  it('lists the products that came from the API', async () => {
    const model = mountModel();

    await waitFor(() => expect(model.data.items).toHaveLength(1));
    expect(model.data.visibleItems).toHaveLength(1);
    expect(model.state.isEmpty).toBe(false);
  });

  it('filters on screen by the search, the category and the cards, without asking the API again', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(
      page([item(), item({ id: 2, name: 'Café', category: 'pantry', photoUrl: null })]),
    );
    const model = mountModel();
    await waitFor(() => expect(model.data.items).toHaveLength(2));

    model.actions.onFeaturedChange('pantry');
    flushSync();
    expect(model.data.items.map((row) => row.id)).toEqual([2]);

    model.actions.onFeaturedChange('');
    model.actions.onCardToggle('without-photo');
    model.actions.onSearchChange('cafe');
    flushSync();
    expect(model.data.items.map((row) => row.id)).toEqual([2]);
    expect(inventoryItemsApi.list).toHaveBeenCalledTimes(1);
  });

  it('also searches the server when the list came cut', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([item()], 900));
    const model = mountModel();
    await waitFor(() => expect(model.state.isTruncated).toBe(true));

    model.actions.onSearchChange('cadeira giratoria');
    flushSync();

    await waitFor(() =>
      expect(inventoryItemsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'giratoria' }),
      ),
    );
  });

  it('offers the people and the departments of the list in the filters', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(
      page([item({ userId: 'u-ana', userName: 'Ana', department: 'TI' }), item({ id: 2 })]),
    );
    const model = mountModel();

    await waitFor(() =>
      expect(model.data.people).toEqual([{ id: 'u-ana', name: 'Ana', photo: null }]),
    );
    expect(model.data.departments).toEqual(['TI']);
  });

  /* Excluir é irreversível: primeiro a pergunta, só depois a chamada. */
  it('only deletes after the confirmation', async () => {
    const model = mountModel();
    await waitFor(() => expect(model.data.items).toHaveLength(1));

    model.actions.onAskDelete(item());
    expect(model.data.deleting?.id).toBe(1);
    expect(inventoryItemsApi.remove).not.toHaveBeenCalled();

    model.actions.onConfirmDelete();
    await waitFor(() => expect(inventoryItemsApi.remove).toHaveBeenCalledWith(1));
  });

  it('forgets the product when the deletion is cancelled', async () => {
    const model = mountModel();
    await waitFor(() => expect(model.data.items).toHaveLength(1));

    model.actions.onAskDelete(item());
    model.actions.onCancelDelete();

    expect(model.data.deleting).toBeNull();
    expect(inventoryItemsApi.remove).not.toHaveBeenCalled();
  });

  // triste
  /* Vazio só é vazio DEPOIS que a consulta terminou. */
  it('does not call the inventory empty while it is still loading', () => {
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });

  it('separates empty from hidden by a filter', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([]));
    const model = mountModel();

    await waitFor(() => expect(model.state.isEmpty).toBe(true));
    expect(model.state.isFilteredOut).toBe(false);

    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([item()]));
    const filtered = mountModel();
    await waitFor(() => expect(filtered.data.items).toHaveLength(1));
    filtered.actions.onFeaturedChange('pantry');
    flushSync();

    expect(filtered.state.isFilteredOut).toBe(true);
    expect(filtered.state.isEmpty).toBe(false);
  });

  it('shows the reason when the list fails', async () => {
    vi.mocked(inventoryItemsApi.list).mockRejectedValue(
      new ApiError(500, 'Não consegui falar com o servidor.'),
    );
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('Não consegui falar com o servidor.'));
  });

  /* A falha da exclusão fica NA TELA, com o motivo, e o produto continua esperando. */
  it('keeps the question open when the deletion fails, with the reason', async () => {
    vi.mocked(inventoryItemsApi.remove).mockRejectedValue(
      new ApiError(404, 'Produto não encontrado.'),
    );
    const model = mountModel();
    await waitFor(() => expect(model.data.items).toHaveLength(1));

    model.actions.onAskDelete(item());
    model.actions.onConfirmDelete();

    await waitFor(() => expect(model.state.deleteError).toBe('Produto não encontrado.'));
    expect(model.data.deleting?.id).toBe(1);
  });

  it('does nothing when the confirmation comes without a product (edge case)', () => {
    const model = mountModel();

    model.actions.onConfirmDelete();

    expect(inventoryItemsApi.remove).not.toHaveBeenCalled();
  });
});

describe('with a board cut', () => {
  beforeEach(() => {
    address.search = '';
  });

  // feliz
  it('sends the board cut to the server and shows what it narrowed', async () => {
    openFromBoard();
    const model = mountModel();

    await waitFor(() =>
      expect(inventoryItemsApi.list).toHaveBeenCalledWith(
        expect.objectContaining({ drill: expect.objectContaining({ key: 'chair' }) }),
      ),
    );
    expect(model.data.drillBanner?.summary[0]).toBe(DRILL.title);
  });

  // triste
  it('calls an empty cut a filtered-out list, not an empty one', async () => {
    openFromBoard();
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([]));
    const model = mountModel();

    await waitFor(() => expect(model.state.isFilteredOut).toBe(true));
    expect(model.state.isEmpty).toBe(false);
  });

  // triste
  it('opens without a cut or a banner when the address has none', async () => {
    const model = mountModel();

    await waitFor(() => expect(inventoryItemsApi.list).toHaveBeenCalled());
    expect(vi.mocked(inventoryItemsApi.list).mock.calls[0]?.[0]).toMatchObject({
      drill: undefined,
    });
    expect(model.data.drillBanner).toBeNull();
  });
});
