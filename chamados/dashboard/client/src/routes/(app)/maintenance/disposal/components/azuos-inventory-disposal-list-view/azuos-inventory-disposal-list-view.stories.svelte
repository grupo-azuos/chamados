<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';
  import { fn } from 'storybook/test';

  import InventoryDisposalListView from './azuos-inventory-disposal-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  function disposal(overrides: Partial<InventoryMovement> = {}): InventoryMovement {
    return {
      id: 1,
      itemId: 1,
      itemName: 'Cadeira giratória com apoio de braço',
      itemUnit: 'unit',
      type: 'disposal',
      quantity: 1,
      balanceAfter: 5,
      reason: 'broken',
      note: 'Base rachou; sem conserto.',
      createdAt: '2026-09-15T12:00:00.000Z',
      createdBy: 'manutencao@azuos.local',
      ...overrides,
    };
  }

  const disposals: InventoryMovement[] = [
    disposal(),
    disposal({
      id: 2,
      itemName: 'Café torrado e moído 500 g',
      itemUnit: 'package',
      quantity: 2,
      balanceAfter: 3,
      reason: 'expired',
      note: 'Pacotes vencidos achados no fundo do armário da copa.',
    }),
    disposal({
      id: 3,
      itemName: 'Lâmpada LED 9 W bivolt',
      itemUnit: 'box',
      balanceAfter: 2,
      reason: 'lost',
      note: null,
    }),
  ];

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', disposals.length),
    cardCounts: { month: 1, emptied: 1, broken: 1, expired: 1 },
    indicatorCounts: { lost: 0, 'with-note': 2 },
  });
  const data = { disposals, visibleDisposals: disposals, units: 4, items: [], authors: [], view };
  const none = { ...data, disposals: [], visibleDisposals: [], units: 0 };
  const actions = { ...dataViewActionsOf(fn), onRetry: fn(), onRegister: fn() };

  const { Story } = defineMeta({
    title: 'Features/Disposal/AzuosInventoryDisposalListView',
    component: InventoryDisposalListView,
  });
</script>

<!-- O uso mais comum: descartes por motivos diferentes, com o resumo. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', disposals.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'Não consegui falar com o servidor.' }, actions }} />

<!-- Caso limite: a lista passou do teto — os mais antigos continuam guardados. -->
<Story name="Truncated" args={{ data, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
