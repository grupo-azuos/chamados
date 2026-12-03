<!--
  @component
  A RASTREABILIDADE EM LISTA COLAPSÁVEL (`AzuosTable`) — espelha a hierarquia de vínculos do Mapa
  em formato tabular:
  - Foco em departamento ou pessoa: cada computador é uma linha colapsável que revela responsáveis,
    departamento, chamados, tarefas, estoque e descartes vinculados a ele; vínculos diretos sem
    computador aparecem em grupos colapsáveis por categoria (ex.: "Chamados diretos").
  - Foco em computador: grupos colapsáveis por categoria ("Departamento e responsáveis", "Chamados",
    "Tarefas", "Estoque" e "Descarte").

  Abre recolhida por padrão (com botão "Expandir tudo / Recolher tudo") e expande automaticamente
  quando algum chip de filtro está ativo para exibir os resultados sem clique extra.

  - `data`: `rows` (árvore pronta), `totalCount` (itens únicos), `summaryText` e `resetKey`.
  - `state`: `isAutoExpanded` (expansão automática durante filtros).
  - `actions`: `onOpen` (abre o registro ou muda o foco).
-->
<script lang="ts" module>
  import { type TraceabilityNodeKind } from '@template/shared/schemas/traceability.schema';

  import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    type TraceabilityListItem,
    type TraceabilityTreeChild,
    type TraceabilityTreeRow,
  } from '$lib/utils/traceability-map.util';

  export type AzuosTraceabilityTableProps = {
    data: {
      rows: TraceabilityTreeRow[];
      /** Total de itens únicos no recorte (mantém o rodapé alinhado aos chips e ao modo Cards). */
      totalCount?: number;
      summaryText?: string;
      /** Chave que limpa aberturas manuais ao trocar o foco ou o filtro ativo. */
      resetKey?: string;
    };
    state?: {
      isAutoExpanded?: boolean;
    };
    actions?: {
      onOpen?: (item: TraceabilityListItem) => void;
    };
  };

  export const TRACEABILITY_KIND_BADGE_TONE: Record<TraceabilityNodeKind, StatusBadgeTone> = {
    computer: 'info',
    department: 'neutral',
    person: 'brand',
    ticket: 'danger',
    part: 'warning',
    inventory: 'success',
    disposal: 'neutral',
    task: 'warning',
  };

  /** Texto da coluna "Vínculo" em uma linha principal (relação com o foco + contagem de filhos). */
  export function traceabilityRowRelationText(row: TraceabilityTreeRow): string {
    const count = row.children.length;
    if (row.rowKind === 'group') {
      const countText = `${count} ${count === 1 ? 'item' : 'itens'}`;
      return row.relationLabel ? `${row.relationLabel} · ${countText}` : countText;
    }
    if (count > 0) {
      const countText = `${count} ${count === 1 ? 'vínculo' : 'vínculos'}`;
      return row.relationLabel ? `${row.relationLabel} · ${countText}` : countText;
    }

    return row.relationLabel ? `${row.relationLabel} · Sem vínculos` : 'Sem vínculos';
  }

  /** Texto da coluna "Vínculo" em uma linha filha: relação direta com o item pai. */
  export function traceabilityChildRelationText(child: TraceabilityTreeChild): string | null {
    return child.relationLabel ?? child.item.relations[0] ?? null;
  }

  /** Situação resumida da linha (`Em aberto`, `De antes` ou `Vinculado`). */
  export function traceabilityStatusBadge(flags: { isPending: boolean; isPast: boolean }): {
    label: string;
    tone: StatusBadgeTone;
  } {
    if (flags.isPending) return { label: 'Em aberto', tone: 'danger' };
    if (flags.isPast) return { label: 'De antes', tone: 'neutral' };

    return { label: 'Vinculado', tone: 'success' };
  }

  /** Conta itens únicos presentes nas linhas e filhos (fallback quando `totalCount` não é passado). */
  export function traceabilityTreeItemCount(rows: readonly TraceabilityTreeRow[]): number {
    const ids = rows.flatMap((row) => [
      ...(row.item ? [row.item.id] : []),
      ...row.children.map((child) => child.item.id),
    ]);

    return ids.filter((id, index) => ids.indexOf(id) === index).length;
  }
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
  import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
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
  import { TRACEABILITY_ITEM_LOOK } from '$lib/components/azuos-traceability-map/azuos-traceability-map-item.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';

  let { data, state: tableState, actions }: AzuosTraceabilityTableProps = $props();

  let expandedIds = $state<string[]>([]);
  let collapsedIds = $state<string[]>([]);

  const isAutoExpanded = $derived(Boolean(tableState?.isAutoExpanded));
  const resetSignal = $derived(`${data.resetKey ?? ''}:${isAutoExpanded ? '1' : '0'}`);

  $effect(() => {
    void resetSignal;
    expandedIds = [];
    collapsedIds = [];
  });

  const expandableIds = $derived(
    data.rows.filter((row) => row.children.length > 0).map((row) => row.id),
  );

  function isRowExpanded(id: string): boolean {
    if (isAutoExpanded) return !collapsedIds.includes(id);

    return expandedIds.includes(id);
  }

  function toggleRow(id: string): void {
    if (isAutoExpanded) {
      collapsedIds = collapsedIds.includes(id)
        ? collapsedIds.filter((item) => item !== id)
        : [...collapsedIds, id];
      return;
    }
    expandedIds = expandedIds.includes(id)
      ? expandedIds.filter((item) => item !== id)
      : [...expandedIds, id];
  }

  const allExpanded = $derived(
    expandableIds.length > 0 && expandableIds.every((id) => isRowExpanded(id)),
  );

  function toggleAll(): void {
    if (allExpanded) {
      if (isAutoExpanded) {
        collapsedIds = [...expandableIds];
        return;
      }
      expandedIds = [];
      return;
    }
    if (isAutoExpanded) {
      collapsedIds = [];
      return;
    }
    expandedIds = [...expandableIds];
  }

  const totalCount = $derived(data.totalCount ?? traceabilityTreeItemCount(data.rows));
  const totalLabel = $derived(`${totalCount} ${totalCount === 1 ? 'item' : 'itens'}`);

  function openActionLabel(item: TraceabilityListItem): string {
    if (item.kind === 'person' || item.kind === 'department') {
      return `Focar em ${item.label}`;
    }

    return `Abrir ${item.kindLabel.toLowerCase()} ${item.label}`;
  }

  function rowOpenHandler(row: TraceabilityTreeRow): (() => void) | undefined {
    if (row.children.length > 0) return () => toggleRow(row.id);
    if (row.item?.href && actions?.onOpen) return () => actions.onOpen?.(row.item!);

    return undefined;
  }
</script>

<div class="flex flex-col gap-2">
  {#if expandableIds.length > 0}
    <div class="flex flex-wrap items-center justify-between gap-2">
      <p class="text-muted-foreground text-xs">
        Clique em uma linha para expandir ou recolher os vínculos.
      </p>
      <ActionButton
        data={{ label: allExpanded ? 'Recolher tudo' : 'Expandir tudo' }}
        ui={{ variant: 'ghost', size: 'sm', icon: allExpanded ? ChevronsDownUp : ChevronsUpDown }}
        actions={{ onClick: toggleAll }}
      />
    </div>
  {/if}

  <Table class="min-w-full" aria-label="Lista de rastreabilidade">
    <TableHeader>
      <TableRow>
        <TableHead>Item</TableHead>
        <TableHead>Tipo</TableHead>
        <TableHead>Vínculo</TableHead>
        <TableHead>Situação</TableHead>
        <TableActionsHead />
      </TableRow>
    </TableHeader>
    <TableBody>
      {#each data.rows as row (row.id)}
        {@const look = TRACEABILITY_ITEM_LOOK[row.kind]}
        {@const Icon = look.icon}
        {@const status = traceabilityStatusBadge(row)}
        {@const hasChildren = row.children.length > 0}
        {@const expanded = hasChildren && isRowExpanded(row.id)}
        <TableRow
          data-slot="traceability-tree-row"
          data-row-id={row.id}
          data-expanded={expanded ? 'true' : undefined}
          class={cn(row.isPast && 'opacity-70')}
          onOpen={rowOpenHandler(row)}
        >
          <TableCell>
            <div class="flex min-w-0 items-center gap-2">
              {#if hasChildren}
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={expanded
                    ? `Recolher vínculos de ${row.label}`
                    : `Expandir vínculos de ${row.label}`}
                  onclick={() => toggleRow(row.id)}
                  class="control-icon-sm rounded-control text-muted-foreground hover:bg-hover-veil hover:text-foreground focus-visible:ring-ring/50 inline-flex shrink-0 cursor-pointer items-center justify-center transition-colors focus-visible:ring-3 focus-visible:outline-none"
                >
                  <ChevronRight
                    aria-hidden="true"
                    class={cn(
                      'size-4 motion-safe:transition-transform motion-safe:duration-200',
                      expanded && 'rotate-90',
                    )}
                  />
                </button>
              {:else}
                <span aria-hidden="true" class="control-icon-sm inline-block shrink-0"></span>
              {/if}
              <span
                aria-hidden="true"
                class={cn(
                  'rounded-icon inline-flex size-7 shrink-0 items-center justify-center',
                  cardToneClasses(look.tone).dot,
                )}
              >
                <Icon class="size-3.5" />
              </span>
              <div class="flex min-w-0 flex-col">
                {#if row.item?.href}
                  <a
                    href={row.item.href}
                    data-sveltekit-noscroll
                    data-sveltekit-keepfocus
                    aria-label={`${row.item.kindLabel}: ${row.item.label}`}
                    class="text-foreground hover:text-primary focus-visible:ring-ring/50 rounded-control block max-w-72 font-medium hover:underline focus-visible:ring-3 focus-visible:outline-none"
                  >
                    <TableText data={{ text: row.label }} ui={{ className: 'max-w-72' }} />
                  </a>
                {:else}
                  <span class="text-foreground block max-w-72 font-medium">
                    <TableText data={{ text: row.label }} ui={{ className: 'max-w-72' }} />
                  </span>
                {/if}
                {#if row.sublabel}
                  <span class="text-muted-foreground max-w-72 truncate text-xs">
                    {row.sublabel}
                  </span>
                {/if}
              </div>
            </div>
          </TableCell>
          <TableCell>
            <StatusBadge
              data={{ label: row.kindLabel }}
              ui={{ tone: TRACEABILITY_KIND_BADGE_TONE[row.kind], icon: Icon, size: 'sm' }}
            />
          </TableCell>
          <TableCell>
            <TableText
              data={{ text: traceabilityRowRelationText(row) }}
              ui={{ className: 'max-w-60' }}
            />
          </TableCell>
          <TableCell>
            <StatusBadge data={{ label: status.label }} ui={{ tone: status.tone, size: 'sm' }} />
          </TableCell>
          <TableActionsCell>
            {#if row.item?.href && actions?.onOpen}
              <ActionButton
                data={{ label: openActionLabel(row.item) }}
                ui={{ variant: 'ghost', size: 'sm', icon: ArrowUpRight, isIconOnly: true }}
                actions={{ onClick: () => actions.onOpen?.(row.item!) }}
              />
            {/if}
          </TableActionsCell>
        </TableRow>

        {#if expanded}
          {#each row.children as child (child.key)}
            {@const childItem = child.item}
            {@const childLook = TRACEABILITY_ITEM_LOOK[childItem.kind]}
            {@const ChildIcon = childLook.icon}
            {@const isChildPast = childItem.isPast || child.isPastEdge}
            {@const childStatus = traceabilityStatusBadge({
              isPending: childItem.isPending || child.isPendingEdge,
              isPast: isChildPast,
            })}
            <TableRow
              data-slot="traceability-tree-child"
              data-parent-id={row.id}
              class={cn(
                'bg-muted/30 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-150',
                isChildPast && 'opacity-70',
              )}
              onOpen={childItem.href && actions?.onOpen
                ? () => actions.onOpen?.(childItem)
                : undefined}
            >
              <TableCell>
                <div class="border-border ml-4 flex min-w-0 items-center gap-2.5 border-l-2 pl-5">
                  {#if childItem.kind === 'person'}
                    <PersonAvatar
                      name={childItem.label}
                      avatarUrl={childItem.avatarUrl}
                      personId={childItem.personId}
                      ui={{ size: 'sm' }}
                    />
                  {:else}
                    <span
                      aria-hidden="true"
                      class={cn(
                        'rounded-icon inline-flex size-7 shrink-0 items-center justify-center',
                        cardToneClasses(childLook.tone).dot,
                      )}
                    >
                      <ChildIcon class="size-3.5" />
                    </span>
                  {/if}
                  <div class="flex min-w-0 flex-col">
                    {#if childItem.href}
                      <a
                        href={childItem.href}
                        data-sveltekit-noscroll
                        data-sveltekit-keepfocus
                        aria-label={`${childItem.kindLabel}: ${childItem.label}`}
                        class="text-foreground hover:text-primary focus-visible:ring-ring/50 rounded-control block max-w-64 font-medium hover:underline focus-visible:ring-3 focus-visible:outline-none"
                      >
                        <TableText
                          data={{ text: childItem.label }}
                          ui={{ className: 'max-w-64' }}
                        />
                      </a>
                    {:else}
                      <span class="text-foreground block max-w-64 font-medium">
                        <TableText
                          data={{ text: childItem.label }}
                          ui={{ className: 'max-w-64' }}
                        />
                      </span>
                    {/if}
                    {#if childItem.sublabel}
                      <span class="text-muted-foreground max-w-64 truncate text-xs">
                        {childItem.sublabel}
                      </span>
                    {/if}
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: childItem.kindLabel }}
                  ui={{
                    tone: TRACEABILITY_KIND_BADGE_TONE[childItem.kind],
                    icon: ChildIcon,
                    size: 'sm',
                  }}
                />
              </TableCell>
              <TableCell>
                <TableText
                  data={{ text: traceabilityChildRelationText(child) }}
                  ui={{ className: 'max-w-56' }}
                />
              </TableCell>
              <TableCell>
                <StatusBadge
                  data={{ label: childStatus.label }}
                  ui={{ tone: childStatus.tone, size: 'sm' }}
                />
              </TableCell>
              <TableActionsCell>
                {#if childItem.href && actions?.onOpen}
                  <ActionButton
                    data={{ label: openActionLabel(childItem) }}
                    ui={{ variant: 'ghost', size: 'sm', icon: ArrowUpRight, isIconOnly: true }}
                    actions={{ onClick: () => actions.onOpen?.(childItem) }}
                  />
                {/if}
              </TableActionsCell>
            </TableRow>
          {/each}
        {/if}
      {/each}
    </TableBody>
    {#snippet footer()}
      <span>{data.summaryText || 'Itens vinculados'}</span>
      <span>{totalLabel}</span>
    {/snippet}
  </Table>
</div>
