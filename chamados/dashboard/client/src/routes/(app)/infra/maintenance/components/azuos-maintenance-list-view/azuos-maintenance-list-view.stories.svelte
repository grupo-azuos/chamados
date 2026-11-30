<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import {
    type Maintenance,
    type PreventiveDue,
  } from '@template/shared/schemas/maintenance.schema';

  import { fn } from 'storybook/test';

  import MaintenanceListView from './azuos-maintenance-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  const DAY = 24 * 60 * 60 * 1000;
  const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

  function maintenance(over: Partial<Maintenance> = {}): Maintenance {
    return {
      id: 1,
      computerId: 3,
      computerName: 'CONTABIL-03',
      computerDisplayName: 'Contábil — mesa do fechamento',
      computerDepartment: 'contabil',
      otherMachine: null,
      type: 'corrective',
      description: 'Máquina desligando sozinha: cooler do processador substituído.',
      performedBy: 'Carlos (assistência externa)',
      performedAt: daysAgo(35),
      createdAt: daysAgo(35),
      createdBy: 'suporte@azuos.local',
      updatedAt: null,
      updatedBy: null,
      archive: null,
      ...over,
    };
  }

  const maintenances: Maintenance[] = [
    maintenance({
      id: 7,
      computerId: null,
      computerName: null,
      computerDisplayName: null,
      computerDepartment: null,
      otherMachine: 'Impressora da recepção (Brother DCP-L2540)',
      description: 'Atolamento de papel: rolete de tração limpo.',
      performedAt: daysAgo(12),
    }),
    maintenance({
      id: 1,
      computerId: 1,
      computerName: 'RECEPCAO-01',
      computerDisplayName: 'Recepção — balcão',
      computerDepartment: 'recepcao',
      type: 'preventive',
      description: 'Limpeza interna, troca da pasta térmica e verificação dos cabos.',
      performedBy: 'Suporte TI',
      performedAt: daysAgo(20),
    }),
    maintenance(),
    /* CASO LIMITE: lançado correndo, sem descrição e sem responsável. */
    maintenance({
      id: 8,
      computerId: 6,
      computerName: 'CS-06',
      computerDisplayName: 'CS — máquina de estágio',
      computerDepartment: 'cs',
      type: 'other',
      description: null,
      performedBy: null,
      performedAt: daysAgo(60),
    }),
  ];

  const preventive: PreventiveDue[] = [
    {
      computerId: 2,
      computerName: 'FINANCEIRO-02',
      computerDisplayName: 'Financeiro — mesa 2',
      computerDepartment: 'financeiro',
      lastDoneAt: daysAgo(150),
      status: 'due',
      maintenanceCount: 3,
    },
    {
      computerId: 1,
      computerName: 'RECEPCAO-01',
      computerDisplayName: 'Recepção — balcão',
      computerDepartment: 'recepcao',
      lastDoneAt: daysAgo(20),
      status: 'ok',
      maintenanceCount: 1,
    },
  ];

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', maintenances.length),
    cardCounts: { preventive: 1, corrective: 1, part_replacement: 1, month: 2 },
    indicatorCounts: { outside: 1, team: 0, 'without-description': 0 },
  });
  const data = {
    maintenances,
    visibleMaintenances: maintenances,
    total: maintenances.length,
    fetched: maintenances.length,
    preventive,
    schedules: [],
    places: [],
    performers: [],
    view,
    removing: null,
  };
  const none = { ...data, maintenances: [], visibleMaintenances: [], total: 0, fetched: 0 };
  const actions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onRegister: fn(),
    onEdit: fn(),
    onAskRemove: fn(),
    onCancelRemove: fn(),
    onConfirmRemove: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Maintenance/AzuosMaintenanceListView',
    component: MaintenanceListView,
  });
</script>

<!-- O uso mais comum: o quadro de preventivas no alto e o histórico em cards. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo a correção. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', maintenances.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true, isPreventiveLoading: true }, actions }} />

<Story name="Empty" args={{ data: { ...none, preventive: [] }, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor tropeçou.' }, actions }} />

<!-- A pergunta antes de excluir, com a data e a máquina. -->
<Story name="Removing" args={{ data: { ...data, removing: maintenances[0] ?? null }, state: SETTLED_DATA_VIEW, actions }} />

<!-- Caso limite: o histórico passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data: { ...data, total: 900 }, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
