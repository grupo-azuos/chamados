<!--
  @component
  O DESCARTE (Infraestrutura): computadores do inventário, peças baixadas do depósito (direto ou
  via chamado) e itens livres que saíram de uso, na TELA DE DADOS do grupo (`AzuosDataView`).

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import {
    DISPOSAL_ORIGINS,
    disposalOriginLabel,
    disposalOriginTone,
    disposalTypeLabel,
    disposalTypeTone,
  } from '@template/shared/domain/disposal.util';
  import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type DisposalListView } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosDisposalListViewProps = {
    data: {
      entries: DisposalEntry[];
      visibleEntries: DisposalEntry[];
      departments: string[];
      responsibles: { id: string; name: string; photo: null }[];
      view: DisposalListView;
      restoring: DisposalEntry | null;
    };
    state: DataViewListState & {
      isRestoring?: boolean;
      error: string | null;
      actionError?: string | null;
      canRegister?: boolean;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onOpenEntry: (entry: DisposalEntry) => void;
      onOpenComputer: (computerId: number) => void;
      onOpenTicket: (ticketId: number) => void;
      onOpenParts: () => void;
      onEdit?: (entry: DisposalEntry) => void;
      onAskRestore: (entry: DisposalEntry) => void;
      onCancelRestore: () => void;
      onConfirmRestore: () => void;
      onRegister?: () => void;
    };
  };

  /** A origem em destaque ao lado da busca: Inventário, Depósito ou Item livre. */
  export function disposalOriginField(value: string): FilterPanelField {
    return {
      key: 'origin',
      label: 'Origem',
      control: 'select',
      ariaLabel: 'Filtrar por origem',
      allLabel: 'Todas as origens',
      value,
      options: DISPOSAL_ORIGINS.map((origin) => ({ value: origin, label: disposalOriginLabel(origin) })),
    };
  }

  /** O painel "Filtros": departamento, responsável e data do descarte. */
  export function disposalPanelFields(
    values: Record<string, string>,
    departments: string[],
    responsibles: { id: string; name: string; photo: null }[],
  ): FilterPanelField[] {
    return [
      {
        key: 'department',
        label: 'Departamento',
        control: 'select',
        ariaLabel: 'Filtrar por departamento',
        allLabel: 'Todos os departamentos',
        value: values.department ?? '',
        options: departments.map((department) => ({ value: department, label: department })),
        searchPlaceholder: 'Buscar departamento…',
      },
      {
        key: 'responsible',
        label: 'Responsável',
        control: 'person',
        ariaLabel: 'Filtrar por responsável',
        allLabel: 'Todos os responsáveis',
        value: values.responsible ?? '',
        options: [],
        people: responsibles,
      },
      {
        key: 'disposedIn',
        label: 'Saiu em',
        control: 'select',
        ariaLabel: 'Filtrar por data do descarte',
        allLabel: 'Qualquer data',
        value: values.disposedIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }

  function revertLabelOf(entry: DisposalEntry): string {
    if (entry.origin === 'computer') return 'Voltar ao inventário';
    if (entry.origin === 'part') return 'Estornar para o depósito';

    return 'Remover do descarte';
  }

  function revertDialogCopyOf(entry: DisposalEntry | null): {
    title: string;
    description: string;
    confirmLabel: string;
    confirmingLabel: string;
  } {
    if (!entry) {
      return { title: '', description: '', confirmLabel: 'Confirmar', confirmingLabel: 'Aguarde…' };
    }
    if (entry.origin === 'computer') {
      return {
        title: 'Devolver esta máquina ao inventário?',
        description: `${entry.name} volta para as listas do dia a dia, e o motivo do descarte é apagado. O histórico dela continua inteiro.`,
        confirmLabel: 'Voltar ao inventário',
        confirmingLabel: 'Devolvendo…',
      };
    }
    if (entry.origin === 'part') {
      return {
        title: 'Estornar esta peça para o depósito?',
        description: `${entry.quantity} un. de ${entry.name} voltam para o saldo do depósito e o extrato é recalculado.`,
        confirmLabel: 'Estornar para o depósito',
        confirmingLabel: 'Estornando…',
      };
    }

    return {
      title: 'Remover este item do descarte?',
      description: `${entry.name} sai da lista de descarte, sem apagar o histórico de auditoria.`,
      confirmLabel: 'Remover do descarte',
      confirmingLabel: 'Removendo…',
    };
  }
</script>

<script lang="ts">
  import Box from '@lucide/svelte/icons/box';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import Clock from '@lucide/svelte/icons/clock';
  import Eye from '@lucide/svelte/icons/eye';
  import Link2 from '@lucide/svelte/icons/link-2';
  import MonitorOff from '@lucide/svelte/icons/monitor-off';
  import Package from '@lucide/svelte/icons/package';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Recycle from '@lucide/svelte/icons/recycle';
  import Ticket from '@lucide/svelte/icons/ticket';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Wrench from '@lucide/svelte/icons/wrench';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu, { type AzuosActionMenuProps } from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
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
  import { formatDate } from '$lib/utils/format-date';

  let { data, state: viewState, actions }: AzuosDisposalListViewProps = $props();

  const view = $derived(data.view);
  const revertCopy = $derived(revertDialogCopyOf(data.restoring));

  const summaryCards = $derived([
    { key: 'defect', label: 'Com defeito', value: view.cardCounts.defect ?? 0, hint: 'ainda rendem peça ou conserto', icon: Wrench, tone: 'warning' as const },
    { key: 'scrap', label: 'Lixo', value: view.cardCounts.scrap ?? 0, hint: 'não servem mais', icon: Recycle, tone: 'neutral' as const },
    { key: 'month', label: 'Saíram no mês', value: view.cardCounts.month ?? 0, icon: CalendarClock, tone: 'brand' as const },
    { key: 'with-ticket', label: 'Com chamado', value: view.cardCounts['with-ticket'] ?? 0, icon: Ticket, tone: 'brand' as const },
  ]);

  const indicators = $derived([
    { key: 'origin-computer', label: 'Inventário', count: view.indicatorCounts['origin-computer'] ?? 0, tone: 'blue' as const, icon: MonitorOff },
    { key: 'origin-part', label: 'Depósito', count: view.indicatorCounts['origin-part'] ?? 0, tone: 'warning' as const, icon: Package },
    { key: 'origin-manual', label: 'Item livre', count: view.indicatorCounts['origin-manual'] ?? 0, tone: 'slate' as const, icon: Box },
  ]);

  function iconOf(entry: DisposalEntry) {
    if (entry.origin === 'computer') return MonitorOff;
    if (entry.origin === 'part') return Package;

    return Box;
  }

  function openLabelOf(entry: DisposalEntry): string | undefined {
    if (entry.origin === 'computer') return 'Ver ficha';
    if (entry.ticketId) return `Ver ${entry.ticketProtocol}`;
    if (entry.origin === 'part') return 'Ver depósito';

    return entry.computerId ? 'Ver máquina' : undefined;
  }

  function metaOf(entry: DisposalEntry): string | null {
    const parts = [
      entry.department,
      entry.origin !== 'computer' && entry.computerLabel ? `Máquina: ${entry.computerLabel}` : null,
      entry.origin === 'manual' && entry.partName ? `Depósito: ${entry.partName}` : null,
    ].filter(Boolean);

    return parts.length > 0 ? parts.join(' · ') : null;
  }

  function tagsOf(entry: DisposalEntry) {
    const tags: { label: string; tone?: 'brand' | 'warning' | 'neutral' }[] = [
      { label: disposalOriginLabel(entry.origin), tone: disposalOriginTone(entry.origin) },
    ];
    if (entry.quantity > 1) tags.push({ label: `${entry.quantity} un.`, tone: 'neutral' });
    if (entry.ticketProtocol) tags.push({ label: entry.ticketProtocol, tone: 'brand' });

    return tags;
  }

  function canEditManual(entry: DisposalEntry): boolean {
    return entry.origin === 'manual' && viewState.canRegister !== false && Boolean(actions.onEdit);
  }

  function canRevertEntry(entry: DisposalEntry): boolean {
    return entry.canRevert && viewState.canRegister !== false;
  }

  function menuItemsOf(entry: DisposalEntry): AzuosActionMenuProps['data']['items'] {
    const items: AzuosActionMenuProps['data']['items'] = [];
    if (entry.origin === 'computer' || entry.computerId) {
      items.push({ id: 'computer', label: 'Ver ficha da máquina', icon: Eye });
    }
    if (entry.origin === 'part' || entry.partId) {
      items.push({ id: 'parts', label: 'Ver no depósito', icon: Package });
    }
    if (entry.ticketId) {
      items.push({ id: 'ticket', label: `Abrir ${entry.ticketProtocol}`, icon: Link2 });
    }
    if (canEditManual(entry)) {
      items.push({ id: 'edit', label: 'Editar', icon: Pencil, separatorBefore: items.length > 0 });
    }
    if (canRevertEntry(entry)) {
      items.push({
        id: 'revert',
        label: revertLabelOf(entry),
        icon: Undo2,
        separatorBefore: items.length > 0 && !canEditManual(entry),
      });
    }

    return items;
  }

  function handleMenu(entry: DisposalEntry, id: string): void {
    if (id === 'edit') return actions.onEdit?.(entry);
    if (id === 'revert') return actions.onAskRestore(entry);
    if (id === 'ticket' && entry.ticketId) return actions.onOpenTicket(entry.ticketId);
    if (id === 'parts') return actions.onOpenParts();
    if (id === 'computer' && entry.computerId) return actions.onOpenComputer(entry.computerId);
    actions.onOpenEntry(entry);
  }
</script>

<DataView
  data={{
    title: 'Descarte',
    description: 'Computadores, peças do depósito e itens avulsos que saíram de uso, e o motivo de cada um.',
    noun: ['item', 'itens'],
    gender: 'masculine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome, origem, chamado, máquina, responsável ou motivo' },
    featured: disposalOriginField(view.featuredValue),
    panelFields: disposalPanelFields(view.panelValues, data.departments, data.responsibles),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum item descartado',
      description:
        'Cadastre um descarte vindo do inventário, do depósito ou como item livre — ou baixe um item como descarte em um chamado.',
    },
  }}
  ui={{ emptyIcon: Trash2 }}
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
    {#if viewState.canRegister}
      <ActionButton data={{ label: 'Cadastrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
    {/if}
  {/snippet}
  {#snippet emptyAction()}
    {#if viewState.canRegister}
      <ActionButton data={{ label: 'Cadastrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
    {/if}
  {/snippet}
  {#snippet notice()}
    {#if viewState.actionError}
      <ErrorState data={{ title: 'Não consegui estornar o descarte', message: viewState.actionError }} />
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleEntries as entry (entry.key)}
      {@const menuItems = menuItemsOf(entry)}
      <ContentCard
        data={{
          label: `Ver detalhes de ${entry.name}`,
          title: entry.name,
          code: entry.code,
          meta: metaOf(entry),
          tags: tagsOf(entry),
          status: { label: disposalTypeLabel(entry.type), tone: disposalTypeTone(entry.type) },
          footer: { title: `Saiu em ${formatDate(entry.disposedAt)}` },
          openLabel: openLabelOf(entry),
          menu: menuItems.length > 0 ? { label: `Ações de ${entry.name}`, items: menuItems } : undefined,
        }}
        ui={{
          icon: iconOf(entry),
          iconTone: disposalTypeTone(entry.type),
          footerIcon: Clock,
          slot: 'disposal-card',
        }}
        actions={{
          onOpen: openLabelOf(entry) ? () => actions.onOpenEntry(entry) : undefined,
          onMenuSelect: (id) => handleMenu(entry, id),
        }}
      >
        {#snippet notes()}
          <span class="text-muted-foreground text-xs">Motivo</span>
          <p class="text-ink-700 line-clamp-3 text-xs break-words" title={entry.reason ?? undefined}>
            {entry.reason ?? '—'}
          </p>
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="disposal-table-desktop">
      <Table class="min-w-[820px]">
        <TableHeader>
          <TableRow>
            <TableHead>Item</TableHead>
            <TableHead>Origem</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Vínculos</TableHead>
            <TableHead>Saiu em</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleEntries as entry (entry.key)}
            {@const menuItems = menuItemsOf(entry)}
            <TableRow
              class="align-top"
              aria-label={`Ver detalhes de ${entry.name}`}
              onOpen={openLabelOf(entry) ? () => actions.onOpenEntry(entry) : undefined}
            >
              <TableCell>
                <span class="text-ink-900 block font-medium">
                  <TableText data={{ text: entry.quantity > 1 ? `${entry.name} (${entry.quantity} un.)` : entry.name }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 block text-xs">
                  <TableText
                    data={{ text: [entry.code, entry.department].filter(Boolean).join(' · ') || null, empty: '' }}
                    ui={{ className: 'max-w-72' }}
                  />
                </span>
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: disposalOriginLabel(entry.origin) }}
                  ui={{ tone: disposalOriginTone(entry.origin), size: 'sm' }}
                />
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: disposalTypeLabel(entry.type) }}
                  ui={{ tone: disposalTypeTone(entry.type), size: 'sm' }}
                />
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: entry.reason, empty: '—' }} ui={{ className: 'max-w-72' }} />
              </TableCell>
              <TableCell class="text-ink-700 text-xs">
                <TableText
                  data={{
                    text: [
                      entry.ticketProtocol,
                      entry.origin !== 'computer' ? entry.computerLabel : null,
                      entry.origin === 'manual' ? entry.partName : null,
                    ]
                      .filter(Boolean)
                      .join(' · ') || null,
                    empty: '—',
                  }}
                  ui={{ className: 'max-w-52' }}
                />
              </TableCell>
              <TableCell class="text-ink-500 text-xs whitespace-nowrap">{formatDate(entry.disposedAt)}</TableCell>
              <TableActionsCell>
                {#if menuItems.length > 0}
                  <ActionMenu
                    data={{ label: `Ações de ${entry.name}`, items: menuItems }}
                    ui={{ isIconOnly: true }}
                    actions={{ onSelect: (id) => handleMenu(entry, id) }}
                  />
                {/if}
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Itens descartados da Infraestrutura</span>
          <span>{data.entries.length} registro(s)</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>

<ConfirmDialog
  data={revertCopy}
  state={{ isOpen: data.restoring !== null, isConfirming: viewState.isRestoring, error: viewState.actionError }}
  actions={{ onConfirm: actions.onConfirmRestore, onCancel: actions.onCancelRestore }}
/>
