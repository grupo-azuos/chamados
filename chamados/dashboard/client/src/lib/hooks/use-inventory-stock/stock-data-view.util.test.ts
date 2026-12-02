import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { groupStock, type StockGroup } from '$lib/utils/inventory-stock-group.util';
import { stockDataViewConfig, stockSearchFields } from './stock-data-view.util';

function item(over: Partial<InventoryItem> = {}): InventoryItem {
  return {
    id: 1,
    name: 'Café 500 g',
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
    createdBy: 'Ana',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

const GROUPS = groupStock([
  item(),
  item({ id: 2, name: 'Açúcar', balance: 0, location: null }),
  item({
    id: 3,
    name: 'Cadeira',
    category: 'furniture',
    unit: 'unit',
    balance: 1,
    userName: 'Bruno Lima',
  }),
  item({ id: 4, name: 'cadeira', category: 'furniture', unit: 'unit', balance: 0 }),
  item({
    id: 5,
    name: 'Papel A4',
    ticketLinks: [{ ticketId: 1, protocol: 'CH-1', direction: 'out', quantity: 1 }],
  }),
]);

const ids = (groups: StockGroup[]) => groups.map((group) => group.name);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return ids(
    applyDataView(GROUPS, stockDataViewConfig, {
      ...clearedStateOf(stockDataViewConfig),
      ...change,
    }),
  );
}

describe('stockDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'out-of-stock' })).toEqual(['Açúcar']);
    expect(only({ cardKey: 'in-stock' })).toEqual(['Café 500 g', 'Cadeira', 'Papel A4']);
    expect(only({ cardKey: 'linked' })).toEqual(['Papel A4']);
    expect(only({ cardKey: 'in-use' })).toEqual(['Cadeira']);
  });

  // feliz
  it('cuts by the indicators, the category and the unit', () => {
    expect(only({ indicatorKeys: ['last-one'] })).toEqual(['Cadeira']);
    expect(only({ indicatorKeys: ['without-place'] })).toEqual(['Açúcar']);
    expect(only({ featured: 'furniture' })).toEqual(['Cadeira']);
    expect(only({ panel: { unit: 'unit' } })).toEqual(['Cadeira']);
  });

  // feliz
  it('searches the person and the place of each registration of the product', () => {
    expect(stockSearchFields(GROUPS[2]!)).toContain('Bruno Lima');
    expect(only({ search: 'bruno' })).toEqual(['Cadeira']);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'out-of-stock', featured: 'furniture' })).toEqual([]);
  });
});
