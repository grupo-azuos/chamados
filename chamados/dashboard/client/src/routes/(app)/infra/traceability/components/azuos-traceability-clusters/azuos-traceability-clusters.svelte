<!--
  @component
  A RASTREABILIDADE EM CLUSTERS (`AzuosContentCard` + `AzuosExpandableScreen`) — no mesmo padrão
  visual dos Clusters do Mapa de Projetos: cada card representa uma linkagem (uma máquina com seus
  responsáveis, chamados, tarefas, estoque e descartes; ou um grupo de vínculos diretos como
  "Chamados diretos").

  Cada cluster mostra uma prévia compacta (até `TRACEABILITY_CLUSTER_PREVIEW_LIMIT` vínculos) e
  abre a linkagem completa em tela cheia (`AzuosExpandableScreen`) com busca e filtro por situação.
  Clicar em qualquer vínculo abre o mesmo diálogo (ou muda o foco) dos modos Lista e Mapa.

  - `data`: `rows` (árvore de linkagens), `totalCount` (itens únicos), `summaryText` e `resetKey`.
  - `actions`: `onOpen` (abre o registro ou muda o ponto de partida).
-->
<script lang="ts" module>
  import { matchesAdvancedSearch } from '@template/shared/domain/advanced-search.util';

  import { type StatusBadgeTone } from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    type TraceabilityListItem,
    type TraceabilityTreeChild,
    type TraceabilityTreeRow,
  } from '$lib/utils/traceability-map.util';

  /** Quantos vínculos cada cluster mostra na grade antes de pedir "Expandir cluster". */
  export const TRACEABILITY_CLUSTER_PREVIEW_LIMIT = 5;

  export type TraceabilityClusterStatusFilter = 'all' | 'pending' | 'done';

  export const TRACEABILITY_CLUSTER_STATUS_OPTIONS: {
    value: TraceabilityClusterStatusFilter;
    label: string;
  }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'pending', label: 'Em aberto' },
    { value: 'done', label: 'Vinculados' },
  ];

  export type AzuosTraceabilityClustersProps = {
    data: {
      rows: TraceabilityTreeRow[];
      /** Total de itens únicos no recorte (mantém o rodapé alinhado aos chips e à Lista). */
      totalCount?: number;
      summaryText?: string;
      /** Chave que fecha um cluster expandido quando muda o foco ou os chips de filtro. */
      resetKey?: string;
    };
    actions?: {
      onOpen?: (item: TraceabilityListItem) => void;
    };
  };

  /** Linha de apoio do cabeçalho do cluster: detalhe do item e relação com o foco. */
  export function traceabilityClusterMeta(row: TraceabilityTreeRow): string | null {
    return [row.sublabel, row.relationLabel].filter(Boolean).join(' · ') || null;
  }

  /** Resumo exibido no rodapé do cluster ("Mostrando 5 de 16 vínculos", "3 vínculos"…). */
  export function traceabilityClusterPreviewSummary(shown: number, total: number): string {
    if (total === 0) return 'Sem vínculos';
    if (total > shown) return `Mostrando ${shown} de ${total} vínculos`;

    return `${total} ${total === 1 ? 'vínculo' : 'vínculos'}`;
  }

  /** Rótulo do botão que abre o cluster inteiro em tela cheia. */
  export function traceabilityClusterExpandLabel(total: number): string {
    const remaining = total - TRACEABILITY_CLUSTER_PREVIEW_LIMIT;
    if (remaining > 0) return `Expandir cluster (+${remaining})`;

    return 'Expandir cluster';
  }

  /** Situação resumida do cluster ou de um vínculo (`Em aberto`, `De antes` ou `Vinculado`). */
  export function traceabilityClusterStatus(flags: { isPending: boolean; isPast: boolean }): {
    label: string;
    tone: StatusBadgeTone;
  } {
    if (flags.isPending) return { label: 'Em aberto', tone: 'danger' };
    if (flags.isPast) return { label: 'De antes', tone: 'neutral' };

    return { label: 'Vinculado', tone: 'success' };
  }

  /** Filtra um item dentro do cluster expandido por situação. */
  export function matchesClusterStatus(
    child: TraceabilityTreeChild,
    filter: TraceabilityClusterStatusFilter,
  ): boolean {
    if (filter === 'all') return true;
    const isPending = child.item.isPending || child.isPendingEdge;

    return filter === 'pending' ? isPending : !isPending;
  }

  /** Filtra um item dentro do cluster expandido pelo termo buscado. */
  export function matchesClusterSearch(child: TraceabilityTreeChild, query: string): boolean {
    if (!query.trim()) return true;

    return matchesAdvancedSearch(
      [
        child.item.label,
        child.item.sublabel ?? '',
        child.item.kindLabel,
        child.relationLabel ?? '',
      ],
      query,
    );
  }

  /** Conta itens únicos presentes nos clusters e filhos (fallback quando `totalCount` não vem). */
  export function traceabilityClusterItemCount(rows: readonly TraceabilityTreeRow[]): number {
    const ids = rows.flatMap((row) => [
      ...(row.item ? [row.item.id] : []),
      ...row.children.map((child) => child.item.id),
    ]);

    return ids.filter((id, index) => ids.indexOf(id) === index).length;
  }
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import ExpandableScreen from '$lib/components/azuos-expandable-screen/azuos-expandable-screen.svelte';
  import InputGroup from '$lib/components/azuos-input-group/azuos-input-group.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { TRACEABILITY_ITEM_LOOK } from '$lib/components/azuos-traceability-map/azuos-traceability-map-item.svelte';
  import { cardToneClasses } from '$lib/utils/card-tone.util';
  import { cn } from '$lib/utils/cn';

  let { data, actions }: AzuosTraceabilityClustersProps = $props();

  let expandedClusterId = $state<string | null>(null);
  let detailSearch = $state('');
  let detailStatus = $state<TraceabilityClusterStatusFilter>('all');

  const resetSignal = $derived(data.resetKey ?? '');

  $effect(() => {
    void resetSignal;
    expandedClusterId = null;
    detailSearch = '';
    detailStatus = 'all';
  });

  const expandedCluster = $derived(
    expandedClusterId !== null
      ? (data.rows.find((row) => row.id === expandedClusterId) ?? null)
      : null,
  );

  const visibleDetailChildren = $derived.by(() => {
    if (!expandedCluster) return [];

    return expandedCluster.children.filter(
      (child) => matchesClusterStatus(child, detailStatus) && matchesClusterSearch(child, detailSearch),
    );
  });

  const totalCount = $derived(data.totalCount ?? traceabilityClusterItemCount(data.rows));
  const totalLabel = $derived(`${totalCount} ${totalCount === 1 ? 'item' : 'itens'}`);

  function openActionLabel(item: TraceabilityListItem): string {
    if (item.kind === 'person' || item.kind === 'department') {
      return `Focar em ${item.label}`;
    }

    return `Abrir ${item.kindLabel.toLowerCase()} ${item.label}`;
  }

  function openCluster(id: string): void {
    expandedClusterId = id;
    detailSearch = '';
    detailStatus = 'all';
  }

  function closeCluster(): void {
    expandedClusterId = null;
  }

  function handleOpenItem(item: TraceabilityListItem): void {
    expandedClusterId = null;
    actions?.onOpen?.(item);
  }
</script>

{#snippet childContent(child: TraceabilityTreeChild)}
  {@const childItem = child.item}
  {@const childLook = TRACEABILITY_ITEM_LOOK[childItem.kind]}
  {@const ChildIcon = childLook.icon}
  {@const relation = child.relationLabel ?? childItem.relations[0] ?? null}
  {@const childStatus = traceabilityClusterStatus({
    isPending: childItem.isPending || child.isPendingEdge,
    isPast: childItem.isPast || child.isPastEdge,
  })}
  <span class="flex min-w-0 flex-1 items-center gap-2.5">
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
    <span class="flex min-w-0 flex-1 flex-col">
      <span class="text-foreground truncate text-sm font-medium">{childItem.label}</span>
      <span class="text-muted-foreground flex flex-wrap items-center gap-1.5 text-xs">
        <span>{childItem.kindLabel}</span>
        {#if relation}
          <span aria-hidden="true">·</span>
          <span>{relation}</span>
        {/if}
        {#if childItem.sublabel}
          <span aria-hidden="true">·</span>
          <span class="truncate">{childItem.sublabel}</span>
        {/if}
      </span>
    </span>
  </span>
  <span class="flex shrink-0 items-center gap-1.5">
    <StatusBadge data={{ label: childStatus.label }} ui={{ tone: childStatus.tone, size: 'sm' }} />
    {#if childItem.href && actions?.onOpen}
      <ArrowUpRight class="text-muted-foreground size-3.5 shrink-0" aria-hidden="true" />
    {/if}
  </span>
{/snippet}

{#snippet childRow(child: TraceabilityTreeChild)}
  {@const childItem = child.item}
  {#if childItem.href && actions?.onOpen}
    <button
      type="button"
      aria-label={`${childItem.kindLabel}: ${childItem.label}`}
      onclick={() => handleOpenItem(childItem)}
      class="rounded-control hover:bg-hover-veil focus-visible:ring-ring/50 flex min-h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-3 px-2.5 py-2 text-left transition-colors focus-visible:ring-3 focus-visible:outline-none"
    >
      {@render childContent(child)}
    </button>
  {:else}
    <div class="rounded-control flex min-h-11 w-full min-w-0 items-center justify-between gap-3 px-2.5 py-2 text-left">
      {@render childContent(child)}
    </div>
  {/if}
{/snippet}

<div class="flex flex-col gap-3">
  <div
    class="grid grid-cols-1 items-stretch gap-4 pb-2 xl:grid-cols-2"
    data-slot="traceability-clusters"
    role="region"
    aria-label="Clusters de rastreabilidade"
  >
    {#each data.rows as row (row.id)}
      {@const look = TRACEABILITY_ITEM_LOOK[row.kind]}
      {@const Icon = look.icon}
      {@const status = traceabilityClusterStatus(row)}
      {@const previewChildren = row.children.slice(0, TRACEABILITY_CLUSTER_PREVIEW_LIMIT)}
      <ContentCard
        data={{
          label: `${row.kindLabel}: ${row.label}`,
          title: row.label,
          meta: traceabilityClusterMeta(row),
          footer: {
            title: traceabilityClusterPreviewSummary(previewChildren.length, row.children.length),
            subtitle: status.label,
          },
        }}
        ui={{
          icon: Icon,
          iconTone: look.tone,
          className: 'h-full min-w-0',
          isBodyFilling: true,
          slot: 'traceability-cluster',
        }}
      >
        {#snippet tools()}
          <div class="flex flex-wrap items-center justify-end gap-1.5">
            <StatusBadge data={{ label: status.label }} ui={{ tone: status.tone, size: 'sm' }} />
            {#if row.item?.href && actions?.onOpen}
              <ActionButton
                data={{ label: openActionLabel(row.item) }}
                ui={{ variant: 'ghost', size: 'sm', icon: ArrowUpRight, isIconOnly: true }}
                actions={{ onClick: () => handleOpenItem(row.item!) }}
              />
            {/if}
          </div>
        {/snippet}

        {#snippet body()}
          {#if previewChildren.length === 0}
            <p class="text-muted-foreground flex flex-1 items-center justify-center py-4 text-center text-xs">
              Nenhum item vinculado neste recorte.
            </p>
          {:else}
            <ul class="divide-border flex-1 divide-y">
              {#each previewChildren as child (child.key)}
                <li class="py-0.5">{@render childRow(child)}</li>
              {/each}
            </ul>
          {/if}
        {/snippet}

        {#snippet footerActions()}
          {#if row.children.length > 0}
            <ActionButton
              data={{ label: traceabilityClusterExpandLabel(row.children.length) }}
              ui={{ variant: 'secondary', size: 'sm', icon: Maximize2 }}
              actions={{ onClick: () => openCluster(row.id) }}
            />
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  </div>

  {#if data.rows.length > 0}
    <p class="text-muted-foreground flex items-center justify-between text-xs">
      <span>{data.summaryText || 'Itens vinculados'}</span>
      <span>{totalLabel}</span>
    </p>
  {/if}
</div>

<ExpandableScreen
  data={{
    title: expandedCluster?.label ?? 'Detalhes do cluster',
    description: expandedCluster ? (traceabilityClusterMeta(expandedCluster) ?? undefined) : undefined,
  }}
  state={{ isOpen: Boolean(expandedCluster) }}
  actions={{ onClose: closeCluster }}
>
  {#if expandedCluster}
    {@const detailLook = TRACEABILITY_ITEM_LOOK[expandedCluster.kind]}
    {@const DetailIcon = detailLook.icon}
    {@const detailStatusBadge = traceabilityClusterStatus(expandedCluster)}
    <div class="mx-auto flex w-full max-w-5xl flex-col gap-4 p-6">
      <ContentCard
        data={{
          label: `Resumo de ${expandedCluster.label}`,
          title: expandedCluster.label,
          meta: traceabilityClusterMeta(expandedCluster),
        }}
        ui={{ icon: DetailIcon, iconTone: detailLook.tone }}
      >
        {#snippet tools()}
          <div class="flex flex-wrap items-center gap-2">
            <StatusBadge
              data={{ label: detailStatusBadge.label }}
              ui={{ tone: detailStatusBadge.tone, size: 'sm' }}
            />
            {#if expandedCluster.item?.href && actions?.onOpen}
              <ActionButton
                data={{ label: openActionLabel(expandedCluster.item) }}
                ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
                actions={{ onClick: () => handleOpenItem(expandedCluster.item!) }}
              />
            {/if}
          </div>
        {/snippet}
      </ContentCard>

      <div class="flex flex-wrap items-end justify-between gap-3">
        <div class="min-w-60 flex-1">
          <InputGroup
            data={{
              label: 'Filtrar vínculos',
              name: 'expandedTraceabilityClusterSearch',
              value: detailSearch,
              placeholder: 'Buscar por título, detalhe, tipo ou relação',
            }}
            actions={{ onChange: (value) => (detailSearch = value) }}
          />
        </div>
        <SegmentedControl
          data={{ value: detailStatus, options: TRACEABILITY_CLUSTER_STATUS_OPTIONS }}
          ui={{ ariaLabel: 'Filtrar vínculos do cluster por situação' }}
          actions={{ onChange: (value) => (detailStatus = value as TraceabilityClusterStatusFilter) }}
        />
      </div>

      <ContentCard
        data={{
          label: 'Todos os vínculos',
          title: `Vínculos (${visibleDetailChildren.length} de ${expandedCluster.children.length})`,
        }}
        ui={{ className: 'min-w-0' }}
      >
        {#snippet body()}
          {#if visibleDetailChildren.length === 0}
            <p class="text-muted-foreground py-6 text-center text-sm">
              Nenhum vínculo encontrado com este filtro.
            </p>
          {:else}
            <ul class="divide-border divide-y">
              {#each visibleDetailChildren as child (child.key)}
                <li class="py-0.5">{@render childRow(child)}</li>
              {/each}
            </ul>
          {/if}
        {/snippet}
      </ContentCard>
    </div>
  {/if}
</ExpandableScreen>
