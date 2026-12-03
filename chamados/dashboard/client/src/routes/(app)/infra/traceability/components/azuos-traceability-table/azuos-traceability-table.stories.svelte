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
  import Component from './azuos-traceability-table.svelte';

  const { Story } = defineMeta({
    title: 'Features/Traceability/AzuosTraceabilityTable',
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
  const edgeCaseRows: TraceabilityTreeRow[] = [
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
      children: [
        {
          key: 'group:direct:ticket->ticket:999',
          relationLabel: 'chamado',
          isPastEdge: false,
          isPendingEdge: true,
          item: {
            id: 'ticket:999',
            kind: 'ticket',
            kindLabel: 'Chamado',
            category: 'ticket',
            label:
              'CH-0999 — Falha intermitente de rede na estação principal do departamento contábil após troca de switch',
            sublabel:
              'Solicitante relatou quedas recorrentes durante envio de guias fiscais no fechamento mensal',
            connectedTo: ['Departamento Contábil e Fiscal'],
            relations: ['chamado'],
            linkCount: 1,
            isPending: true,
            isPast: false,
            avatarUrl: null,
            personId: null,
            href: '?focus=department&id=3&ticket=999',
          },
        },
      ],
    },
  ];
  const pastWithoutLinkRows: TraceabilityTreeRow[] = [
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
            label: 'Fonte ATX sem registro ativo',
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
  name="FilteredAutoExpanded"
  args={{
    data: {
      rows: ticketRows,
      totalCount: ticketItems.length,
      summaryText: traceabilityItemsSummaryText(ticketItems),
    },
    state: { isAutoExpanded: true },
    actions,
  }}
/>

<Story
  name="LongTextSingleItem"
  args={{
    data: { rows: edgeCaseRows, totalCount: 1, summaryText: '1 chamado' },
    state: { isAutoExpanded: true },
    actions,
  }}
/>

<Story
  name="PastWithoutLink"
  args={{
    data: { rows: pastWithoutLinkRows, totalCount: 1, summaryText: '1 descarte' },
    state: { isAutoExpanded: true },
    actions,
  }}
/>

<Story name="Empty" args={{ data: { rows: [], totalCount: 0, summaryText: '' }, actions }} />
