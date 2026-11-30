<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
  import { fn } from 'storybook/test';

  import ProjectListView from './azuos-project-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  const mockProject: SoftwareProject = {
    id: 1,
    name: 'Azuos Ticket',
    description: 'Sistema central de chamados e governança de TI.',
    repositoryUrl: 'grupo-azuos/chamados',
    githubRepoOwner: 'vinicius-gpl',
    githubRepoName: 'azuos-ticket',
    /* Dado INVENTADO: nenhum nome daqui existe. */
    responsibleId: 'u-ana',
    responsibleName: 'Ana Lima',
    status: 'active',
    color: 'blue',
    openTicketsCount: 4,
    pullRequestsCount: 12,
    createdAt: '2026-01-10T08:00:00.000Z',
    updatedAt: null,
    archive: null,
  };

  const projects: SoftwareProject[] = [
    mockProject,
    {
      ...mockProject,
      id: 2,
      name: 'Portal do Cliente',
      description: 'Interface web para acompanhamento e autoatendimento.',
      repositoryUrl: 'vinicius-gpl/portal-cliente',
      githubRepoOwner: 'vinicius-gpl',
      githubRepoName: 'portal-cliente',
      status: 'active',
      color: 'green',
      openTicketsCount: 1,
      pullRequestsCount: 8,
    },
    {
      ...mockProject,
      id: 3,
      name: 'ERP Legado',
      description: 'Módulo financeiro legado em descontinuação.',
      repositoryUrl: 'vinicius-gpl/erp-legacy',
      githubRepoOwner: 'vinicius-gpl',
      githubRepoName: 'erp-legacy',
      /* Caso limite: sistema sem ninguém respondendo por ele. */
      responsibleId: null,
      responsibleName: null,
      status: 'deprecated',
      color: 'amber',
      openTicketsCount: 0,
      pullRequestsCount: 2,
    },
  ];

  const listView = dataViewStateOf({
    paging: dataViewPagingOf('card', projects.length),
    cardCounts: { active: 2, maintenance: 1, deprecated: 0, 'with-tickets': 1 },
    indicatorCounts: { 'with-prs': 2, unowned: 1, 'without-github': 0 },
  });
  const baseData = { items: projects, visibleItems: projects, responsibles: [], listView, deleting: null };
  const none = { ...baseData, items: [], visibleItems: [] };

  const idleState = {
    ...SETTLED_DATA_VIEW,
    canEdit: true,
    canSync: true,
    canSyncAll: true,
    isDeleting: false,
    isSyncing: false,
    deleteError: null,
    syncMessage: null,
  };

  const baseActions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onRegister: fn(),
    onEdit: fn(),
    onViewTimeline: fn(),
    onAskDelete: fn(),
    onCancelDelete: fn(),
    onConfirmDelete: fn(),
    onSyncGithub: fn(),
    onSyncAllGithub: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/System/AzuosProjectListView',
    component: ProjectListView,
    parameters: { layout: 'padded' },
  });
</script>

<!-- O padrão: os números, os selos, a barra e os sistemas em cards. -->
<Story name="Default" args={{ data: baseData, state: idleState, actions: baseActions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo o sistema. -->
<Story
  name="Table"
  args={{ data: { ...baseData, listView: { ...listView, paging: dataViewPagingOf('table', projects.length) } }, state: idleState, actions: baseActions }}
/>

<!-- Quem só consulta: sem "Novo sistema", sem editar nem excluir. -->
<Story name="ReadOnly" args={{ data: baseData, state: { ...idleState, canEdit: false, canSyncAll: false }, actions: baseActions }} />

<Story name="Loading" args={{ data: none, state: { ...idleState, isLoading: true }, actions: baseActions }} />

<Story name="Empty" args={{ data: none, state: { ...idleState, isEmpty: true }, actions: baseActions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...idleState, isFilteredOut: true, hasFilter: true }, actions: baseActions }} />

<Story name="Error" args={{ data: none, state: { ...idleState, error: 'Banco fora do ar.' }, actions: baseActions }} />

<!-- A sincronização deu certo e a pergunta antes de excluir. -->
<Story
  name="SyncedAndDeleting"
  args={{ data: { ...baseData, deleting: projects[0] ?? null }, state: { ...idleState, syncMessage: '3 PRs atualizados.' }, actions: baseActions }}
/>
