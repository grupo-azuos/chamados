<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import {
    type NetworkEvent,
    type NetworkSummary,
  } from '@template/shared/schemas/network-event.schema';

  import { fn } from 'storybook/test';

  import NetworkListView from './azuos-network-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  const MINUTE = 60 * 1000;
  const HOUR = 60 * MINUTE;
  const DAY = 24 * HOUR;
  const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

  function event(over: Partial<NetworkEvent> = {}): NetworkEvent {
    return {
      id: 1,
      occurredAt: ago(25 * MINUTE),
      type: 'high_latency',
      severity: 'attention',
      title: 'Lentidão no link principal',
      message: 'Latência acima de 300 ms por mais de cinco minutos.',
      linkName: 'WAN1',
      provider: 'Link principal',
      latencyMs: 320,
      packetLossPercent: 2.4,
      source: 'UniFi',
      resolvedAt: null,
      resolvedBy: null,
      createdAt: ago(25 * MINUTE),
      ...over,
    };
  }

  const events: NetworkEvent[] = [
    event(),
    event({
      id: 2,
      type: 'wan_down',
      severity: 'critical',
      title: 'Internet caiu',
      message: 'O link principal parou de responder.',
      latencyMs: null,
      packetLossPercent: null,
      occurredAt: ago(30 * HOUR),
      resolvedAt: ago(30 * HOUR - 42 * MINUTE),
      resolvedBy: 'suporte@azuos.local',
    }),
    event({
      id: 3,
      type: 'wan_up',
      severity: 'info',
      title: 'Internet voltou',
      message: 'O link principal respondeu de novo depois de 42 minutos.',
      latencyMs: null,
      packetLossPercent: null,
      occurredAt: ago(30 * HOUR - 42 * MINUTE),
      resolvedAt: ago(30 * HOUR - 42 * MINUTE),
      resolvedBy: 'suporte@azuos.local',
    }),
    /* CASO LIMITE: aviso sem link, sem medida e sem detalhe — o mínimo que pode chegar. */
    event({
      id: 6,
      type: 'other',
      severity: 'info',
      title: 'Atualização de firmware disponível para o roteador',
      message: null,
      linkName: null,
      latencyMs: null,
      packetLossPercent: null,
      occurredAt: ago(9 * DAY),
      resolvedAt: ago(9 * DAY),
      resolvedBy: 'suporte@azuos.local',
    }),
  ];

  const summary: NetworkSummary = {
    days: 30,
    open: 2,
    outages: 3,
    totalOutageSeconds: 5400,
    worstLatencyMs: 320,
    worstPacketLossPercent: 8.1,
  };

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', events.length),
    cardCounts: { open: 2, outages: 1, unstable: 1, resolved: 2 },
    indicatorCounts: { critical: 1, failover: 0, manual: 0 },
  });
  const data = {
    events,
    visibleEvents: events,
    total: events.length,
    fetched: events.length,
    summary,
    days: 30,
    links: ['WAN1', 'WAN2'],
    sources: ['UniFi'],
    view,
  };
  const none = { ...data, events: [], visibleEvents: [], total: 0, fetched: 0 };
  const actions = { ...dataViewActionsOf(fn), onPeriodChange: fn(), onRetry: fn(), onResolveChange: fn() };

  const { Story } = defineMeta({
    title: 'Features/Network/AzuosNetworkListView',
    component: NetworkListView,
  });
</script>

<!-- O mês com a internet fora agora: quedas, lentidão e avisos já resolvidos. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com resolver e reabrir na coluna de ações. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', events.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true, isSummaryLoading: true }, actions }} />

<!-- O silêncio não é notícia boa: o vazio diz de onde os eventos vêm. -->
<Story name="Empty" args={{ data: { ...none, summary: null }, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor tropeçou.' }, actions }} />

<!-- Caso limite: o período passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data: { ...data, total: 340 }, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
