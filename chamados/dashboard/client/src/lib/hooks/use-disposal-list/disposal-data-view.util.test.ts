import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { computerOf } from '$lib/utils/computer.fixture.test-support';
import { disposalDataViewConfig, machineLabelOf } from './disposal-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

const ROWS = [
  computerOf({
    id: 1,
    disposedAt: '2026-11-20T12:00:00.000Z',
    disposalType: 'defect',
    disposalReason: 'Fonte queimada.',
  }),
  computerOf({
    id: 2,
    kind: 'notebook',
    disposedAt: '2026-03-01T12:00:00.000Z',
    disposalType: 'scrap',
    disposalReason: null,
    departmentId: 4,
    departmentName: 'Financeiro',
    responsibleId: null,
    responsibleName: null,
  }),
];

const config = disposalDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ROWS, config, { ...clearedStateOf(config), ...change }).map((row) => row.id);
}

describe('disposalDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'defect' })).toEqual([1]);
    expect(only({ cardKey: 'scrap' })).toEqual([2]);
    expect(only({ cardKey: 'month' })).toEqual([1]);
    expect(only({ cardKey: 'without-reason' })).toEqual([2]);
  });

  // feliz
  it('cuts by the indicators, the department and the panel', () => {
    expect(only({ indicatorKeys: ['without-department'] })).toEqual([1]);
    expect(only({ indicatorKeys: ['with-responsible'] })).toEqual([1]);
    expect(only({ featured: 'Financeiro' })).toEqual([2]);
    expect(only({ panel: { kind: 'notebook', responsible: '', disposedIn: '' } })).toEqual([2]);
    expect(only({ panel: { kind: '', responsible: 'person-exemplo', disposedIn: '' } })).toEqual([
      1,
    ]);
    expect(only({ panel: { kind: '', responsible: '', disposedIn: 'older' } })).toEqual([2]);
  });

  // feliz
  it('searches the nickname, the person and the reason', () => {
    expect(machineLabelOf(ROWS[0]!)).toBe('Recepção — micro do balcão');
    expect(only({ search: 'fonte balcao' })).toEqual([1]);
  });

  // triste
  it('falls back to the technical name and finds nothing when the cuts do not meet', () => {
    expect(
      machineLabelOf(
        computerOf({
          displayName: '  ',
          hardware: { ...computerOf().hardware, hostname: null } as never,
        }),
      ),
    ).toBe('RECEPCAO-09');
    expect(only({ cardKey: 'defect', featured: 'Financeiro' })).toEqual([]);
  });
});
