import { type Part } from '@template/shared/schemas/part.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import {
  isLinkedToTicket,
  partDataViewConfig,
  partSearchFields,
  shelfUnitsOf,
} from './part-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function part(over: Partial<Part> = {}): Part {
  return {
    id: 1,
    name: 'SSD 240 GB',
    category: 'ssd',
    condition: 'new',
    balance: 3,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'Ana Prado',
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

const PARTS = [
  part({ id: 1 }),
  part({ id: 2, balance: 0, condition: 'used', category: 'memory' }),
  part({
    id: 3,
    balance: 1,
    createdAt: '2026-11-28T12:00:00.000Z',
    updatedAt: '2026-11-29T12:00:00.000Z',
  }),
  part({
    id: 4,
    ticketLinks: [{ ticketId: 9, protocol: 'CH-9', direction: 'out', quantity: 1 }] as never,
  }),
];

const config = partDataViewConfig(NOW);
const ids = (parts: Part[]) => parts.map((item) => item.id);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return ids(applyDataView(PARTS, config, { ...clearedStateOf(config), ...change }));
}

describe('partDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'in-stock' })).toEqual([1, 3, 4]);
    expect(only({ cardKey: 'out-of-stock' })).toEqual([2]);
    expect(only({ cardKey: 'linked' })).toEqual([4]);
    expect(only({ cardKey: 'recent' })).toEqual([3]);
  });

  // feliz
  it('cuts by each indicator, by the category and by the panel', () => {
    expect(only({ indicatorKeys: ['last-one'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['edited-recently'] })).toEqual([3]);
    expect(only({ featured: 'memory' })).toEqual([2]);
    expect(only({ panel: { condition: 'used', createdIn: '' } })).toEqual([2]);
    expect(only({ panel: { condition: '', createdIn: '7d' } })).toEqual([3]);
  });

  // feliz
  it('searches the name, the category label and who registered it', () => {
    expect(partSearchFields(part())).toContain('Ana Prado');
    expect(only({ search: 'memoria usada' })).toEqual([2]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'out-of-stock', indicatorKeys: ['last-one'] })).toEqual([]);
    expect(isLinkedToTicket(part({ ticketLinks: [] }))).toBe(false);
  });
});

describe('shelfUnitsOf', () => {
  // feliz
  it('adds up what is on the shelf', () => {
    expect(shelfUnitsOf(PARTS)).toBe(7);
  });

  // triste
  it('is zero for an empty storeroom', () => {
    expect(shelfUnitsOf([])).toBe(0);
  });
});
