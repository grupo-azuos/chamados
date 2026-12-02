<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
  import { fn } from 'storybook/test';

  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';
  import DisposalListView from './azuos-disposal-list-view.svelte';

  const entries: DisposalEntry[] = [
    {
      key: 'computer:9',
      origin: 'computer',
      recordId: 9,
      name: 'Computador 05',
      code: 'FIN-05',
      category: 'desktop',
      quantity: 1,
      type: 'scrap',
      reason: 'Placa-mãe queimada em descarga elétrica; sem conserto.',
      department: 'Financeiro',
      responsibleId: 'person-ana',
      responsibleName: 'Ana Exemplo',
      computerKind: 'desktop',
      computerId: 9,
      computerLabel: 'Computador 05',
      partId: null,
      partName: null,
      ticketId: 12,
      ticketProtocol: 'CH-0012',
      canRevert: true,
      disposedAt: '2026-08-09T12:00:00.000Z',
      createdBy: 'suporte@empresa.com.br',
    },
    {
      key: 'part:14',
      origin: 'part',
      recordId: 14,
      name: 'Monitor 24P 75hz',
      code: 'Monitor',
      category: 'monitor',
      quantity: 2,
      type: 'defect',
      reason: 'Tela com linha vertical; reserva de peças.',
      department: null,
      responsibleId: null,
      responsibleName: null,
      computerKind: null,
      computerId: null,
      computerLabel: null,
      partId: 7,
      partName: 'Monitor 24P 75hz',
      ticketId: 15,
      ticketProtocol: 'CH-0015',
      canRevert: true,
      disposedAt: '2026-09-12T12:00:00.000Z',
      createdBy: 'suporte@empresa.com.br',
    },
    {
      key: 'manual:21',
      origin: 'manual',
      recordId: 21,
      name: 'Fonte ATX 500W',
      code: 'Outro',
      category: 'other',
      quantity: 1,
      type: 'scrap',
      reason: 'Curto após queda de energia.',
      department: null,
      responsibleId: null,
      responsibleName: null,
      computerKind: null,
      computerId: null,
      computerLabel: null,
      partId: null,
      partName: null,
      ticketId: null,
      ticketProtocol: null,
      canRevert: true,
      disposedAt: '2026-09-18T12:00:00.000Z',
      createdBy: 'suporte@empresa.com.br',
    },
  ];

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', entries.length),
    cardCounts: { 'origin-computer': 1, 'origin-part': 1, month: 2, 'with-ticket': 2 },
    indicatorCounts: { 'origin-manual': 1, 'with-notes': 3, 'without-ticket': 1 },
  });
  const data = {
    entries,
    visibleEntries: entries,
    reasons: ['Placa queimada', 'Tela trincada'],
    departments: ['Financeiro'],
    responsibles: [],
    view,
    restoring: null,
  };
  const none = { ...data, entries: [], visibleEntries: [] };
  const actions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onOpenEntry: fn(),
    onOpenComputer: fn(),
    onOpenTicket: fn(),
    onOpenParts: fn(),
    onAskRestore: fn(),
    onCancelRestore: fn(),
    onConfirmRestore: fn(),
    onRegister: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Disposal/AzuosDisposalListView',
    component: DisposalListView,
  });
</script>

<Story name="Default" args={{ data, state: { ...SETTLED_DATA_VIEW, canRegister: true }, actions }} />
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', entries.length) } }, state: { ...SETTLED_DATA_VIEW, canRegister: true }, actions }} />
<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true, canRegister: true }, actions }} />
<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor tropeçou.' }, actions }} />
<Story name="Restoring" args={{ data: { ...data, restoring: entries[1] ?? null }, state: SETTLED_DATA_VIEW, actions }} />
