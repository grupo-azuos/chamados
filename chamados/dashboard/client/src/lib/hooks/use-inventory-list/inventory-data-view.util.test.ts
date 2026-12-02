import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { inventoryDataViewConfig, inventorySearchFields } from './inventory-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function item(over: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 1,
    name: 'Cadeira giratória',
    category: 'furniture',
    unit: 'unit',
    location: 'Sala 2',
    department: 'Financeiro',
    userId: 'u-ana',
    userName: 'Ana Prado',
    code: 'PAT-1',
    note: null,
    photoUrl: 'https://exemplo.local/cadeira.jpg',
    balance: 1,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'Bruno',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

const ITEMS = [
  item(),
  item({
    id: 2,
    name: 'Café',
    category: 'pantry',
    unit: 'package',
    userId: null,
    userName: null,
    photoUrl: null,
    balance: 0,
    department: null,
  }),
  item({
    id: 3,
    name: 'Mesa',
    location: null,
    code: null,
    createdAt: '2026-11-29T12:00:00.000Z',
    userId: null,
    userName: 'Caio',
  }),
];

const config = inventoryDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ITEMS, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.id,
  );
}

describe('inventoryDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'with-person' })).toEqual([1, 3]);
    expect(only({ cardKey: 'without-person' })).toEqual([2]);
    expect(only({ cardKey: 'without-photo' })).toEqual([2]);
    expect(only({ cardKey: 'out-of-stock' })).toEqual([2]);
  });

  // feliz
  it('cuts by the indicators, the category and the panel', () => {
    expect(only({ indicatorKeys: ['without-place'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['without-code', 'recent'] })).toEqual([3]);
    expect(only({ featured: 'pantry' })).toEqual([2]);
    expect(only({ panel: { person: 'u-ana', department: '', unit: '' } })).toEqual([1]);
    /* Quem só tem o nome guardado é achado pelo nome. */
    expect(only({ panel: { person: 'Caio', department: '', unit: '' } })).toEqual([3]);
    expect(only({ panel: { person: '', department: 'Financeiro', unit: 'unit' } })).toEqual([1, 3]);
  });

  // feliz
  it('searches the code, the place and the person', () => {
    expect(inventorySearchFields(item())).toContain('PAT-1');
    expect(only({ search: 'ana sala' })).toEqual([1]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'without-person', featured: 'furniture' })).toEqual([]);
  });
});
