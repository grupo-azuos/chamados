<!--
  @component
  A RASTREABILIDADE EM CARDS (`AzuosContentCard`) — os mesmos itens vinculados do modo Mapa e Lista,
  organizados na grade canônica de cards do sistema (`card-grid`).

  Cada card apresenta tipo, ícone/avatar no tom do tipo, selo vermelho pulsando quando em aberto,
  relação de vínculo no rodapé e abertura direta no diálogo de detalhe (ou troca de foco para
  pessoas e departamentos).

  - `data`: `items` (itens já filtrados e ordenados) e `summaryText` (resumo da contagem).
  - `actions`: `onOpen` (abre o registro ou muda o foco).
-->
<script lang="ts" module>
  import {
    type AzuosContentCardTag,
  } from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import { type TraceabilityListItem } from '$lib/utils/traceability-map.util';

  export type AzuosTraceabilityCardsProps = {
    data: {
      items: TraceabilityListItem[];
      summaryText?: string;
    };
    actions?: {
      onOpen?: (item: TraceabilityListItem) => void;
    };
  };

  /** Tags da faixa superior do card: relação principal e marca de histórico ("De antes"). */
  export function traceabilityCardTags(item: TraceabilityListItem): AzuosContentCardTag[] {
    const tags: AzuosContentCardTag[] = [];
    if (item.isPast) tags.push({ label: 'De antes', tone: 'slate' });
    const relation = item.relations[0];
    if (relation) tags.push({ label: relation, tone: null });

    return tags;
  }

  function traceabilityCardSubtitle(item: TraceabilityListItem): string {
    if (item.isPending) return 'Em aberto';
    if (item.isPast) return 'Vínculo anterior';
    if (item.linkCount > 1) return `${item.linkCount} conexões`;

    return 'Vinculado';
  }

  /** Texto de rodapé indicando a qual item está ligado. */
  export function traceabilityCardFooter(item: TraceabilityListItem): {
    title: string;
    subtitle: string;
  } {
    const title =
      item.connectedTo.length > 0 ? item.connectedTo.slice(0, 2).join(', ') : 'Vínculo direto';

    return { title, subtitle: traceabilityCardSubtitle(item) };
  }
</script>

<script lang="ts">
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import { TRACEABILITY_ITEM_LOOK } from '$lib/components/azuos-traceability-map/azuos-traceability-map-item.svelte';

  let { data, actions }: AzuosTraceabilityCardsProps = $props();

  const totalLabel = $derived(
    `${data.items.length} ${data.items.length === 1 ? 'item' : 'itens'}`,
  );

  function openLabelOf(item: TraceabilityListItem): string | null {
    if (!item.href) return null;
    if (item.kind === 'person' || item.kind === 'department') return 'Focar';

    return 'Abrir';
  }
</script>

<div class="flex flex-col gap-3">
  <div
    class="card-grid"
    data-slot="traceability-cards"
    role="region"
    aria-label="Cards de rastreabilidade"
  >
    {#each data.items as item (item.id)}
      {@const look = TRACEABILITY_ITEM_LOOK[item.kind]}
      {@const footer = traceabilityCardFooter(item)}
      {#snippet personLeading()}
        <PersonAvatar
          name={item.label}
          avatarUrl={item.avatarUrl}
          personId={item.personId}
          ui={{ size: 'md' }}
        />
      {/snippet}
      <ContentCard
        data={{
          label: `${item.kindLabel}: ${item.label}`,
          title: item.label,
          meta: item.sublabel ?? (item.connectedTo[0] ? `Ligado a ${item.connectedTo[0]}` : null),
          status: { label: item.kindLabel, tone: look.tone },
          tags: traceabilityCardTags(item),
          alert: item.isPending ? { count: 1, message: 'Em aberto' } : null,
          footer,
          openLabel: openLabelOf(item),
        }}
        ui={{
          icon: item.kind === 'person' ? undefined : look.icon,
          iconTone: look.tone,
          slot: 'traceability-card',
        }}
        leading={item.kind === 'person' ? personLeading : undefined}
        actions={item.href && actions?.onOpen ? { onOpen: () => actions.onOpen?.(item) } : undefined}
      />
    {/each}
  </div>
  {#if data.items.length > 0}
    <p class="text-muted-foreground flex items-center justify-between text-xs">
      <span>{data.summaryText || 'Itens vinculados'}</span>
      <span>{totalLabel}</span>
    </p>
  {/if}
</div>
