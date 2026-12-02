import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-inventory-stock-harness.test.svelte';
import { type InventoryStockModel } from './use-inventory-stock.svelte';

vi.mock('$lib/api/inventory-items.api', () => ({ inventoryItemsApi: { list: vi.fn() } }));

const { inventoryItemsApi } = await import('$lib/api/inventory-items.api');

function item(over: Partial<InventoryItem> = {}): InventoryItem {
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
    ...over,
  };
}

function page(items: InventoryItem[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

function mountModel(): InventoryStockModel {
  let model!: InventoryStockModel;
  render(Harness, { props: { onReady: (ready: InventoryStockModel) => (model = ready) } });

  return model;
}

const sugar = item({ id: 2, name: 'Açúcar refinado', balance: 0 });

beforeEach(() => {
  vi.mocked(inventoryItemsApi.list)
    .mockReset()
    .mockResolvedValue(page([item(), sugar]));
});

async function mountLoaded(): Promise<InventoryStockModel> {
  const model = mountModel();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

describe('useInventoryStockModel', () => {
  // feliz
  it('lists the products with how much there is of each, counting what ran out', async () => {
    const model = await mountLoaded();

    expect(model.data.groups.map((group) => group.name)).toEqual([
      'Café torrado e moído 500 g',
      'Açúcar refinado',
    ]);
    expect(model.data.view.cardCounts['out-of-stock']).toBe(1);
    expect(model.data.view.cardCounts['in-stock']).toBe(1);
  });

  // feliz
  it('joins the products by name without caring about case, adding the balances', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(
      page([item({ name: 'Cadeira', balance: 2 }), item({ id: 3, name: 'CADEIRA ', balance: 3 })]),
    );
    const model = await mountLoaded();

    expect(model.data.groups).toHaveLength(1);
    expect(model.data.groups[0]!.balance).toBe(5);
    expect(model.data.view.cardCounts['in-use']).toBe(1);
  });

  // feliz
  it('keeps only what ran out from the card, and searches on screen without asking the API', async () => {
    const model = await mountLoaded();

    model.actions.onCardToggle('out-of-stock');
    flushSync();
    expect(model.data.groups.map((group) => group.name)).toEqual(['Açúcar refinado']);

    model.actions.onCardToggle('out-of-stock');
    model.actions.onSearchChange('cafe copa');
    flushSync();
    expect(model.data.groups).toHaveLength(1);
    expect(inventoryItemsApi.list).toHaveBeenCalledTimes(1);
  });

  // feliz
  it('also searches the server when the list came cut', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([item(), sugar], 600));
    const model = await mountLoaded();
    expect(model.state.isTruncated).toBe(true);

    model.actions.onSearchChange('café torrado');
    flushSync();

    await waitFor(() =>
      expect(inventoryItemsApi.list).toHaveBeenLastCalledWith({
        search: 'torrado',
        page: 1,
        pageSize: 200,
      }),
    );
  });

  // triste
  it('does not call the deposit empty while it is still loading', () => {
    vi.mocked(inventoryItemsApi.list).mockReturnValue(new Promise(() => {}));
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });

  // triste
  it('separates empty from hidden by a filter', async () => {
    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([]));
    expect((await mountLoaded()).state.isEmpty).toBe(true);

    vi.mocked(inventoryItemsApi.list).mockResolvedValue(page([item()]));
    const filtered = await mountLoaded();
    filtered.actions.onFeaturedChange('cleaning');
    flushSync();
    expect(filtered.state.isFilteredOut).toBe(true);
    expect(filtered.state.isEmpty).toBe(false);
  });

  // triste
  it('shows the reason when the list fails, and asks again on retry', async () => {
    vi.mocked(inventoryItemsApi.list).mockRejectedValue(new ApiError(500, 'Falhou.'));
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('Falhou.'));
    model.actions.onRetry();
    await waitFor(() => expect(inventoryItemsApi.list).toHaveBeenCalledTimes(2));
  });
});
