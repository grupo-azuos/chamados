<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';
  import { fn } from 'storybook/test';

  import QuoteListView from './azuos-quote-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  function quote(overrides: Partial<MaintenanceQuote> = {}): MaintenanceQuote {
    return {
      id: 1,
      supplier: 'Clima Norte Refrigeração',
      description: 'Limpeza e recarga de gás dos três aparelhos de ar-condicionado',
      kind: 'service',
      amountCents: 96000,
      quotedOn: '2026-10-02',
      status: 'pending',
      note: 'Inclui a troca do filtro da sala da diretoria.',
      attachmentUrl: '#',
      attachmentName: 'orcamento-clima-norte.pdf',
      createdAt: '2026-10-02T12:00:00.000Z',
      createdBy: 'manutencao@azuos.local',
      updatedAt: null,
      updatedBy: null,
      archive: null,
      ...overrides,
    };
  }

  const quotes: MaintenanceQuote[] = [
    quote(),
    quote({
      id: 2,
      supplier: 'Móveis Planalto',
      description: 'Seis cadeiras giratórias com apoio de braço',
      kind: 'product',
      amountCents: 354000,
      note: null,
      attachmentUrl: null,
      attachmentName: null,
    }),
    quote({
      id: 3,
      supplier: 'Dedetiza Cerrado',
      description: 'Dedetização e desratização do escritório inteiro',
      amountCents: 68000,
      quotedOn: '2026-09-13',
      status: 'approved',
      note: 'Serviço feito num sábado.',
    }),
    quote({
      id: 4,
      supplier: 'Persianas Horizonte',
      description: 'Persianas verticais para a sala de reunião',
      kind: 'product',
      amountCents: 289000,
      quotedOn: '2026-08-26',
      status: 'rejected',
      note: 'Ficou para depois da reforma da sala.',
      attachmentUrl: null,
      attachmentName: null,
    }),
  ];

  const total = quotes.reduce((sum, entry) => sum + entry.amountCents, 0);

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', quotes.length),
    cardCounts: { pending: 1, approved: 1, rejected: 1, 'without-document': 1 },
    indicatorCounts: { recent: 1, 'with-note': 2 },
  });
  const data = {
    quotes,
    visibleQuotes: quotes,
    amountCents: total,
    suppliers: quotes.map((entry) => entry.supplier),
    authors: [],
    view,
    deleting: null,
  };
  const none = { ...data, quotes: [], visibleQuotes: [], amountCents: 0 };
  const actions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onRegister: fn(),
    onEdit: fn(),
    onAskDelete: fn(),
    onCancelDelete: fn(),
    onConfirmDelete: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Quotes/AzuosQuoteListView',
    component: QuoteListView,
  });
</script>

<!-- O uso mais comum: as três situações, com e sem documento. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo a correção. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', quotes.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<!-- O card "Recusados" escolhido. -->
<Story
  name="Filtered"
  args={{ data: { ...data, view: { ...view, cardKey: 'rejected' } }, state: { ...SETTLED_DATA_VIEW, hasFilter: true }, actions }}
/>

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'Não consegui falar com o servidor.' }, actions }} />

<!-- A pergunta antes de excluir, com a empresa. -->
<Story name="Deleting" args={{ data: { ...data, deleting: quotes[0] ?? null }, state: SETTLED_DATA_VIEW, actions }} />

<!-- Caso limite: a lista passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
