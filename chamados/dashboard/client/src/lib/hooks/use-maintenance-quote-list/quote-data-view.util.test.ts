import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { quoteAuthorOf, quoteDataViewConfig } from './quote-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function quote(over: Partial<MaintenanceQuote> = {}): MaintenanceQuote {
  return {
    id: 1,
    supplier: 'Marcenaria Exemplo',
    description: 'Conserto da mesa',
    kind: 'service',
    amountCents: 45000,
    quotedOn: '2026-11-20',
    status: 'pending',
    note: null,
    attachmentUrl: 'https://exemplo.local/orcamento.pdf',
    attachmentName: 'orcamento.pdf',
    createdAt: '2026-11-20T12:00:00.000Z',
    createdBy: 'Ana',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

const QUOTES = [
  quote(),
  quote({
    id: 2,
    status: 'approved',
    kind: 'product',
    supplier: 'Loja Exemplo',
    note: 'Entrega em 5 dias',
    quotedOn: '2026-06-01',
  }),
  quote({ id: 3, status: 'rejected', attachmentUrl: null, updatedBy: 'Bruno' }),
];

const config = quoteDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(QUOTES, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.id,
  );
}

describe('quoteDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'pending' })).toEqual([1]);
    expect(only({ cardKey: 'approved' })).toEqual([2]);
    expect(only({ cardKey: 'rejected' })).toEqual([3]);
    expect(only({ cardKey: 'without-document' })).toEqual([3]);
  });

  // feliz
  it('cuts by the indicators, the kind and the panel', () => {
    expect(only({ indicatorKeys: ['recent'] })).toEqual([1, 3]);
    expect(only({ indicatorKeys: ['with-note'] })).toEqual([2]);
    expect(only({ featured: 'product' })).toEqual([2]);
    expect(only({ panel: { supplier: 'Loja Exemplo', author: '', quotedIn: '' } })).toEqual([2]);
    expect(only({ panel: { supplier: '', author: 'Bruno', quotedIn: '' } })).toEqual([3]);
    expect(only({ panel: { supplier: '', author: '', quotedIn: 'older' } })).toEqual([2]);
  });

  // feliz
  it('searches the supplier, the description and who touched it last', () => {
    expect(quoteAuthorOf(QUOTES[2]!)).toBe('Bruno');
    expect(only({ search: 'mesa bruno' })).toEqual([3]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'approved', featured: 'service' })).toEqual([]);
  });
});
