import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { computerOf } from '$lib/utils/computer.fixture.test-support';
import {
  computerCardFromUrl,
  computerDataViewConfig,
  computerFiltersFromUrl,
  computerReportScopeOf,
  matchesDepartment,
  matchesPreventive,
} from './computer-data-view.util';

const GB = 1024 ** 3;
const ROOMY = { ...computerOf().hardware, totalMemoryBytes: 16 * GB };

const ROWS = [
  computerOf({
    id: 1,
    hardware: ROOMY,
    isOnline: true,
    healthStatus: 'good',
    lastSeenAt: '2026-11-29T12:00:00.000Z',
    departmentId: 8,
    departmentName: 'TI',
  }),
  computerOf({
    id: 2,
    hardware: ROOMY,
    healthStatus: 'critical',
    activeAlerts: 1,
    activeAlertMetrics: ['cpu'],
    preventiveStatus: 'due',
    responsibleId: null,
    responsibleName: null,
    kind: 'notebook',
  }),
  computerOf({
    id: 3,
    healthStatus: 'attention',
    hardware: { ...computerOf().hardware, totalMemoryBytes: 4 * GB },
  }),
];

const config = computerDataViewConfig;
const NO_PANEL = Object.fromEntries(config.panelFilters.map((filter) => [filter.key, '']));

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(ROWS, config, { ...clearedStateOf(config), ...change }).map((row) => row.id);
}

describe('computerDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'online' })).toEqual([1]);
    expect(only({ cardKey: 'critical' })).toEqual([2]);
    expect(only({ cardKey: 'attention' })).toEqual([3]);
    expect(only({ cardKey: 'alerts' })).toEqual([2]);
  });

  // feliz
  it('cuts by the indicators', () => {
    expect(only({ indicatorKeys: ['offline'] })).toEqual([2, 3]);
    expect(only({ indicatorKeys: ['cpu'] })).toEqual([2]);
    expect(only({ indicatorKeys: ['never-seen'] })).toEqual([2, 3]);
    expect(only({ indicatorKeys: ['preventive'] })).toEqual([2]);
    expect(only({ indicatorKeys: ['upgrade'] })).toContain(3);
  });

  // feliz
  it('cuts by the department and the panel', () => {
    expect(only({ featured: '8' })).toEqual([1]);
    expect(only({ featured: 'none' })).toEqual([2, 3]);
    expect(only({ panel: { ...NO_PANEL, responsible: 'none' } })).toEqual([2]);
    expect(only({ panel: { ...NO_PANEL, connection: 'online' } })).toEqual([1]);
    expect(only({ panel: { ...NO_PANEL, kind: 'notebook', alert: 'cpu' } })).toEqual([2]);
    expect(only({ panel: { ...NO_PANEL, resource: 'memory-low' } })).toEqual([3]);
    expect(only({ panel: { ...NO_PANEL, preventive: 'due' } })).toEqual([2]);
  });

  // triste
  it('finds nothing when the cuts do not meet, and knows "Não informado"', () => {
    expect(only({ cardKey: 'online', featured: 'none' })).toEqual([]);
    expect(
      matchesDepartment(computerOf({ departmentId: 3, departmentName: 'Não informado' }), 'none'),
    ).toBe(true);
    expect(matchesPreventive(computerOf({ preventiveStatus: 'ok' }), 'needed')).toBe(false);
  });
});

describe('the address and the report of the inventory', () => {
  // feliz
  it('turns the Panel link into the card and the rest into the filters', () => {
    expect(computerCardFromUrl(new URLSearchParams('healthStatus=critical'))).toBe('critical');
    expect(computerCardFromUrl(new URLSearchParams('onlyOnline=true'))).toBe('online');
    expect(
      computerFiltersFromUrl(
        new URLSearchParams('departmentId=8&onlyOffline=true&includeArchived=true'),
      ),
    ).toEqual({
      department: '8',
      connection: 'offline',
      archived: 'yes',
    });
  });

  // feliz
  it('sends the cut on screen to the report', () => {
    const view = {
      ...clearedStateOf(config),
      cardKey: 'alerts',
      featured: 'none',
      panel: { ...NO_PANEL, kind: 'notebook' },
    };

    expect(computerReportScopeOf(view)).toMatchObject({
      alert: 'any',
      departmentId: 'none',
      kind: 'notebook',
    });
  });

  // triste
  it('opens clean without anything in the address', () => {
    expect(computerCardFromUrl(new URLSearchParams(''))).toBeNull();
    expect(computerFiltersFromUrl(new URLSearchParams('location=x'))).toBeNull();
    expect(computerReportScopeOf(clearedStateOf(config)).healthStatus).toBeUndefined();
  });
});
