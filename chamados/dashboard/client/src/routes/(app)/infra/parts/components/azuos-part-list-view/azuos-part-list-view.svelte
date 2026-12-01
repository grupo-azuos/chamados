<!--
  @component
  O DEPÓSITO: as peças de reposição que a TI tem em mãos — na TELA DE DADOS do grupo
  (`AzuosDataView`, skill `ui-standards`).

  - Cards principais: Com estoque (com quantas peças há na prateleira), Sem estoque, Presas a
    chamado e Novas na semana. Clicar filtra; clicar de novo tira.
  - Outros indicadores: Só uma na prateleira e Alteradas na semana.
  - Barra: a busca avançada, a CATEGORIA em destaque e o "Filtros" com a condição e quando foi
    cadastrada.
  - Lista: cards (padrão, paginados; o card inteiro abre o extrato, com Entrada e Saída no rodapé
    e "Editar" no menu) ou a tabela (rola; a linha inteira abre o extrato; ações no menu da
    coluna presa à direita).

  Peça com saldo zero NÃO some da lista: é por ela que alguém descobre o que precisa comprar. Lista
  cortada avisa, em vez de esconder o tamanho do depósito.

  Função pura de props: não busca nada e não navega. Por isso abre no Storybook carregando, vazia,
  filtrada sem resultado e em erro.

  - `data`: as peças que passaram nos recortes, as visíveis, o total, quantas vieram, as unidades
    na prateleira e o estado da tela de dados (`view`).
  - `state`: carregando, vazia, filtrada, cortada, erro.
  - `actions`: as da tela de dados, `onRetry`, `onRegister`, `onEdit`, `onMove(part, 'in' | 'out')`
    e `onOpenLedger`.
-->
<script lang="ts" module>
  import {
    PART_CATEGORIES,
    PART_CATEGORY_LABELS,
    PART_CONDITIONS,
    PART_CONDITION_LABELS,
    partCategoryLabel,
    partConditionTone,
  } from '@template/shared/domain/part-catalog.util';
  import { type Part } from '@template/shared/schemas/part.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type PartListView } from '$lib/hooks/use-part-list/use-part-list.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosPartListViewProps = {
    data: {
      parts: Part[];
      visibleParts: Part[];
      total: number;
      fetched: number;
      shelfUnits: number;
      view: PartListView;
    };
    state: DataViewListState & { error: string | null };
    actions: DataViewActions & {
      onRetry: () => void;
      onRegister: () => void;
      onEdit: (part: Part) => void;
      onMove: (part: Part, type: 'in' | 'out') => void;
      onDispose?: (part: Part) => void;
      onOpenLedger: (part: Part) => void;
    };
  };

  const CATEGORY_OPTIONS = PART_CATEGORIES.map((category) => ({
    value: category,
    label: PART_CATEGORY_LABELS[category] ?? category,
  }));

  function categoryOptionsOf(parts: readonly Part[]) {
    const byValue: Record<string, string> = {};
    for (const option of CATEGORY_OPTIONS) byValue[option.value] = option.label;
    for (const part of parts) {
      if (!(part.category in byValue)) {
        byValue[part.category] = partCategoryLabel(part.category);
      }
    }

    return Object.entries(byValue)
      .map(([value, label]) => ({ value, label }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }

  const CONDITION_OPTIONS = PART_CONDITIONS.map((condition) => ({
    value: condition,
    label: PART_CONDITION_LABELS[condition],
    tone: partConditionTone(condition),
  }));

  /** A categoria, à vista ao lado da busca: são muitas, então é a lista com busca. */
  export function partFeaturedField(value: string, parts: readonly Part[] = []): FilterPanelField {
    return {
      key: 'category',
      label: 'Categoria',
      control: 'select',
      ariaLabel: 'Filtrar por categoria',
      allLabel: 'Todas as categorias',
      value,
      options: categoryOptionsOf(parts),
      searchPlaceholder: 'Buscar categoria…',
    };
  }

  /** Os filtros do painel "Todos os filtros": a condição e quando a peça foi cadastrada. */
  export function partPanelFields(values: Record<string, string>): FilterPanelField[] {
    return [
      {
        key: 'condition',
        label: 'Condição',
        control: 'pills',
        ariaLabel: 'Filtrar por condição',
        allLabel: 'Novas e usadas',
        value: values.condition ?? '',
        options: CONDITION_OPTIONS,
      },
      {
        key: 'createdIn',
        label: 'Cadastrada em',
        control: 'select',
        ariaLabel: 'Filtrar por data de cadastro',
        allLabel: 'Qualquer data',
        value: values.createdIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }
</script>

<script lang="ts">
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import ArrowUpFromLine from '@lucide/svelte/icons/arrow-up-from-line';
  import Clock from '@lucide/svelte/icons/clock';
  import History from '@lucide/svelte/icons/history';
  import Link from '@lucide/svelte/icons/link';
  import Package from '@lucide/svelte/icons/package';
  import PackageCheck from '@lucide/svelte/icons/package-check';
  import PackageMinus from '@lucide/svelte/icons/package-minus';
  import PackageX from '@lucide/svelte/icons/package-x';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import { partConditionLabel } from '@template/shared/domain/part-catalog.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TicketStockLinks from '$lib/components/azuos-ticket-stock-links/azuos-ticket-stock-links.svelte';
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
  import { partCategoryIconOf } from '$lib/utils/record-icon.util';

  let { data, state: viewState, actions }: AzuosPartListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    {
      key: 'in-stock',
      label: 'Com estoque',
      value: view.cardCounts['in-stock'] ?? 0,
      hint: `${data.shelfUnits.toLocaleString('pt-BR')} na prateleira`,
      icon: PackageCheck,
      tone: 'success' as const,
    },
    {
      key: 'out-of-stock',
      label: 'Sem estoque',
      value: view.cardCounts['out-of-stock'] ?? 0,
      hint: view.cardCounts['out-of-stock'] ? 'podem precisar de compra' : null,
      icon: PackageX,
      tone: 'danger' as const,
    },
    { key: 'linked', label: 'Presas a chamado', value: view.cardCounts.linked ?? 0, icon: Link, tone: 'plum' as const },
    { key: 'recent', label: 'Novas na semana', value: view.cardCounts.recent ?? 0, icon: Sparkles, tone: 'brand' as const },
  ]);

  const indicators = $derived([
    {
      key: 'last-one',
      label: 'Só uma na prateleira',
      count: view.indicatorCounts['last-one'] ?? 0,
      tone: 'warning' as const,
      icon: PackageMinus,
    },
    {
      key: 'edited-recently',
      label: 'Alteradas na semana',
      count: view.indicatorCounts['edited-recently'] ?? 0,
      tone: 'steel' as const,
      icon: Clock,
    },
  ]);

  /* O menu da linha da tabela: histórico, entrada, saída/descarte (só com saldo) e correção. */
  function rowMenuOf(part: Part) {
    const withBalance =
      part.balance > 0
        ? [
            { id: 'out', label: 'Saída', icon: ArrowUpFromLine },
            ...(actions.onDispose ? [{ id: 'dispose', label: 'Descartar', icon: Trash2 }] : []),
          ]
        : [];

    return [
      { id: 'ledger', label: 'Ver o histórico', icon: History },
      { id: 'in', label: 'Entrada', icon: ArrowDownToLine },
      ...withBalance,
      { id: 'edit', label: 'Corrigir', icon: Pencil, separatorBefore: true },
    ];
  }

  const ROW_ACTIONS: Record<string, (part: Part) => void> = {
    ledger: (part) => actions.onOpenLedger(part),
    in: (part) => actions.onMove(part, 'in'),
    out: (part) => actions.onMove(part, 'out'),
    dispose: (part) => actions.onDispose?.(part),
    edit: (part) => actions.onEdit(part),
  };
</script>

<DataView
  data={{
    title: 'Depósito',
    description: 'As peças de reposição que a TI tem em mãos.',
    noun: ['peça', 'peças'],
    gender: 'feminine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome, categoria, condição ou quem cadastrou' },
    featured: partFeaturedField(view.featuredValue, data.parts),
    panelFields: partPanelFields(view.panelValues),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhuma peça cadastrada',
      description: 'Cadastre a primeira peça para começar a controlar o que entra e o que sai da prateleira.',
    },
  }}
  ui={{ emptyIcon: Package }}
  state={{
    isLoading: viewState.isLoading,
    isRefetching: viewState.isRefetching,
    error: viewState.error,
    isEmpty: viewState.isEmpty,
    isFilteredOut: viewState.isFilteredOut,
    hasFilter: viewState.hasFilter,
  }}
  {actions}
>
  {#snippet headerActions()}
    <ActionButton data={{ label: 'Cadastrar peça' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Cadastrar peça' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet notice()}
    <!-- Truncar calado é mentir sobre o tamanho do depósito. -->
    {#if viewState.isTruncated}
      <p class="text-ink-500 text-xs">
        Vieram {data.fetched} de {data.total} peças. A busca também procura no servidor; use os filtros para chegar
        ao que procura.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleParts as part (part.id)}
      <!-- O cartão de registro do sistema: o card inteiro abre o histórico da peça. Entrada e
           Saída ficam no rodapé (são o dia a dia do depósito); corrigir, no menu. -->
      <ContentCard
        data={{
          label: `Ver o histórico de ${part.name}`,
          title: part.name,
          meta: partCategoryLabel(part.category),
          status: { label: partConditionLabel(part.condition), tone: partConditionTone(part.condition) },
          tags: part.balance === 0 ? [{ label: 'Sem estoque', tone: 'danger' }] : [],
          metrics: [
            {
              key: 'balance',
              label: 'Na prateleira',
              value: String(part.balance),
              tone: part.balance === 0 ? 'danger' : 'success',
            },
          ],
          menu: { label: `Ações de ${part.name}`, items: [{ id: 'edit', label: 'Editar', icon: Pencil }] },
        }}
        ui={{ icon: partCategoryIconOf(part.category), iconTone: partConditionTone(part.condition), slot: 'part-card' }}
        actions={{ onOpen: () => actions.onOpenLedger(part), onMenuSelect: () => actions.onEdit(part) }}
      >
        {#snippet notes()}
          <!-- Os chamados ligados têm link próprio: sobem acima do botão do card. -->
          <div class="relative z-20">
            <TicketStockLinks data={{ links: part.ticketLinks, balance: part.balance, ticketsPath: '/infra/tickets' }} />
          </div>
        {/snippet}
        {#snippet footerActions()}
          <ActionButton
            data={{ label: 'Entrada' }}
            ui={{ variant: 'secondary', size: 'sm' }}
            actions={{ onClick: () => actions.onMove(part, 'in') }}
          />
          <ActionButton
            data={{ label: 'Saída' }}
            ui={{ variant: 'secondary', size: 'sm' }}
            state={{ isDisabled: part.balance === 0 }}
            actions={{ onClick: () => actions.onMove(part, 'out') }}
          />
          {#if actions.onDispose}
            <ActionButton
              data={{ label: 'Descartar' }}
              ui={{ variant: 'secondary', size: 'sm' }}
              state={{ isDisabled: part.balance === 0 }}
              actions={{ onClick: () => actions.onDispose?.(part) }}
            />
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="part-table-desktop">
      <Table class="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Peça</TableHead>
            <TableHead>Categoria</TableHead>
            <TableHead>Condição</TableHead>
            <TableHead>Na prateleira</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleParts as part (part.id)}
            <!-- A linha inteira abre o extrato da peça, como o card. -->
            <TableRow
              class="align-top"
              aria-label={`Ver o histórico de ${part.name}`}
              onOpen={() => actions.onOpenLedger(part)}
            >
              <TableCell style="white-space: normal;">
                <span class="text-ink-900 block max-w-72 font-medium">
                  <TableText data={{ text: part.name }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 block text-xs">Ver o histórico desta peça</span>
                <TicketStockLinks data={{ links: part.ticketLinks, balance: part.balance, ticketsPath: '/infra/tickets' }} />
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: partCategoryLabel(part.category) }} ui={{ className: 'max-w-36' }} />
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: partConditionLabel(part.condition) }}
                  ui={{ tone: partConditionTone(part.condition), size: 'sm' }}
                />
              </TableCell>
              <!-- O número fica na cor do texto (a cor mora no selo): zerado, o selo diz "Sem estoque". -->
              <TableCell class="text-foreground text-base font-semibold tabular-nums">
                <span class="flex items-center gap-2">
                  {part.balance}
                  {#if part.balance === 0}
                    <StatusBadge data={{ label: 'Sem estoque' }} ui={{ tone: 'danger', size: 'sm' }} />
                  {/if}
                </span>
              </TableCell>
              <!-- As ações da linha moram no menu de três pontinhos, na coluna estreita presa à
                   direita. Sem saldo, não há saída. -->
              <TableActionsCell>
                <ActionMenu
                  data={{ label: `Ações de ${part.name}`, items: rowMenuOf(part) }}
                  ui={{ isIconOnly: true }}
                  actions={{ onSelect: (id) => ROW_ACTIONS[id]?.(part) }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Controle de estoque e saldo de prateleira</span>
          <span>{data.parts.length} item(ns)</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>
