<!--
  @component
  A RASTREABILIDADE EM LISTA (`AzuosTable`) — a visão tabular dos itens vinculados ao ponto de
  partida escolhido (máquinas, pessoas, departamentos, chamados, estoque, descartes e tarefas).

  Cada linha mostra o item com ícone/avatar e detalhe, o tipo, o vínculo (a que máquina ou pessoa
  está ligado e por qual relação) e a situação (`Em aberto`, `De antes` ou `Vinculado`). Clicar na
  linha inteira ou no link abre o mesmo diálogo (ou muda o ponto de partida) do modo Mapa.

  - `data`: `items` (itens já filtrados e ordenados) e `summaryText` (resumo no rodapé).
  - `actions`: `onOpen` (quando a linha ou o botão de abrir é acionado).
-->
<script lang="ts" module>
  import { type TraceabilityNodeKind } from '@template/shared/schemas/traceability.schema';

  import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { type TraceabilityListItem } from '$lib/utils/traceability-map.util';

  export type AzuosTraceabilityTableProps = {
    data: {
      items: TraceabilityListItem[];
      summaryText?: string;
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

  /** Texto curto da coluna "Vínculo": a quem o item está ligado e por qual relação. */
  export function traceabilityConnectionText(item: TraceabilityListItem): string | null {
    const targets = item.connectedTo.slice(0, 2).join(', ');
    const relation = item.relations[0] ?? '';
    if (targets && relation) return `${targets} · ${relation}`;
    if (targets) return targets;

    return relation || null;
  }

  /** Situação resumida da linha (`Em aberto`, `De antes` ou `Vinculado`). */
  export function traceabilityItemStatus(item: TraceabilityListItem): {
    label: string;
    tone: StatusBadgeTone;
  } {
    if (item.isPending) return { label: 'Em aberto', tone: 'danger' };
    if (item.isPast) return { label: 'De antes', tone: 'neutral' };

    return { label: 'Vinculado', tone: 'success' };
  }
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';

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

  let { data, actions }: AzuosTraceabilityTableProps = $props();

  const totalLabel = $derived(
    `${data.items.length} ${data.items.length === 1 ? 'item' : 'itens'}`,
  );

  function openActionLabel(item: TraceabilityListItem): string {
    if (item.kind === 'person' || item.kind === 'department') {
      return `Focar em ${item.label}`;
    }

    return `Abrir ${item.kindLabel.toLowerCase()} ${item.label}`;
  }
</script>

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
    {#each data.items as item (item.id)}
      {@const look = TRACEABILITY_ITEM_LOOK[item.kind]}
      {@const Icon = look.icon}
      {@const status = traceabilityItemStatus(item)}
      {@const connection = traceabilityConnectionText(item)}
      <TableRow
        class={cn(item.isPast && 'opacity-70')}
        onOpen={item.href && actions?.onOpen ? () => actions.onOpen?.(item) : undefined}
      >
        <TableCell>
          <div class="flex min-w-0 items-center gap-2.5">
            {#if item.kind === 'person'}
              <PersonAvatar
                name={item.label}
                avatarUrl={item.avatarUrl}
                personId={item.personId}
                ui={{ size: 'sm' }}
              />
            {:else}
              <span
                aria-hidden="true"
                class={cn(
                  'rounded-icon inline-flex size-7 shrink-0 items-center justify-center',
                  cardToneClasses(look.tone).dot,
                )}
              >
                <Icon class="size-3.5" />
              </span>
            {/if}
            <div class="flex min-w-0 flex-col">
              {#if item.href}
                <a
                  href={item.href}
                  data-sveltekit-noscroll
                  data-sveltekit-keepfocus
                  aria-label={`${item.kindLabel}: ${item.label}`}
                  class="text-foreground hover:text-primary focus-visible:ring-ring/50 rounded-control block max-w-72 font-medium hover:underline focus-visible:ring-3 focus-visible:outline-none"
                >
                  <TableText data={{ text: item.label }} ui={{ className: 'max-w-72' }} />
                </a>
              {:else}
                <span class="text-foreground block max-w-72 font-medium">
                  <TableText data={{ text: item.label }} ui={{ className: 'max-w-72' }} />
                </span>
              {/if}
              {#if item.sublabel}
                <span class="text-muted-foreground max-w-72 truncate text-xs">
                  {item.sublabel}
                </span>
              {/if}
            </div>
          </div>
        </TableCell>
        <TableCell>
          <StatusBadge
            data={{ label: item.kindLabel }}
            ui={{ tone: TRACEABILITY_KIND_BADGE_TONE[item.kind], icon: Icon, size: 'sm' }}
          />
        </TableCell>
        <TableCell>
          <TableText data={{ text: connection }} ui={{ className: 'max-w-56' }} />
        </TableCell>
        <TableCell>
          <StatusBadge data={{ label: status.label }} ui={{ tone: status.tone, size: 'sm' }} />
        </TableCell>
        <TableActionsCell>
          {#if item.href && actions?.onOpen}
            <ActionButton
              data={{ label: openActionLabel(item) }}
              ui={{ variant: 'ghost', size: 'sm', icon: ArrowUpRight, isIconOnly: true }}
              actions={{ onClick: () => actions.onOpen?.(item) }}
            />
          {/if}
        </TableActionsCell>
      </TableRow>
    {/each}
  </TableBody>
  {#snippet footer()}
    <span>{data.summaryText || 'Itens vinculados'}</span>
    <span>{totalLabel}</span>
  {/snippet}
</Table>
