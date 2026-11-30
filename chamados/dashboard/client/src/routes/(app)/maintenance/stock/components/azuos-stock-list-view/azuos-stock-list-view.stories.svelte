<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
  import { fn } from 'storybook/test';

  import StockListView from './azuos-stock-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';
  import { groupStock } from '$lib/utils/inventory-stock-group.util';

  function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
    return {
      id: 1,
      name: 'Café torrado e moído 500 g',
      category: 'pantry',
      unit: 'package',
      location: 'Copa',
      department: null,
      userId: null,
      userName: null,
      code: null,
      note: null,
      photoUrl: null,
      balance: 7,
      createdAt: '2026-09-01T12:00:00.000Z',
      createdBy: 'manutencao@azuos.local',
      updatedAt: null,
      updatedBy: null,
      archive: null,
      ...overrides,
    };
  }

  const items: InventoryItem[] = [
    item(),
    item({ id: 2, name: 'Açúcar refinado', unit: 'kilogram', balance: 0 }),
    item({
      id: 3,
      name: 'Desinfetante concentrado',
      category: 'cleaning',
      unit: 'liter',
      location: 'Depósito de limpeza',
      balance: 12,
    }),
    item({
      id: 4,
      name: 'Cadeira giratória com apoio de braço',
      category: 'furniture',
      unit: 'unit',
      location: 'Sala da contabilidade',
      balance: 5,
    }),
  ];

  const groups = groupStock(items);
  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', groups.length),
    cardCounts: { 'in-stock': 3, 'out-of-stock': 1, linked: 0, 'in-use': 0 },
    indicatorCounts: { 'last-one': 0, 'without-place': 0 },
  });
  const data = { groups, visibleGroups: groups, view };
  const none = { groups: [], visibleGroups: [], view };
  const actions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onEntry: fn(),
    onExit: fn(),
    onOpenInventory: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Stock/AzuosStockListView',
    component: StockListView,
  });
</script>

<!-- O padrão: cards principais, selos, a barra e a grade de cards paginada. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com Entrada e Saída no menu da linha. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', groups.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<!-- Depósito vazio é inventário vazio: o aviso leva ao Inventário. -->
<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor não respondeu.' }, actions }} />

<!-- Caso limite: a lista passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
