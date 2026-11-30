import { type SupportSystem } from '@template/shared/schemas/project-map.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { supportSystemDataViewConfig } from './support-system-data-view.util';
import Harness from './use-support-systems-harness.test.svelte';
import { type SupportSystemsModel } from './use-support-systems.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn() }));
vi.mock('$lib/api/software-projects.api', () => ({
  softwareProjectsApi: { supportList: vi.fn() },
}));

const { softwareProjectsApi } = await import('$lib/api/software-projects.api');
const { goto } = await import('$app/navigation');

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

/* Dados inventados. */
const system = (id: number, over: Partial<SupportSystem> = {}): SupportSystem => ({
  id,
  name: `Sistema ${id}`,
  description: null,
  status: 'active',
  openTickets: 0,
  openIssues: 0,
  lastActivityAt: null,
  ...over,
});

const SYSTEMS = [
  system(1, {
    name: 'Paralegal',
    description: 'Alvarás e contratos',
    openTickets: 2,
    lastActivityAt: '2026-11-28T12:00:00.000Z',
  }),
  system(2, { status: 'maintenance', openIssues: 3 }),
  system(3, { status: 'deprecated' }),
];

describe('supportSystemDataViewConfig', () => {
  const config = supportSystemDataViewConfig(NOW);
  const only = (change: Partial<ReturnType<typeof clearedStateOf>>) =>
    applyDataView(SYSTEMS, config, { ...clearedStateOf(config), ...change }).map((row) => row.id);

  // feliz
  it('cuts by each card, indicator and the last move', () => {
    expect(only({ cardKey: 'active' })).toEqual([1]);
    expect(only({ cardKey: 'maintenance' })).toEqual([2]);
    expect(only({ cardKey: 'with-tickets' })).toEqual([1]);
    expect(only({ cardKey: 'with-issues' })).toEqual([2]);
    expect(only({ indicatorKeys: ['deprecated'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['moved'] })).toEqual([1]);
    expect(only({ indicatorKeys: ['still'] })).toEqual([2, 3]);
    expect(only({ featured: '7d' })).toEqual([1]);
  });

  // feliz
  it('finds a system by its name or by what it is for, without accents', () => {
    expect(only({ search: 'ALVARA' })).toEqual([1]);
  });

  // triste
  it('finds nothing for a name that is not there', () => {
    expect(only({ search: 'zzz' })).toEqual([]);
  });
});

describe('useSupportSystemsModel', () => {
  function mount(): SupportSystemsModel {
    let model!: SupportSystemsModel;
    render(Harness, { props: { onReady: (ready: SupportSystemsModel) => (model = ready) } });

    return model;
  }

  beforeEach(() => {
    vi.mocked(softwareProjectsApi.supportList).mockReset().mockResolvedValue(SYSTEMS);
  });

  // feliz
  it('lists the systems, filters by a card and opens the map of one', async () => {
    const model = mount();
    await waitFor(() => expect(model.data.systems).toHaveLength(3));

    model.actions.onCardToggle('with-issues');
    flushSync();
    expect(model.data.systems.map((item) => item.id)).toEqual([2]);

    model.actions.onOpen(2);
    expect(goto).toHaveBeenCalledWith('/support/systems/2');
  });

  // triste
  it('tells an empty list from a search that found nothing, and shows the error', async () => {
    const model = mount();
    await waitFor(() => expect(model.data.systems).toHaveLength(3));
    model.actions.onSearchChange('zzz');
    flushSync();
    expect(model.state.isFilteredOut).toBe(true);

    vi.mocked(softwareProjectsApi.supportList).mockRejectedValue(new ApiError(500, 'Fora do ar.'));
    const failing = mount();
    await waitFor(() => expect(failing.state.error).toBe('Fora do ar.'));
  });
});
