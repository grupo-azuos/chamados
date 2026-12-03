<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type TraceabilityGraph } from '@template/shared/schemas/traceability.schema';
  import { fn } from 'storybook/test';

  import { traceabilityGraphFixture } from '$lib/utils/traceability.fixture.test-support';
  import Component from './azuos-traceability-map.svelte';

  /**
   * O mapa de rastreabilidade: máquinas à direita, vínculos diretos (chamados, estoque, patrimônio,
   * descartes e tarefas) agrupados à esquerda, controles padrão de zoom/enquadrar/tela cheia e
   * aviso explícito quando há mais chamados antigos fora do mapa.
   */
  const { Story } = defineMeta({
    title: 'Components/AzuosTraceabilityMap',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const actions = {
    onFocusChange: fn(),
    onOpenPicker: fn(),
    onViewModeChange: fn(),
    onNavigate: fn(),
  };
  const options = { choiceLabel: 'Fiscal', params: 'focus=department&id=3' };
  const graph = traceabilityGraphFixture();

  const personWithAllLinks: TraceabilityGraph = {
    focusId: 'person:ana',
    nodes: [
      {
        id: 'person:ana',
        kind: 'person',
        label: 'Ana Souza',
        sublabel: null,
        isPast: false,
        isPending: false,
        avatarUrl: null,
        recordId: null,
      },
      {
        id: 'computer:1',
        kind: 'computer',
        label: 'PC-FISCAL-01',
        sublabel: 'Dell OptiPlex',
        isPast: false,
        isPending: false,
        avatarUrl: null,
        recordId: 1,
      },
      {
        id: 'ticket:10',
        kind: 'ticket',
        label: 'CH-0010',
        sublabel: 'Sem acesso à pasta',
        isPast: false,
        isPending: true,
        avatarUrl: null,
        recordId: 10,
      },
      {
        id: 'inventory:8',
        kind: 'inventory',
        label: 'Cadeira Presidente',
        sublabel: 'PAT-008 · Sala 2',
        isPast: false,
        isPending: false,
        avatarUrl: null,
        recordId: 8,
      },
      {
        id: 'disposal:part:9',
        kind: 'disposal',
        label: 'Teclado USB',
        sublabel: 'Com defeito',
        isPast: false,
        isPending: false,
        avatarUrl: null,
        recordId: null,
      },
    ],
    edges: [
      {
        id: 'person:ana->computer:1',
        source: 'person:ana',
        target: 'computer:1',
        label: 'responsável',
        isPast: false,
        isPending: false,
      },
      {
        id: 'person:ana->ticket:10',
        source: 'person:ana',
        target: 'ticket:10',
        label: 'solicitou',
        isPast: false,
        isPending: true,
      },
      {
        id: 'person:ana->inventory:8',
        source: 'person:ana',
        target: 'inventory:8',
        label: 'patrimônio',
        isPast: false,
        isPending: false,
      },
      {
        id: 'person:ana->disposal:part:9',
        source: 'person:ana',
        target: 'disposal:part:9',
        label: 'descarte',
        isPast: false,
        isPending: false,
      },
    ],
  };
</script>

<Story name="Default" args={{ data: { focus: 'department', id: '3', ...options, graph }, actions }} />
<Story
  name="PersonWithAllLinks"
  args={{
    data: {
      focus: 'person',
      id: 'ana',
      choiceLabel: 'Ana Souza',
      params: 'focus=person&id=ana',
      graph: personWithAllLinks,
    },
    actions,
  }}
/>
<Story
  name="TruncatedTicketsNotice"
  args={{
    data: {
      focus: 'department',
      id: '3',
      ...options,
      graph: { ...graph, hasMoreTickets: true },
    },
    actions,
  }}
/>
<Story
  name="NoSelection"
  args={{ data: { focus: 'person', id: '', ...options, choiceLabel: null, graph: null }, actions }}
/>
<Story
  name="EmptyGraph"
  args={{
    data: { focus: 'computer', id: '1', ...options, graph: { focusId: 'computer:1', nodes: [], edges: [] } },
    actions,
  }}
/>
<Story
  name="Loading"
  args={{ data: { focus: 'computer', id: '1', ...options, graph: null }, state: { isLoading: true }, actions }}
/>
<Story
  name="Error"
  args={{
    data: { focus: 'computer', id: '1', ...options, graph: null },
    state: { error: 'Não foi possível carregar o mapa de rastreabilidade.' },
    actions,
  }}
/>
