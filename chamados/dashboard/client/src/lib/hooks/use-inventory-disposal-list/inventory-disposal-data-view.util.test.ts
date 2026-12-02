import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import {
  disposedUnitsOf,
  inventoryDisposalDataViewConfig,
} from './inventory-disposal-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function disposal(over: Partial<InventoryMovement> = {}): InventoryMovement {
  return {
    id: 1,
    itemId: 1,
    itemName: 'Cadeira',
    itemUnit: 'unit',
    type: 'disposal',
    quantity: 2,
    balanceAfter: 3,
    reason: 'broken',
    note: null,
    createdAt: '2026-11-20T12:00:00.000Z',
    createdBy: 'Ana',
    ...over,
  };
}

const ROWS = [
  disposal(),
  disposal({
    id: 2,
    itemName: 'Leite',
    reason: 'expired',
    balanceAfter: 0,
    createdAt: '2026-05-01T12:00:00.000Z',
    createdBy: 'Bruno',
  }),
  disposal({ id: 3, reason: 'lost', note: 'Não achamos', quantity: 1 }),
];

const config = inventoryDisposalDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ROWS, config, { ...clearedStateOf(config), ...change }).map((row) => row.id);
}

describe('inventoryDisposalDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'month' })).toEqual([1, 3]);
    expect(only({ cardKey: 'emptied' })).toEqual([2]);
    expect(only({ cardKey: 'broken' })).toEqual([1]);
    expect(only({ cardKey: 'expired' })).toEqual([2]);
  });

  // feliz
  it('cuts by the indicators, the reason and the panel', () => {
    expect(only({ indicatorKeys: ['lost'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['with-note'] })).toEqual([3]);
    expect(only({ featured: 'expired' })).toEqual([2]);
    expect(only({ panel: { item: 'Leite', author: '', createdIn: '' } })).toEqual([2]);
    expect(only({ panel: { item: '', author: 'Bruno', createdIn: 'older' } })).toEqual([2]);
    expect(disposedUnitsOf(ROWS)).toBe(5);
  });

  // triste
  it('finds nothing when the cuts do not meet, and counts no unit in an empty list', () => {
    expect(only({ cardKey: 'emptied', featured: 'broken' })).toEqual([]);
    expect(only({ search: 'mesa' })).toEqual([]);
    expect(disposedUnitsOf([])).toBe(0);
  });
});
