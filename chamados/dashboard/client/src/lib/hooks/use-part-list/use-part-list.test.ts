import { type Part } from '@template/shared/schemas/part.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { page } from '$app/state';
import { ApiError } from '$lib/api/http-client';
import Harness from './use-part-list-harness.test.svelte';
import { partCardFromUrl, partFiltersFromUrl, type PartListModel } from './use-part-list.svelte';

vi.mock('$lib/api/parts.api', () => ({
  partsApi: { list: vi.fn(), movements: vi.fn(), create: vi.fn() },
}));

const { partsApi } = await import('$lib/api/parts.api');

function part(over: Partial<Part> = {}): Part {
  return {
    id: 1,
    name: 'SSD 240 GB Kingston',
    category: 'ssd',
    condition: 'new',
    balance: 3,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function listOf(items: Part[], total = items.length) {
  return { items, total, page: 1, pageSize: 200 };
}

function mountModel(): PartListModel {
  let model!: PartListModel;
  render(Harness, { props: { onReady: (ready: PartListModel) => (model = ready) } });

  return model;
}

async function mountLoadedModel(): Promise<PartListModel> {
  const model = mountModel();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

const PARTS = [
  part(),
  part({ id: 2, name: 'Memória DDR4', category: 'memory', balance: 0, condition: 'used' }),
];

beforeEach(() => {
  vi.mocked(partsApi.list).mockReset().mockResolvedValue(listOf(PARTS));
  window.localStorage.clear();
  page.url = new URL('http://localhost:5173/infra/parts');
});

describe('usePartListModel', () => {
  // feliz
  it('brings the whole storeroom once and counts each card from it', async () => {
    const model = await mountLoadedModel();

    expect(partsApi.list).toHaveBeenCalledTimes(1);
    expect(partsApi.list).toHaveBeenCalledWith({ search: undefined, page: 1, pageSize: 200 });
    expect(model.data.parts).toHaveLength(2);
    expect(model.data.view.cardCounts['in-stock']).toBe(1);
    expect(model.data.view.cardCounts['out-of-stock']).toBe(1);
    expect(model.data.shelfUnits).toBe(3);
  });

  // feliz
  it('filters on screen by the card, the category and the search, without asking the API again', async () => {
    const model = await mountLoadedModel();

    model.actions.onCardToggle('out-of-stock');
    flushSync();
    expect(model.data.parts.map((item) => item.id)).toEqual([2]);

    model.actions.onCardToggle('out-of-stock');
    model.actions.onFeaturedChange('ssd');
    flushSync();
    expect(model.data.parts.map((item) => item.id)).toEqual([1]);

    model.actions.onSearchChange('kingston');
    flushSync();
    expect(model.data.parts).toHaveLength(1);
    expect(partsApi.list).toHaveBeenCalledTimes(1);
  });

  // feliz
  it('opens with the card the Panel asked for in the address', async () => {
    page.url = new URL('http://localhost:5173/infra/parts?outOfStockOnly=true');
    const model = await mountLoadedModel();

    expect(model.data.view.cardKey).toBe('out-of-stock');
    expect(model.data.parts.map((item) => item.id)).toEqual([2]);
  });

  // feliz
  it('also searches the server when the storeroom came cut', async () => {
    vi.mocked(partsApi.list).mockResolvedValue(listOf(PARTS, 500));
    const model = await mountLoadedModel();
    expect(model.state.isTruncated).toBe(true);

    model.actions.onSearchChange('ssd kingston');
    flushSync();

    await waitFor(() =>
      expect(partsApi.list).toHaveBeenLastCalledWith({
        search: 'kingston',
        page: 1,
        pageSize: 200,
      }),
    );
  });

  // triste
  it('hands the screen the reason the storeroom did not load, and asks again on retry', async () => {
    vi.mocked(partsApi.list).mockRejectedValue(new ApiError(503, 'Banco fora do ar.'));
    const model = mountModel();

    await waitFor(() => expect(model.state.error).toBe('Banco fora do ar.'));
    model.actions.onRetry();
    await waitFor(() => expect(partsApi.list).toHaveBeenCalledTimes(2));
  });

  // triste
  it('separates an empty storeroom from a filter that hid everything', async () => {
    vi.mocked(partsApi.list).mockResolvedValue(listOf([]));
    const empty = await mountLoadedModel();
    expect(empty.state.isEmpty).toBe(true);

    vi.mocked(partsApi.list).mockResolvedValue(listOf(PARTS));
    const filtered = await mountLoadedModel();
    filtered.actions.onSearchChange('impressora');
    flushSync();
    expect(filtered.state.isEmpty).toBe(false);
    expect(filtered.state.isFilteredOut).toBe(true);
  });

  // triste
  it('does not call the storeroom empty while it is still loading', () => {
    vi.mocked(partsApi.list).mockReturnValue(new Promise(() => {}));
    const model = mountModel();

    expect(model.state.isLoading).toBe(true);
    expect(model.state.isEmpty).toBe(false);
  });
});

describe('the address of the storeroom', () => {
  // feliz
  it('turns the stock flags into the card and the category into the filter', () => {
    expect(partCardFromUrl(new URLSearchParams('inStockOnly=true'))).toBe('in-stock');
    expect(partFiltersFromUrl(new URLSearchParams('category=ssd&condition=used'))).toEqual({
      category: 'ssd',
      condition: 'used',
    });
  });

  // triste
  it('opens clean without anything in the address', () => {
    expect(partCardFromUrl(new URLSearchParams(''))).toBeNull();
    expect(partFiltersFromUrl(new URLSearchParams('page=2'))).toBeNull();
  });
});
