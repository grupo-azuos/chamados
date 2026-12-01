import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { disposalDataViewConfig } from './disposal-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function entryOf(over: Partial<DisposalEntry> = {}): DisposalEntry {
  return {
    key: 'computer:1',
    origin: 'computer',
    recordId: 1,
    name: 'Recepção — micro do balcão',
    code: 'RECEPCAO-09',
    category: 'desktop',
    quantity: 1,
    type: 'Placa-mãe queimada',
    reason: 'Fonte queimada.',
    department: 'Financeiro',
    responsibleId: 'person-exemplo',
    responsibleName: 'Ana Exemplo',
    computerKind: 'desktop',
    computerId: 1,
    computerLabel: 'Recepção — micro do balcão',
    partId: null,
    partName: null,
    ticketId: 12,
    ticketProtocol: 'CH-0012',
    canRevert: true,
    disposedAt: '2026-11-20T12:00:00.000Z',
    createdBy: 'suporte@empresa.com.br',
    ...over,
  };
}

const ROWS: DisposalEntry[] = [
  entryOf(),
  entryOf({
    key: 'part:2',
    origin: 'part',
    recordId: 2,
    name: 'Monitor 24P 75hz',
    code: 'Monitor',
    category: 'monitor',
    quantity: 2,
    type: 'Tela trincada',
    reason: null,
    department: null,
    responsibleId: null,
    responsibleName: null,
    computerKind: null,
    computerId: null,
    computerLabel: null,
    partId: 7,
    partName: 'Monitor 24P 75hz',
    ticketId: null,
    ticketProtocol: null,
    disposedAt: '2026-03-01T12:00:00.000Z',
  }),
  entryOf({
    key: 'manual:3',
    origin: 'manual',
    recordId: 3,
    name: 'Fonte ATX 500W',
    code: 'Outro',
    category: 'other',
    quantity: 1,
    type: 'scrap',
    reason: 'Curto após queda de energia',
    department: null,
    responsibleId: null,
    responsibleName: null,
    computerKind: null,
    computerId: null,
    computerLabel: null,
    partId: null,
    partName: null,
    ticketId: 18,
    ticketProtocol: 'CH-0018',
    disposedAt: '2026-11-25T12:00:00.000Z',
  }),
];

const config = disposalDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ROWS, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.key,
  );
}

describe('disposalDataViewConfig', () => {
  // feliz
  it('cuts by each summary card and indicator', () => {
    expect(only({ cardKey: 'origin-computer' })).toEqual(['computer:1']);
    expect(only({ cardKey: 'origin-part' })).toEqual(['part:2']);
    expect(only({ cardKey: 'month' })).toEqual(['computer:1', 'manual:3']);
    expect(only({ cardKey: 'with-ticket' })).toEqual(['computer:1', 'manual:3']);
    expect(only({ indicatorKeys: ['origin-manual'] })).toEqual(['manual:3']);
    expect(only({ indicatorKeys: ['with-notes'] })).toEqual(['computer:1', 'manual:3']);
    expect(only({ indicatorKeys: ['without-ticket'] })).toEqual(['part:2']);
  });

  // feliz
  it('cuts by featured origin, dynamic motivo, panel filters and search terms including ticket protocol', () => {
    expect(only({ featured: 'part' })).toEqual(['part:2']);
    expect(
      only({ panel: { reasonType: 'Tela trincada', department: '', responsible: '', disposedIn: '' } }),
    ).toEqual(['part:2']);
    expect(
      only({ panel: { reasonType: '', department: 'Financeiro', responsible: '', disposedIn: '' } }),
    ).toEqual(['computer:1']);
    expect(
      only({
        panel: { reasonType: '', department: '', responsible: 'person-exemplo', disposedIn: '' },
      }),
    ).toEqual(['computer:1']);
    expect(
      only({ panel: { reasonType: '', department: '', responsible: '', disposedIn: 'older' } }),
    ).toEqual(['part:2']);
    expect(only({ search: 'CH-0018' })).toEqual(['manual:3']);
    expect(only({ search: 'monitor' })).toEqual(['part:2']);
  });

  // triste
  it('finds nothing when cuts do not intersect', () => {
    expect(only({ cardKey: 'origin-computer', featured: 'manual' })).toEqual([]);
    expect(only({ search: 'inexistente' })).toEqual([]);
  });
});
