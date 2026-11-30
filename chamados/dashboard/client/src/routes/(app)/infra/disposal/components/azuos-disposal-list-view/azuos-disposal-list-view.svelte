<!--
  @component
  O DESCARTE: as máquinas que saíram de uso, e o motivo de cada uma.

  No alto, os números: o total fora de uso e os atalhos "Com defeito" e "Lixo", que ligam (e
  desligam) o mesmo filtro de tipo e rolam a tela até a lista. Depois, busca, tipo de descarte e a
  alternância entre cards (celular) e tabela (monitor). Cada máquina mostra o nome, o departamento,
  o tipo, o motivo, a data em que saiu, "Ver ficha" e "Voltar ao inventário" — que pergunta antes e
  apaga só o motivo do descarte, com o histórico inteiro.

  Aqui não se descarta nada — isso acontece na FICHA da máquina, que é onde a pessoa está olhando
  quando decide. Esta tela é o histórico, e a única escrita dela é desfazer.

  Função pura de props: não busca nada e não navega. Por isso abre no Storybook carregando, vazia,
  filtrada sem resultado e em erro.

  - `data`: `computers`, `total`, `summary`, `filter` e `restoring` (a que espera confirmação).
  - `state`: `isLoading`, `isRefetching`, `isEmpty`, `isFilteredOut`, `isRestoring`, `error` e
    `actionError`.
  - `actions`: filtros (`onSearchChange`, `onTypeChange`, `onClearFilters`), `onRetry`,
    `onOpenMachine` e a devolução (`onAskRestore`, `onCancelRestore`, `onConfirmRestore`).
-->
<script lang="ts" module>
  import { computerDepartmentLabel } from '$lib/utils/computer-place.util';
  import {
    DISPOSAL_TYPES,
    DISPOSAL_TYPE_LABELS,
    disposalTypeLabel,
    disposalTypeTone,
    type DisposalType,
  } from '@template/shared/domain/disposal.util';
  import { type Computer } from '@template/shared/schemas/computer.schema';

  export type DisposalFilter = { search: string; type: DisposalType | '' };

  export type DisposalSummary = { total: number; defect: number; scrap: number };

  /**
   * O DESCARTE: as máquinas que saíram de uso, e o motivo de cada uma.
   *
   * Função pura de props: não busca nada e não navega. Por isso abre no Storybook carregando,
   * vazia, filtrada sem resultado e em erro.
   *
   * Aqui não se descarta nada — isso acontece na FICHA da máquina, que é onde a pessoa está
   * olhando quando decide. Esta tela é o histórico, e a única escrita dela é desfazer.
   */
  export type AzuosDisposalListViewProps = {
    data: {
      computers: Computer[];
      total: number;
      summary: DisposalSummary;
      filter: DisposalFilter;
      restoring: Computer | null;
    };
    state: {
      isLoading: boolean;
      isRefetching?: boolean;
      isEmpty: boolean;
      isFilteredOut: boolean;
      isRestoring?: boolean;
      error: string | null;
      actionError?: string | null;
    };
    actions: {
      onSearchChange: (search: string) => void;
      onTypeChange: (type: DisposalType | '') => void;
      onClearFilters: () => void;
      onRetry: () => void;
      onOpenMachine: (computer: Computer) => void;
      onAskRestore: (computer: Computer) => void;
      onCancelRestore: () => void;
      onConfirmRestore: () => void;
    };
  };

  const TYPE_FILTER_OPTIONS = DISPOSAL_TYPES.map((type) => ({
    value: type,
    label: DISPOSAL_TYPE_LABELS[type],
    tone: disposalTypeTone(type),
  }));

  /** O nome que a pessoa reconhece: o apelido ganha do nome técnico da máquina. */
  export function machineLabelOf(computer: Computer): string {
    return computer.displayName?.trim() || computer.hardware?.hostname?.trim() || computer.name;
  }
</script>

<script lang="ts">
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import Archive from '@lucide/svelte/icons/archive';
  import Clock from '@lucide/svelte/icons/clock';
  import Eye from '@lucide/svelte/icons/eye';
  import MonitorOff from '@lucide/svelte/icons/monitor-off';
  import Recycle from '@lucide/svelte/icons/recycle';
  import SearchX from '@lucide/svelte/icons/search-x';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Wrench from '@lucide/svelte/icons/wrench';

  import CollapsibleFilters from '$lib/components/azuos-collapsible-filters/azuos-collapsible-filters.svelte';
  import ListToolbar from '$lib/components/azuos-list-toolbar/azuos-list-toolbar.svelte';
  import { useCardPage } from '$lib/hooks/use-card-page/use-card-page.svelte';
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import FilterField from '$lib/components/azuos-filter-field/azuos-filter-field.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import StatCardGrid from '$lib/components/azuos-stat-card-grid/azuos-stat-card-grid.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    Table,
    TableActionsCell,
    TableActionsHead,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableText,
  } from '$lib/components/azuos-table/azuos-table';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatDate } from '$lib/utils/format-date';

  let { data, state: viewState, actions }: AzuosDisposalListViewProps = $props();
  /* A grade de cards pagina no navegador: a lista chega inteira (até o teto da consulta). */
  const cardPage = useCardPage(() => data.computers);

  const tableView = useTableViewModel();

  const hasActiveFilter = $derived(Boolean(data.filter.search || data.filter.type));

  /* Quem clica num cartão do topo precisa VER o resultado: a tela rola até os filtros. A
     referência só é usada dentro do clique, então é uma variável comum. */
  let filtersElement: HTMLElement | null = null;

  function filterByType(type: DisposalType) {
    actions.onTypeChange(data.filter.type === type ? '' : type);

    const prefersLessMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    filtersElement?.scrollIntoView?.({
      behavior: prefersLessMotion ? 'auto' : 'smooth',
      block: 'start',
    });
  }
</script>

<div class="flex w-full flex-col gap-6">
  <PageHeader
    data={{
      title: 'Descarte',
      description: 'As máquinas que saíram de uso, e o motivo de cada uma.',
    }}
  />

  <!-- "Com defeito" e "Lixo" são ATALHOS do filtro de tipo: clicar liga o mesmo filtro das
       pastilhas, clicar de novo desliga. "Máquinas fora de uso" é o total — não filtra nada. -->
  <StatCardGrid>
    <ContentCard data={{ label: 'Máquinas fora de uso', title: 'Máquinas fora de uso', highlight: { value: data.summary.total } }} ui={{ icon: Archive, iconTone: 'neutral' }} />
    <ContentCard data={{ label: 'Com defeito', title: 'Com defeito', highlight: { value: data.summary.defect, hint: 'ainda rendem peça ou conserto' } }} ui={{ icon: Wrench, iconTone: 'warning' }} state={{ isSelected: data.filter.type === 'defect' }} actions={{ onOpen: () => filterByType('defect') }} />
    <ContentCard data={{ label: 'Lixo', title: 'Lixo', highlight: { value: data.summary.scrap, hint: 'não ligam mais' } }} ui={{ icon: Recycle, iconTone: 'neutral' }} state={{ isSelected: data.filter.type === 'scrap' }} actions={{ onOpen: () => filterByType('scrap') }} />
  </StatCardGrid>

  <!-- A falha de uma AÇÃO fica na tela, em vermelho, até resolver (CONTRIBUTING §15). -->
  {#if viewState.actionError}
    <ErrorState
      data={{ title: 'Não consegui devolver ao inventário', message: viewState.actionError }}
    />
  {/if}

  <!-- O cartão de filtros do grupo (o de Empresas do paralegal): a busca à vista, com o filtro principal.
       "Limpar filtros" só aparece quando há o que limpar; quando o filtro escondeu tudo,
       quem o oferece é o aviso de lista vazia — dois botões iguais só confundem. -->
  <div bind:this={filtersElement} class="scroll-mt-4">
    <CollapsibleFilters
      data={{ label: 'Filtros do descarte', activeCount: 0 }}
      state={{ hasFilter: hasActiveFilter && !viewState.isFilteredOut }}
      actions={{ onClear: actions.onClearFilters }}
    >
      {#snippet primary()}
        <TextField
          data={{
            label: 'Buscar',
            name: 'search',
            value: data.filter.search,
            placeholder: 'Nome da máquina, apelido ou responsável',
          }}
          actions={{ onChange: actions.onSearchChange }}
        />
        <FilterField ui={{ className: 'sm:w-full' }} data={{ label: 'Tipo de descarte' }}>
          <OptionPicker
            data={{ value: data.filter.type, options: TYPE_FILTER_OPTIONS }}
            ui={{ ariaLabel: 'Filtrar por tipo de descarte', allLabel: 'Com defeito e lixo' }}
            actions={{
              onChange: (value: string) => actions.onTypeChange(value as DisposalType | ''),
            }}
          />
        </FilterField>
      {/snippet}
    </CollapsibleFilters>
  </div>

  <!-- A barra da lista: cards ou tabela à esquerda; à direita as páginas (cards) ou a contagem
       (tabela, que rola inteira). Carregando, vazia ou com erro, não há lista para contar. -->
  {#if !viewState.isLoading && !viewState.error && !viewState.isEmpty}
    <ListToolbar
      data={{
        scroll: { loaded: data.computers.length, totalItems: data.computers.length },
        pages: { page: cardPage.page, pageSize: cardPage.pageSize, totalItems: cardPage.total },
        noun: ['máquina', 'máquinas'],
        gender: 'feminine',
      }}
      actions={{ onPageChange: cardPage.actions.onPageChange }}
    />
  {/if}

  <!-- Estados na frente, conteúdo por último e sem aninhamento (CONTRIBUTING §2). -->
  {#if viewState.error}
    <ErrorState
      data={{ title: 'Não consegui carregar o descarte', message: viewState.error }}
      state={{ isRetrying: viewState.isRefetching }}
      actions={{ onRetry: actions.onRetry }}
    />
  {:else if viewState.isLoading}
    <!-- O esqueleto tem a forma da grade de cards: a tela não pula quando a lista chega. -->
    <div role="status" aria-label="Carregando o que saiu de uso…" aria-busy="true" class="card-grid">
      {#each [0, 1, 2, 3, 4, 5] as slot (slot)}
        <Skeleton class="rounded-surface h-52 w-full" />
      {/each}
    </div>
  {:else if viewState.isEmpty}
    <!-- Nada descartado é uma boa notícia, e o texto diz onde a ação acontece. -->
    <EmptyState
      data={{
        title: 'Nenhuma máquina descartada',
        description:
          'Quando um computador sair de uso, descarte ele pela ficha dele, no Inventário — com o motivo. Ele aparece aqui, sem perder o histórico.',
      }}
      ui={{ icon: Trash2 }}
    />
  {:else if viewState.isFilteredOut}
    <EmptyState
      data={{
        title: 'Nenhuma máquina com esses filtros',
        description: 'Tente limpar os filtros para ver tudo o que saiu de uso.',
      }}
      ui={{ icon: SearchX }}
    >
      <ActionButton
        data={{ label: 'Limpar filtros' }}
        ui={{ variant: 'secondary' }}
        actions={{ onClick: actions.onClearFilters }}
      />
    </EmptyState>
  {:else}
    <!-- Lista de cartões para mobile (< xl) -->
    <div
      class={cn('card-grid', !tableView.forceCards && 'xl:hidden')}
      data-slot="disposal-cards-mobile"
    >
      {#each cardPage.items as computer (computer.id)}
        <!-- O cartão de registro do sistema: o card inteiro abre a ficha; "Voltar ao inventário"
             mora no menu, e pergunta antes. -->
        <ContentCard
          data={{
            label: `Ver ficha de ${machineLabelOf(computer)}`,
            title: machineLabelOf(computer),
            code: computer.hardware?.hostname || computer.name,
            meta: computer.departmentId ? computerDepartmentLabel(computer) : null,
            status: computer.disposalType
              ? { label: disposalTypeLabel(computer.disposalType), tone: disposalTypeTone(computer.disposalType) }
              : { label: 'Fora de uso', tone: 'neutral' },
            footer: { title: `Saiu em ${formatDate(computer.disposedAt)}` },
            openLabel: 'Ver ficha',
            menu: {
              label: `Ações de ${machineLabelOf(computer)}`,
              items: [{ id: 'restore', label: 'Voltar ao inventário', icon: Undo2 }],
            },
          }}
          ui={{
            icon: MonitorOff,
            iconTone: computer.disposalType ? disposalTypeTone(computer.disposalType) : 'slate',
            footerIcon: Clock,
            slot: 'disposal-card',
          }}
          actions={{
            onOpen: () => actions.onOpenMachine(computer),
            onMenuSelect: () => actions.onAskRestore(computer),
          }}
        >
          {#snippet notes()}
            <span class="text-muted-foreground text-xs">Motivo</span>
            <p class="text-ink-700 line-clamp-3 text-xs break-words" title={computer.disposalReason ?? undefined}>
              {computer.disposalReason ?? '—'}
            </p>
          {/snippet}
        </ContentCard>
      {/each}
    </div>
    <!-- No pé dos cards, a mesma barra de páginas: quem chegou ao último card troca de página
         sem rolar de volta. Na tabela, que rola inteira, ela não aparece. -->
    <ListToolbar
      data={{
        scroll: { loaded: data.computers.length, totalItems: data.computers.length },
        pages: { page: cardPage.page, pageSize: cardPage.pageSize, totalItems: cardPage.total },
        noun: ['máquina', 'máquinas'],
        gender: 'feminine',
      }}
      ui={{ position: 'bottom' }}
      actions={{ onPageChange: cardPage.actions.onPageChange }}
    />

    <!-- Tabela para desktop (>= xl) -->
    <div
      class={cn('overflow-x-auto', tableView.forceCards ? 'hidden' : 'hidden xl:block')}
      data-slot="disposal-table-desktop"
    >
      <Table class="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Máquina</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Saiu em</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.computers as computer (computer.id)}
            <!-- A linha inteira abre a máquina, como o card. -->
            <TableRow class="align-top" onOpen={() => actions.onOpenMachine(computer)}>
              <!-- O nome numa linha só, cortado com "…" no teto da coluna (o inteiro no balão). -->
              <TableCell>
                <span class="text-ink-900 block font-medium">
                  <TableText data={{ text: machineLabelOf(computer) }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 block text-xs">
                  <TableText
                    data={{
                      text: [computer.hardware?.hostname || computer.name, computer.departmentId ? computerDepartmentLabel(computer) : null]
                        .filter(Boolean)
                        .join(' · '),
                    }}
                    ui={{ className: 'max-w-72' }}
                  />
                </span>
              </TableCell>
              <TableCell>
                {#if computer.disposalType}
                  <StatusBadge
                    data={{ label: disposalTypeLabel(computer.disposalType) }}
                    ui={{ tone: disposalTypeTone(computer.disposalType), size: 'sm' }}
                  />
                {/if}
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: computer.disposalReason, empty: '—' }} ui={{ className: 'max-w-72' }} />
              </TableCell>
              <TableCell class="text-ink-500 whitespace-nowrap text-xs">
                {formatDate(computer.disposedAt)}
              </TableCell>
              <TableActionsCell>
                <!-- As ações da linha moram no menu de três pontinhos, como no card. -->
                <ActionMenu
                  data={{
                    label: `Ações de ${machineLabelOf(computer)}`,
                    items: [
                      { id: 'open', label: 'Ver ficha', icon: Eye },
                      { id: 'restore', label: 'Voltar ao inventário', icon: Undo2, separatorBefore: true },
                    ],
                  }}
                  ui={{ isIconOnly: true }}
                  actions={{
                    onSelect: (id) =>
                      id === 'restore' ? actions.onAskRestore(computer) : actions.onOpenMachine(computer),
                  }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Máquinas baixadas e arquivadas</span>
          <span>{data.computers.length} registro(s)</span>
        {/snippet}
      </Table>
    </div>
  {/if}
</div>

<ConfirmDialog
  data={{
    title: 'Devolver esta máquina ao inventário?',
    description: data.restoring
      ? `${machineLabelOf(data.restoring)} volta para as listas do dia a dia, e o motivo do descarte é apagado. O histórico dela continua inteiro.`
      : '',
    confirmLabel: 'Voltar ao inventário',
    confirmingLabel: 'Devolvendo…',
  }}
  state={{
    isOpen: data.restoring !== null,
    isConfirming: viewState.isRestoring,
    error: viewState.actionError,
  }}
  actions={{ onConfirm: actions.onConfirmRestore, onCancel: actions.onCancelRestore }}
/>
