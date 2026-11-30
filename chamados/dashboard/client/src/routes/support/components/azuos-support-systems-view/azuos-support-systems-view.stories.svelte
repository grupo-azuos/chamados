<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';
  import Component from './azuos-support-systems-view.svelte';

  /** O andamento dos sistemas na Central: um card por sistema, que abre o mapa dele. */
  const { Story } = defineMeta({ title: 'Support/AzuosSupportSystemsView', component: Component, tags: ['autodocs'] });
</script>

<script lang="ts">
  const actions = { ...dataViewActionsOf(fn), onOpen: fn(), onRetry: fn() };
  const systems = [
    { id: 1, name: 'Paralegal', description: 'Alvarás e contratos', status: 'active' as const, openTickets: 3, openIssues: 5, lastActivityAt: '2026-11-23T10:00:00.000Z' },
    { id: 2, name: 'Chamados', description: 'A Central de Chamados', status: 'maintenance' as const, openTickets: 0, openIssues: 1, lastActivityAt: null },
  ];
  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', systems.length),
    cardCounts: { active: 1, maintenance: 1, 'with-tickets': 1, 'with-issues': 2 },
    indicatorCounts: { deprecated: 0, moved: 1, still: 1 },
  });
  const data = { systems, visibleSystems: systems, total: systems.length, view };
  const none = { ...data, systems: [], visibleSystems: [] };
</script>

<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />
<Story name="Tabela" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', systems.length) } }, state: SETTLED_DATA_VIEW, actions }} />
<Story name="Nada encontrado" args={{ data: { ...none, view: { ...view, search: 'zzz' } }, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />
<Story name="Carregando" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />
<Story name="Vazio" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />
<Story name="Com erro" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'A Central não respondeu.' }, actions }} />
