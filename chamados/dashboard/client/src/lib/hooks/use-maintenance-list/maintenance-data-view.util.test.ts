import { type Maintenance } from '@template/shared/schemas/maintenance.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import {
  maintenanceDataViewConfig,
  maintenanceMachineOf,
  maintenancePerformersOf,
  maintenancePlaceOf,
} from './maintenance-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function maintenance(over: Partial<Maintenance> = {}): Maintenance {
  return {
    id: 1,
    computerId: 9,
    computerName: 'RECEPCAO-09',
    computerDisplayName: 'Recepção',
    computerDepartment: null,
    otherMachine: null,
    type: 'preventive',
    description: 'Limpeza interna',
    performedBy: 'Ana Prado',
    performedByIds: [],
    performedAt: '2026-11-20T12:00:00.000Z',
    createdAt: '2026-11-20T12:00:00.000Z',
    createdBy: 'Ana',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

const ROWS = [
  maintenance(),
  maintenance({
    id: 2,
    type: 'corrective',
    performedAt: '2026-05-01T12:00:00.000Z',
    performedBy: 'Ana Prado, Bruno Lima',
    description: null,
  }),
  maintenance({
    id: 3,
    type: 'part_replacement',
    computerId: null,
    otherMachine: 'Impressora antiga',
    performedBy: null,
  }),
];

const config = maintenanceDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ROWS, config, { ...clearedStateOf(config), ...change }).map((row) => row.id);
}

describe('maintenanceDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'preventive' })).toEqual([1]);
    expect(only({ cardKey: 'corrective' })).toEqual([2]);
    expect(only({ cardKey: 'part_replacement' })).toEqual([3]);
    expect(only({ cardKey: 'month' })).toEqual([1, 3]);
  });

  // feliz
  it('cuts by the indicators, the place and the panel', () => {
    expect(only({ indicatorKeys: ['outside'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['team'] })).toEqual([2]);
    expect(only({ indicatorKeys: ['without-description'] })).toEqual([2]);
    expect(only({ featured: 'Fora do inventário' })).toEqual([3]);
    expect(only({ panel: { type: 'corrective', performer: '', performedIn: '' } })).toEqual([2]);
    expect(only({ panel: { type: '', performer: 'Bruno Lima', performedIn: '' } })).toEqual([2]);
    expect(only({ panel: { type: '', performer: '', performedIn: 'older' } })).toEqual([2]);
  });

  // feliz
  it('names the machine, the place and each performer', () => {
    expect(maintenanceMachineOf(ROWS[2]!)).toBe('Impressora antiga');
    expect(maintenancePlaceOf(ROWS[0]!)).toBe('Sem departamento');
    expect(maintenancePerformersOf(ROWS[1]!).map((person) => person.name)).toEqual([
      'Ana Prado',
      'Bruno Lima',
    ]);
    expect(only({ search: 'impressora' })).toEqual([3]);
  });

  // triste
  it('has nobody when nobody was recorded, and finds nothing when the cuts do not meet', () => {
    expect(maintenancePerformersOf(ROWS[2]!)).toEqual([]);
    expect(only({ cardKey: 'preventive', featured: 'Fora do inventário' })).toEqual([]);
  });
});
