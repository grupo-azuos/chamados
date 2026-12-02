<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Part } from '@template/shared/schemas/part.schema';

  import { type DataViewPaging } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type PartListView as PartListViewState } from '$lib/hooks/use-part-list/use-part-list.svelte';
  import PartListView from './azuos-part-list-view.svelte';

  function part(over: Partial<Part> = {}): Part {
    return {
      id: 1,
      name: 'SSD 240 GB Kingston',
      category: 'ssd',
      condition: 'new',
      balance: 3,
      createdAt: '2026-09-01T12:00:00.000Z',
      createdBy: 'suporte@azuos.local',
      updatedAt: null,
      updatedBy: null,
      ...over,
    };
  }

  const parts: Part[] = [
    part(),
    /* Mesma descrição, condição diferente: duas linhas de propósito. */
    part({ id: 2, condition: 'used', balance: 2 }),
    part({ id: 3, name: 'Memória DDR4 8 GB 2666 MHz', category: 'memory', balance: 4 }),
    part({ id: 5, name: 'Teclado USB ABNT2', category: 'keyboard', balance: 6 }),
    /* CASO LIMITE: prateleira vazia — a peça continua na lista, com o saldo em vermelho. */
    part({
      id: 7,
      name: 'Fone com microfone para atendimento',
      category: 'headset',
      balance: 0,
    }),
    /* CASO LIMITE DE LAYOUT: descrição comprida, que precisa quebrar linha. */
    part({
      id: 8,
      name: 'Adaptador DisplayPort para VGA com cabo de 1,8 m (para os monitores antigos da recepção)',
      category: 'adapter_dp_vga',
      balance: 2,
    }),
  ];

  function pagingOf(layout: 'card' | 'table', total: number): DataViewPaging {
    return {
      layout,
      scroll: { loaded: total, totalItems: total, hasMore: false },
      pages: { page: 1, pageSize: 12, totalItems: total, totalPages: Math.max(1, Math.ceil(total / 12)) },
    };
  }

  const view: PartListViewState = {
    paging: pagingOf('card', parts.length),
    search: '',
    featuredValue: '',
    panelValues: { condition: '', createdIn: '' },
    panelActiveCount: 0,
    cardKey: null,
    cardCounts: { 'in-stock': 5, 'out-of-stock': 1, linked: 0, recent: 2 },
    indicatorKeys: [],
    indicatorCounts: { 'last-one': 0, 'edited-recently': 1 },
  };

  const data = { parts, visibleParts: parts, total: parts.length, fetched: parts.length, shelfUnits: 17, view };
  const none = { ...data, parts: [], visibleParts: [], total: 0, fetched: 0, shelfUnits: 0 };

  const actions = {
    onSearchChange: () => {},
    onFeaturedChange: () => {},
    onPanelFilterChange: () => {},
    onClearPanel: () => {},
    onCardToggle: () => {},
    onIndicatorToggle: () => {},
    onClearAll: () => {},
    onPageChange: () => {},
    onLoadMore: () => {},
    onRetry: () => {},
    onRegister: () => {},
    onEdit: () => {},
    onMove: () => {},
    onOpenLedger: () => {},
  };

  const settled = {
    isLoading: false,
    isRefetching: false,
    isEmpty: false,
    isFilteredOut: false,
    hasFilter: false,
    isTruncated: false,
    error: null,
  };

  const { Story } = defineMeta({
    title: 'Features/Parts/AzuosPartListView',
    component: PartListView,
  });
</script>

<!-- O padrão: cards principais, selos, a barra e a grade de cards paginada. -->
<Story name="Default" args={{ data, state: settled, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo o extrato. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: pagingOf('table', parts.length) } }, state: settled, actions }} />

<!-- A MESMA tela em 400px: sempre cards. -->
<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: settled, actions }} />

<Story name="Loading" args={{ data: none, state: { ...settled, isLoading: true }, actions }} />

<!-- Nenhuma peça ainda: o próximo passo é cadastrar a primeira. -->
<Story name="Empty" args={{ data: none, state: { ...settled, isEmpty: true }, actions }} />

<!-- Filtro escondeu tudo: o próximo passo é outro. -->
<Story
  name="Filtered out"
  args={{
    data: { ...none, view: { ...view, search: 'placa de vídeo', cardKey: 'in-stock' } },
    state: { ...settled, isFilteredOut: true, hasFilter: true },
    actions,
  }}
/>

<Story
  name="Error"
  args={{ data: none, state: { ...settled, error: 'Não consegui falar com o servidor. Confira se ele está rodando.' }, actions }}
/>

<!-- O card "Sem estoque" escolhido: a lista de compras, na prática. -->
<Story
  name="Out of stock"
  args={{
    data: {
      ...data,
      parts: [part({ balance: 0 }), part({ id: 7, name: 'Fone com microfone', balance: 0 })],
      visibleParts: [part({ balance: 0 }), part({ id: 7, name: 'Fone com microfone', balance: 0 })],
      view: { ...view, cardKey: 'out-of-stock' },
    },
    state: { ...settled, hasFilter: true },
    actions,
  }}
/>

<!-- Caso limite: o depósito passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data: { ...data, total: 240 }, state: { ...settled, isTruncated: true }, actions }} />
