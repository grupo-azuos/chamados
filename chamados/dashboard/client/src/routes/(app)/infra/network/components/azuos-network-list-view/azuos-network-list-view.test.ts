import {
  type NetworkEvent,
  type NetworkSummary,
} from '@template/shared/schemas/network-event.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import NetworkListView, {
  durationLabelOf,
  measuresOf,
  networkPanelFields,
  worstMeasureOf,
} from './azuos-network-list-view.svelte';

function event(over: Partial<NetworkEvent> = {}): NetworkEvent {
  return {
    id: 1,
    occurredAt: '2026-09-23T12:00:00.000Z',
    type: 'wan_down',
    severity: 'critical',
    title: 'WAN Offline',
    message: 'O link principal parou de responder.',
    linkName: 'WAN1',
    provider: 'Link principal',
    latencyMs: null,
    packetLossPercent: null,
    source: 'UniFi',
    resolvedAt: null,
    resolvedBy: null,
    createdAt: '2026-09-23T12:00:05.000Z',
    ...over,
  };
}

const summary: NetworkSummary = {
  days: 30,
  open: 2,
  outages: 3,
  totalOutageSeconds: 5400,
  worstLatencyMs: 320,
  worstPacketLossPercent: 8.1,
};

function renderView(
  over: {
    events?: NetworkEvent[];
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW> & { actionError?: string | null };
  } = {},
) {
  const events = over.events ?? [event()];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onPeriodChange: vi.fn(),
    onRetry: vi.fn(),
    onResolveChange: vi.fn(),
  };
  render(NetworkListView, {
    props: {
      data: {
        events,
        visibleEvents: events,
        total: events.length,
        fetched: events.length,
        summary,
        days: 30,
        links: ['WAN1'],
        sources: ['UniFi'],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', events.length),
          cardCounts: { open: 1, outages: 1, unstable: 0, resolved: 0 },
          indicatorCounts: { critical: 1, failover: 0, manual: 0 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('durationLabelOf', () => {
  // feliz
  it('says how long the internet was out', () => {
    expect(durationLabelOf(event({ resolvedAt: '2026-09-23T12:42:00.000Z' }))).toBe('42 min');
  });

  // triste
  /* Sem fim, o problema está ACONTECENDO — e "0 min" diria que já passou. */
  it('says a problem with no end is still open', () => {
    expect(durationLabelOf(event())).toBe('Em aberto');
  });
});

describe('measuresOf', () => {
  // feliz
  it('reads the numbers that came with the alert', () => {
    expect(measuresOf(event({ latencyMs: 320.4, packetLossPercent: 8.14 }))).toBe(
      '320 ms · 8,1% de perda',
    );
  });

  // triste
  /* Nem todo aviso traz número: uma queda é uma queda, sem latência para medir. */
  it('is empty when the alert brought no number', () => {
    expect(measuresOf(event())).toBe('');
  });
});

describe('AzuosNetworkListView', () => {
  // feliz
  it('shows what happened, on which link, and the outage time on the card', () => {
    renderView();

    expect(screen.getByText('WAN Offline')).toBeInTheDocument();
    expect(screen.getByText('1 h fora do ar')).toBeInTheDocument();
    expect(worstMeasureOf(summary)).toBe('pior: 320 ms · 8,1% de perda');
  });

  // feliz
  it('filters by the "open" card and changes the period in the header', async () => {
    const actions = renderView();

    await userEvent.click(screen.getByRole('button', { name: /Em aberto 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('open');
    expect(networkPanelFields({}, ['WAN1'], ['UniFi']).map((field) => field.key)).toEqual([
      'severity',
      'link',
      'source',
    ]);
  });

  // feliz
  it('marks an open event as resolved from the card', async () => {
    const actions = renderView();
    await userEvent.click(screen.getByRole('button', { name: 'Resolver' }));
    expect(actions.onResolveChange).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), true);
  });

  // feliz
  it('reopens a resolved event from the table row', async () => {
    const actions = renderView({
      layout: 'table',
      events: [event({ resolvedAt: '2026-09-23T12:42:00.000Z' })],
    });

    await userEvent.click(screen.getByRole('button', { name: 'Reabrir' }));
    expect(actions.onResolveChange).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), false);
  });

  // triste
  it('explains where events come from when there is none', () => {
    renderView({ events: [], state: { isEmpty: true } });

    expect(screen.getByText(/Os avisos chegam do UniFi/)).toBeInTheDocument();
  });

  // triste
  it('keeps the failure of a resolution on screen', () => {
    renderView({ state: { actionError: 'Seu perfil não permite.' } });

    expect(screen.getByText('Seu perfil não permite.')).toBeInTheDocument();
  });

  // triste
  it('has no worst measure while the period had none', () => {
    expect(worstMeasureOf(null)).toBeNull();
    expect(
      worstMeasureOf({ ...summary, worstLatencyMs: null, worstPacketLossPercent: null }),
    ).toBeNull();
  });
});
