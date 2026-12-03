<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
  import {
    buildTraceabilityItems,
    type TraceabilityListItem,
    traceabilityItemsSummaryText,
  } from '$lib/utils/traceability-map.util';
  import Component from './azuos-traceability-cards.svelte';

  const { Story } = defineMeta({
    title: 'Features/Traceability/AzuosTraceabilityCards',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const graph = traceabilityGraphFixture();
  const params = new URLSearchParams('focus=department&id=3');
  const allItems = buildTraceabilityItems(graph, params);
  const ticketItems = buildTraceabilityItems(graph, params, ['ticket', 'task']);
  const edgeCaseItems: TraceabilityListItem[] = [
    {
      id: 'ticket:999',
      kind: 'ticket',
      kindLabel: 'Chamado',
      category: 'ticket',
      label:
        'CH-0999 — Falha intermitente de rede na estação principal do departamento contábil após troca de switch',
      sublabel:
        'Solicitante relatou quedas recorrentes durante envio de guias fiscais no fechamento mensal',
      connectedTo: ['ESTACAO-CONTABIL-PRINCIPAL-01', 'Departamento Contábil e Fiscal'],
      relations: ['chamado'],
      linkCount: 2,
      isPending: true,
      isPast: false,
      avatarUrl: null,
      personId: null,
      href: '?focus=department&id=3&ticket=999',
    },
  ];
  const pastWithoutLink: TraceabilityListItem[] = [
    {
      id: 'disposal:legacy',
      kind: 'disposal',
      kindLabel: 'Descarte',
      category: 'disposal',
      label: 'Mouse sem registro ativo',
      sublabel: 'Descarte histórico',
      connectedTo: ['PC-FISCAL-01'],
      relations: ['descarte'],
      linkCount: 1,
      isPending: false,
      isPast: true,
      avatarUrl: null,
      personId: null,
      href: null,
    },
  ];
  const actions = { onOpen: fn() };
</script>

<Story
  name="Default"
  args={{
    data: { items: allItems, summaryText: traceabilityItemsSummaryText(allItems) },
    actions,
  }}
/>

<Story
  name="FilteredByPending"
  args={{
    data: { items: ticketItems, summaryText: traceabilityItemsSummaryText(ticketItems) },
    actions,
  }}
/>

<Story
  name="LongTextSingleItem"
  args={{
    data: { items: edgeCaseItems, summaryText: '1 chamado' },
    actions,
  }}
/>

<Story
  name="PastWithoutLink"
  args={{
    data: { items: pastWithoutLink, summaryText: '1 descarte' },
    actions,
  }}
/>

<Story name="Empty" args={{ data: { items: [], summaryText: '' }, actions }} />
