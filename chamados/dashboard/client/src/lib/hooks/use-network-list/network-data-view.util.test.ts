import { type NetworkEvent } from '@template/shared/schemas/network-event.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { networkDataViewConfig, networkSearchFields } from './network-data-view.util';

function event(over: Partial<NetworkEvent> = {}): NetworkEvent {
  return {
    id: 1,
    occurredAt: '2026-11-20T12:00:00.000Z',
    type: 'wan_down',
    severity: 'critical',
    title: 'WAN1 caiu',
    message: null,
    linkName: 'WAN1',
    provider: 'Provedor Exemplo',
    latencyMs: null,
    packetLossPercent: null,
    source: 'UniFi',
    resolvedAt: null,
    resolvedBy: null,
    createdAt: '2026-11-20T12:00:00.000Z',
    ...over,
  };
}

const EVENTS = [
  event(),
  event({
    id: 2,
    type: 'high_latency',
    severity: 'attention',
    linkName: 'WAN2',
    resolvedAt: '2026-11-21T12:00:00.000Z',
  }),
  event({
    id: 3,
    type: 'failover',
    severity: 'info',
    source: 'Manual',
    resolvedAt: '2026-11-21T12:00:00.000Z',
  }),
];

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(EVENTS, networkDataViewConfig, {
    ...clearedStateOf(networkDataViewConfig),
    ...change,
  }).map((row) => row.id);
}

describe('networkDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'open' })).toEqual([1]);
    expect(only({ cardKey: 'outages' })).toEqual([1]);
    expect(only({ cardKey: 'unstable' })).toEqual([2]);
    expect(only({ cardKey: 'resolved' })).toEqual([2, 3]);
  });

  // feliz
  it('cuts by the indicators, the type and the panel', () => {
    expect(only({ indicatorKeys: ['critical'] })).toEqual([1]);
    expect(only({ indicatorKeys: ['failover'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['manual'] })).toEqual([3]);
    expect(only({ featured: 'high_latency' })).toEqual([2]);
    expect(only({ panel: { severity: 'info', link: '', source: '' } })).toEqual([3]);
    expect(only({ panel: { severity: '', link: 'WAN2', source: '' } })).toEqual([2]);
    expect(only({ panel: { severity: '', link: '', source: 'Manual' } })).toEqual([3]);
  });

  // feliz
  it('searches the type label, the link and the provider', () => {
    expect(networkSearchFields(event())).toContain('Internet caiu');
    expect(only({ search: 'lentidao wan2' })).toEqual([2]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'open', featured: 'failover' })).toEqual([]);
  });
});
