<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
  import { fn } from 'storybook/test';

  import InventoryListView from './azuos-inventory-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  /* Um quadradinho em SVG: a história não depende de arquivo nem de rede. */
  const PHOTO =
    'data:image/svg+xml;utf8,' +
    encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120"><rect width="160" height="120" fill="%23cbd5e1"/></svg>',
    );

  function item(overrides: Partial<InventoryItem> = {}): InventoryItem {
    return {
      id: 1,
      name: 'Cadeira giratória com apoio de braço',
      category: 'furniture',
      unit: 'unit',
      location: 'Sala da contabilidade',
      department: null,
      userId: null,
      userName: null,
      code: 'PAT-0101',
      note: null,
      photoUrl: PHOTO,
      balance: 3,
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
    item({
      id: 2,
      name: 'Café torrado e moído 500 g',
      category: 'pantry',
      unit: 'package',
      location: 'Copa',
      code: null,
      note: 'Marca que o pessoal prefere; comprar dois pacotes por vez.',
    }),
    item({
      id: 3,
      name: 'Desinfetante concentrado',
      category: 'cleaning',
      unit: 'liter',
      location: 'Depósito de limpeza',
      code: null,
      photoUrl: null,
    }),
    item({
      id: 4,
      name: 'Bebedouro de coluna',
      category: 'appliance',
      unit: 'unit',
      location: 'Copa',
      code: 'PAT-0201',
    }),
  ];

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', items.length),
    cardCounts: { 'with-person': 1, 'without-person': 3, 'without-photo': 2, 'out-of-stock': 0 },
    indicatorCounts: { 'without-place': 0, 'without-code': 1, recent: 0 },
  });
  const data = {
    items,
    visibleItems: items,
    people: [{ id: 'u-1', name: 'Pessoa de exemplo', photo: null }],
    departments: ['Financeiro', 'TI'],
    view,
    deleting: null,
  };
  const none = { ...data, items: [], visibleItems: [] };
  const settled = { ...SETTLED_DATA_VIEW, isDeleting: false, deleteError: null };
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
    title: 'Features/Inventory/AzuosInventoryListView',
    component: InventoryListView,
  });
</script>

<!-- O uso mais comum: a grade cheia, com e sem foto. -->
<Story name="Default" args={{ data, state: settled, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo a correção. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', items.length) } }, state: settled, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: settled, actions }} />

<Story name="Loading" args={{ data: none, state: { ...settled, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...settled, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...settled, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...settled, error: 'Não consegui falar com o servidor.' }, actions }} />

<!-- A pergunta antes de excluir, com o nome do produto. -->
<Story name="Deleting" args={{ data: { ...data, deleting: items[0] ?? null }, state: settled, actions }} />

<!-- Caso limite: a lista passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data, state: { ...settled, isTruncated: true }, actions }} />
