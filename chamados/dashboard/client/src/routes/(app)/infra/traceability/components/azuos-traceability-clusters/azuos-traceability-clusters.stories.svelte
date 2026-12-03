<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
  import {
    buildTraceabilityItems,
    buildTraceabilityTree,
    type TraceabilityTreeRow,
    traceabilityItemsSummaryText,
  } from '$lib/utils/traceability-map.util';
  import Component from './azuos-traceability-clusters.svelte';

  const { Story } = defineMeta({
    title: 'Features/Traceability/AzuosTraceabilityClusters',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const graph = traceabilityGraphFixture();
  const params = new URLSearchParams('focus=department&id=3');
  const allItems = buildTraceabilityItems(graph, params);
  const allRows = buildTraceabilityTree(graph, params);
  const ticketItems = buildTraceabilityItems(graph, params, ['ticket']);
  const ticketRows = buildTraceabilityTree(graph, params, ['ticket']);

  const manyChildrenCluster: TraceabilityTreeRow[] = [
    {
      id: 'group:direct:ticket',
      rowKind: 'group',
      item: null,
      label: 'Chamados diretos',
      sublabel: 'Sem computador vinculado',
      kind: 'ticket',
      kindLabel: 'Chamado',
      relationLabel: 'vínculo direto',
      isPending: true,
      isPast: false,
      children: Array.from({ length: 7 }, (_, index) => ({
        key: `group:direct:ticket->ticket:${index + 1}`,
        relationLabel: 'chamado',
        isPastEdge: false,
        isPendingEdge: index < 2,
        item: {
          id: `ticket:${index + 1}`,
          kind: 'ticket',
          kindLabel: 'Chamado',
          category: 'ticket',
          label: `CH-00${index + 10}`,
          sublabel:
            index === 0
              ? 'Falha intermitente de rede na estação principal do departamento contábil após troca de switch'
              : `Atendimento ${index + 1} do departamento`,
          connectedTo: ['Fiscal'],
          relations: ['chamado'],
          linkCount: 1,
          isPending: index < 2,
          isPast: false,
          avatarUrl: null,
          personId: null,
          href: `?focus=department&id=3&ticket=${index + 1}`,
        },
      })),
    },
  ];

  const pastWithoutLink: TraceabilityTreeRow[] = [
    {
      id: 'group:direct:disposal',
      rowKind: 'group',
      item: null,
      label: 'Descarte direto',
      sublabel: 'Ligados ao ponto de partida',
      kind: 'disposal',
      kindLabel: 'Descarte',
      relationLabel: 'vínculo direto',
      isPending: false,
      isPast: true,
      children: [
        {
          key: 'group:direct:disposal->disposal:legacy',
          relationLabel: 'descarte',
          isPastEdge: true,
          isPendingEdge: false,
          item: {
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
        },
      ],
    },
  ];

  const actions = { onOpen: fn() };
</script>

<Story
  name="Default"
  args={{
    data: {
      rows: allRows,
      totalCount: allItems.length,
      summaryText: traceabilityItemsSummaryText(allItems),
    },
    actions,
  }}
/>

<Story
  name="FilteredByTickets"
  args={{
    data: {
      rows: ticketRows,
      totalCount: ticketItems.length,
      summaryText: traceabilityItemsSummaryText(ticketItems),
    },
    actions,
  }}
/>

<Story
  name="OverflowClusterWithExpand"
  args={{
    data: { rows: manyChildrenCluster, totalCount: 7, summaryText: '7 chamados' },
    actions,
  }}
/>

<Story
  name="PastWithoutLink"
  args={{
    data: { rows: pastWithoutLink, totalCount: 1, summaryText: '1 descarte' },
    actions,
  }}
/>

<Story name="Empty" args={{ data: { rows: [], totalCount: 0, summaryText: '' }, actions }} />
