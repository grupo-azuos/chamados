<!--
  @component
  OS SISTEMAS E PROJETOS da empresa: a tela de lista do módulo Sistema — na TELA DE DADOS do grupo
  (`AzuosDataView`, skill `ui-standards`).

  - Cabeçalho: "Sincronizar todos" (só com `canSyncAll`) e "Novo sistema" (só para quem edita).
  - Cards principais: Sistemas e Com chamados abertos; situação é filtrada pelo cadastro.
  - Outros indicadores: Com PRs abertos, Sem responsável e Sem GitHub.
  - Barra: a busca avançada, o RESPONSÁVEL em destaque (com a foto) e o "Filtros" com quando foi
    alterado e a situação cadastrada.
  - O modo de ver (Lista ou Mapa), logo acima do conteúdo. A Lista é cards (padrão, paginados; o card
    inteiro abre a página do sistema; o repositório abre no GitHub em nova aba) ou a tabela (rola;
    a linha inteira abre o sistema). No menu de três pontinhos, "Sincronizar" (com `canSync`) e,
    para quem edita, "Editar" e "Excluir". O Mapa desenha cada sistema numa ilha — ali os filtros
    não se aplicam, e a barra sai.

  Excluir pergunta antes; o sistema vai para "Removidos", onde dá para desfazer.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
  import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
  import type { Snippet } from 'svelte';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type SoftwareProjectListView } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosProjectListViewProps = {
    data: {
      items: SoftwareProject[];
      statuses?: string[];
      visibleItems: SoftwareProject[];
      responsibles: { id: string; name: string; photo: null }[];
      /** Lista (cards ou tabela) ou Mapa (cada sistema numa ilha com issues, PRs e chamados). */
      view?: 'cards' | 'map';
      listView: SoftwareProjectListView;
      deleting: SoftwareProject | null;
    };
    state: DataViewListState & {
      canEdit?: boolean;
      /** Quem tem o GitHub vinculado vê o "Sincronizar todos". */
      canSyncAll?: boolean;
      /** Quem tem o GitHub vinculado sincroniza cada sistema — qualquer papel, e só esses. */
      canSync?: boolean;
      isDeleting: boolean;
      isSyncing: boolean;
      isSyncingAll?: boolean;
      error: string | null;
      deleteError: string | null;
      syncMessage: string | null;
      syncError?: string | null;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onRegister: () => void;
      onEdit: (item: SoftwareProject) => void;
      onViewTimeline: (item: SoftwareProject) => void;
      onAskDelete: (item: SoftwareProject) => void;
      onCancelDelete: () => void;
      onConfirmDelete: () => void;
      onSyncGithub: (id: number) => void;
      onSyncAllGithub?: () => void;
      onViewChange?: (view: 'cards' | 'map') => void;
    };
    /** O mapa dos projetos, já montado pela tela: aparece no lugar da lista na visão Mapa. */
    map?: Snippet;
  };

  /** O responsável, à vista ao lado da busca: o campo de pessoa, com a foto. */
  export function projectResponsibleField(
    value: string,
    people: { id: string; name: string; photo: null }[],
  ): FilterPanelField {
    return {
      key: 'responsible',
      label: 'Responsável',
      control: 'person',
      ariaLabel: 'Filtrar por responsável',
      allLabel: 'Todos os responsáveis',
      value,
      options: [],
      people,
    };
  }

  /** O painel "Todos os filtros": quando o sistema foi alterado. */
  export function projectPanelFields(values: Record<string, string>, statuses: readonly string[] = []): FilterPanelField[] {
    return [
      { key: 'status', label: 'Situação', control: 'select', ariaLabel: 'Filtrar por situação', allLabel: 'Todas as situações',
        value: values.status ?? '', options: [...new Set(statuses)].sort((a, b) => softwareProjectStatusLabel(a).localeCompare(softwareProjectStatusLabel(b), 'pt-BR'))
          .map((value) => ({ value, label: softwareProjectStatusLabel(value) })) },
      {
        key: 'updatedIn',
        label: 'Alterado em',
        control: 'select',
        ariaLabel: 'Filtrar por data de alteração',
        allLabel: 'Qualquer data',
        value: values.updatedIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }
</script>

<script lang="ts">
  import Code2 from '@lucide/svelte/icons/code-2';
  import GitBranch from '@lucide/svelte/icons/git-branch';
  import GitPullRequest from '@lucide/svelte/icons/git-pull-request';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserX from '@lucide/svelte/icons/user-x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard, {
    type AzuosContentCardMenuItem,
  } from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import ViewModeToggle, {
    type AzuosViewMode,
  } from '$lib/components/azuos-view-mode-toggle/azuos-view-mode-toggle.svelte';
  import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import {
    deadlineToneOf,
    formatDeadlineLabel,
    localTodayIso,
  } from '$lib/utils/project-map.util';
  import { projectDeadlineStateOf } from '@template/shared/domain/software-project.util';
  import ProjectTable, {
    projectStatusTone,
    repositoryHrefOf,
    repositoryLabelOf,
  } from '../azuos-project-table/azuos-project-table.svelte';

  let { data, state, actions, map }: AzuosProjectListViewProps = $props();

  const todayIso = localTodayIso();

  const tableView = useTableViewModel();
  const narrow = useMediaQuery(XL_BREAKPOINT);

  const view = $derived(data.listView);
  const hasMap = $derived(Boolean(map && actions.onViewChange));
  const isMap = $derived(hasMap && data.view === 'map');
  const availableViewModes = $derived<AzuosViewMode[]>(
    hasMap ? ['table', 'cards', 'map'] : ['table', 'cards'],
  );
  const currentViewMode = $derived<AzuosViewMode>(
    isMap ? 'map' : tableView.forceCards || narrow.current ? 'cards' : 'table',
  );

  function handleViewModeChange(mode: AzuosViewMode) {
    if (mode === 'map') {
      actions.onViewChange?.('map');
      return;
    }

    if (isMap) {
      actions.onViewChange?.('cards');
    }

    if (mode === 'cards' && !tableView.forceCards) {
      tableView.actions.onToggle();
    } else if (mode === 'table' && tableView.forceCards) {
      tableView.actions.onToggle();
    }
  }

  /* O menu do card: sincronizar é de quem tem o GitHub vinculado; corrigir e excluir, de quem edita. */
  const menuItems = $derived<AzuosContentCardMenuItem[]>([
    ...((state.canSync ?? state.canEdit !== false)
      ? [{ id: 'sync', label: state.isSyncing ? 'Sincronizando…' : 'Sincronizar', icon: RefreshCw }]
      : []),
    ...(state.canEdit !== false
      ? [
          { id: 'edit', label: 'Editar', icon: Pencil, separatorBefore: true },
          { id: 'delete', label: 'Excluir', icon: Trash2, isDestructive: true },
        ]
      : []),
  ]);

  const summaryCards = $derived([
    { key: 'all', label: 'Sistemas', value: view.cardCounts.all ?? 0, icon: Code2, tone: 'brand' as const },
    { key: 'with-tickets', label: 'Com chamados abertos', value: view.cardCounts['with-tickets'] ?? 0, icon: LifeBuoy, tone: 'brand' as const },
  ]);

  const indicators = $derived([
    { key: 'with-prs', label: 'Com PRs abertos', count: view.indicatorCounts['with-prs'] ?? 0, tone: 'plum' as const, icon: GitPullRequest },
    { key: 'unowned', label: 'Sem responsável', count: view.indicatorCounts.unowned ?? 0, tone: 'warning' as const, icon: UserX },
    { key: 'without-github', label: 'Sem GitHub', count: view.indicatorCounts['without-github'] ?? 0, tone: 'slate' as const, icon: GitBranch },
  ]);

  function chooseAction(id: string, project: SoftwareProject) {
    if (id === 'sync') return actions.onSyncGithub(project.id);
    if (id === 'delete') return actions.onAskDelete(project);

    actions.onEdit(project);
  }
</script>

{#snippet headerButtons()}
  {#if state.canSyncAll}
    <ActionButton
      data={{ label: 'Sincronizar todos', loadingLabel: 'Sincronizando…' }}
      ui={{ variant: 'secondary', icon: RefreshCw }}
      state={{ isLoading: state.isSyncingAll, isDisabled: state.isSyncingAll }}
      actions={{ onClick: actions.onSyncAllGithub }}
    />
  {/if}
  {#if state.canEdit !== false}
    <ActionButton data={{ label: 'Novo sistema' }} ui={{ variant: 'primary', icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/if}
{/snippet}

{#if isMap}
  <!-- O MAPA: cada sistema numa ilha. A busca e os filtros da lista não se aplicam a ele. -->
  <div class="flex w-full flex-col gap-5">
    <PageHeader
      data={{
        title: 'Sistemas e Projetos',
        description: 'Cadastre os softwares da empresa, acompanhe Pull Requests e vincule chamados de suporte.',
      }}
    >
      {@render headerButtons()}
    </PageHeader>
    <div class="flex items-center justify-between">
      <ViewModeToggle
        data={{ modes: availableViewModes, value: 'map' }}
        actions={{ onChange: handleViewModeChange }}
      />
    </div>
    {#if state.syncMessage}
      <div role="status" class="rounded-box bg-success-soft text-success p-4 text-xs font-medium">{state.syncMessage}</div>
    {/if}
    {#if state.syncError}
      <ErrorState data={{ message: state.syncError }} ui={{ variant: 'inline' }} />
    {/if}
    {@render map?.()}
  </div>
{:else}
  <DataView
    data={{
      title: 'Sistemas e Projetos',
      description: 'Cadastre os softwares da empresa, acompanhe Pull Requests e vincule chamados de suporte.',
      noun: ['sistema', 'sistemas'],
      cards: summaryCards,
      selectedCardKey: view.cardKey,
      indicators,
      selectedIndicatorKeys: view.indicatorKeys,
      search: { value: view.search, placeholder: 'Nome, repositório, descrição ou responsável' },
      featured: projectResponsibleField(view.featuredValue, data.responsibles),
      panelFields: projectPanelFields(view.panelValues, data.statuses ?? data.items.map((project) => project.status)),
      panelActiveCount: view.panelActiveCount,
      paging: view.paging,
      empty: {
        title: 'Nenhum sistema cadastrado',
        description:
          state.canEdit === false
            ? 'Aguarde um administrador cadastrar os sistemas da equipe.'
            : 'Cadastre seu primeiro sistema para acompanhar Pull Requests e chamados.',
      },
    }}
    ui={{
      emptyIcon: Code2,
      viewToggle: {
        data: {
          modes: availableViewModes,
          value: currentViewMode,
        },
        actions: {
          onChange: handleViewModeChange,
        },
      },
    }}
    state={{
      isLoading: state.isLoading,
      isRefetching: state.isRefetching,
      error: state.error,
      isEmpty: state.isEmpty,
      isFilteredOut: state.isFilteredOut,
      hasFilter: state.hasFilter,
    }}
    {actions}
  >
    {#snippet headerActions()}
      {@render headerButtons()}
    {/snippet}

    {#snippet emptyAction()}
      {#if state.canEdit !== false}
        <ActionButton data={{ label: 'Cadastrar sistema' }} ui={{ variant: 'primary', icon: Plus }} actions={{ onClick: actions.onRegister }} />
      {/if}
    {/snippet}

    {#snippet notice()}
      {#if state.syncMessage}
        <div role="status" class="rounded-box bg-success-soft text-success p-4 text-xs font-medium">{state.syncMessage}</div>
      {/if}
      {#if state.syncError}
        <ErrorState data={{ message: state.syncError }} ui={{ variant: 'inline' }} />
      {/if}
      {#if state.isTruncated}
        <p class="text-muted-foreground text-xs">
          A lista mostra os primeiros sistemas. A busca também procura no servidor para achar o que falta.
        </p>
      {/if}
    {/snippet}

    {#snippet cards()}
      {#each data.visibleItems as project (project.id)}
        {@const deadlineState = projectDeadlineStateOf(project.targetDate, false, todayIso)}
        {@const deadlineLabel = formatDeadlineLabel(project.targetDate, deadlineState, todayIso)}
        <!-- O cartão de registro: o card inteiro abre a página do sistema ("Ver sistema"). -->
        <ContentCard
          data={{
            label: `Ver sistema ${project.name}`,
            title: project.name,
            code: repositoryLabelOf(project),
            codeHref: repositoryHrefOf(project),
            status: { label: softwareProjectStatusLabel(project.status), tone: projectStatusTone(project) },
            tags: deadlineLabel ? [{ label: `Previsão: ${deadlineLabel}`, tone: deadlineToneOf(deadlineState) }] : undefined,
            metrics: [
              { key: 'tickets', label: 'Chamados', value: String(project.openTicketsCount), tone: 'blue', isOn: project.openTicketsCount > 0 },
              { key: 'prs', label: 'PRs', value: String(project.pullRequestsCount), tone: 'plum', isOn: project.pullRequestsCount > 0 },
            ],
            /* Quem responde pelo sistema. Sem ninguém, diz isso: espaço vazio pareceria erro. */
            footer: {
              title: project.responsibleName ?? 'Sem responsável',
              subtitle: 'Responsável',
              person: project.responsibleName ? { id: project.responsibleId, name: project.responsibleName } : null,
            },
            openLabel: 'Ver sistema',
            menu: { label: `Ações de ${project.name}`, items: menuItems },
          }}
          ui={{ icon: Code2, iconTone: 'blue', slot: 'project-card' }}
          state={{ isMenuDisabled: state.isSyncing }}
          actions={{ onOpen: () => actions.onViewTimeline(project), onMenuSelect: (id) => chooseAction(id, project) }}
        >
          {#snippet body()}
            <div class="flex flex-col gap-1.5">
              {#if project.currentFocus}
                <p class="text-foreground line-clamp-1 text-xs font-medium">
                  Agora: {project.currentFocus}
                </p>
              {/if}
              <p class="text-muted-foreground line-clamp-2 text-xs">{project.description || 'Sem descrição cadastrada.'}</p>
            </div>
          {/snippet}
        </ContentCard>
      {/each}
    {/snippet}

    {#snippet table()}
      <div data-slot="project-table">
        <ProjectTable
          data={{ items: data.visibleItems, menuItems }}
          state={{ isMenuDisabled: state.isSyncing }}
          actions={{ onOpen: actions.onViewTimeline, onMenuSelect: chooseAction }}
        />
      </div>
    {/snippet}
  </DataView>
{/if}

<!-- Confirmação de Exclusão -->
{#if data.deleting}
  <ConfirmDialog
    data={{
      title: 'Excluir sistema',
      description: `"${data.deleting.name}" sai da lista, com a linha do tempo e os chamados guardados. Ele fica em "Removidos", onde dá para desfazer.`,
      confirmLabel: 'Excluir',
    }}
    ui={{ tone: 'danger' }}
    state={{ isOpen: true, isConfirming: state.isDeleting, error: state.deleteError }}
    actions={{ onConfirm: actions.onConfirmDelete, onCancel: actions.onCancelDelete }}
  />
{/if}
