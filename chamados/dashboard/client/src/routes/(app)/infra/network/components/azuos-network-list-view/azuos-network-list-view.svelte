<!--
  @component
  A REDE: quedas e instabilidade do link de internet, como o UniFi avisou — na TELA DE DADOS do
  grupo (`AzuosDataView`, skill `ui-standards`).

  - Cabeçalho: o PERÍODO (7, 30 ou 90 dias), que decide quais eventos vêm.
  - Cards principais: Em aberto, Quedas (com o tempo fora do ar somado), Lentidão e perda (com a
    pior latência e a pior perda) e Resolvidos.
  - Outros indicadores: Críticos, Troca de link e Registrados à mão.
  - Barra: a busca avançada, o TIPO DE AVISO em destaque e o "Filtros" com a gravidade, o link e a
    origem.
  - Lista: cards (padrão, paginados) ou a tabela (rola). O evento não tem ficha: o card e a linha
    não abrem nada; resolver (ou reabrir) mora no rodapé do card e na coluna de ações da linha.

  **O silêncio não é notícia boa.** O que não chegou aqui não aconteceu para esta tela. Por isso o
  estado vazio diz de onde vêm os eventos, em vez de afirmar que a rede está bem.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import {
    NETWORK_EVENT_TYPES,
    NETWORK_EVENT_TYPE_LABELS,
    NETWORK_SEVERITIES,
    NETWORK_SEVERITY_LABELS,
    networkEventTypeLabel,
    networkSeverityLabel,
    networkSeverityTone,
    outageDurationSeconds,
  } from '@template/shared/domain/network-event.util';
  import {
    type NetworkEvent,
    type NetworkSummary,
  } from '@template/shared/schemas/network-event.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type NetworkListView } from '$lib/hooks/use-network-list/use-network-list.svelte';
  import { formatDuration } from '$lib/utils/format-machine';

  export type AzuosNetworkListViewProps = {
    data: {
      events: NetworkEvent[];
      visibleEvents: NetworkEvent[];
      total: number;
      fetched: number;
      summary: NetworkSummary | null;
      days: number;
      links: string[];
      sources: string[];
      view: NetworkListView;
    };
    state: DataViewListState & {
      isSummaryLoading?: boolean;
      isSaving?: boolean;
      error: string | null;
      actionError?: string | null;
    };
    actions: DataViewActions & {
      onPeriodChange: (days: number) => void;
      onRetry: () => void;
      onResolveChange: (event: NetworkEvent, isResolved: boolean) => void;
    };
  };

  const PERIOD_OPTIONS = [7, 30, 90].map((days) => ({ value: String(days), label: `Últimos ${days} dias` }));

  /** O tipo de aviso, à vista ao lado da busca. */
  export function networkTypeField(value: string): FilterPanelField {
    return {
      key: 'type',
      label: 'Tipo de aviso',
      control: 'select',
      ariaLabel: 'Filtrar por tipo de aviso',
      allLabel: 'Todos os avisos',
      value,
      options: NETWORK_EVENT_TYPES.map((type) => ({ value: type, label: NETWORK_EVENT_TYPE_LABELS[type] })),
    };
  }

  /** O painel "Todos os filtros": a gravidade, o link e a origem do aviso. */
  export function networkPanelFields(
    values: Record<string, string>,
    links: string[],
    sources: string[],
  ): FilterPanelField[] {
    return [
      {
        key: 'severity',
        label: 'Gravidade',
        control: 'pills',
        ariaLabel: 'Filtrar por gravidade',
        allLabel: 'Qualquer',
        value: values.severity ?? '',
        options: NETWORK_SEVERITIES.map((severity) => ({
          value: severity,
          label: NETWORK_SEVERITY_LABELS[severity],
          tone: networkSeverityTone(severity),
        })),
      },
      {
        key: 'link',
        label: 'Link',
        control: 'select',
        ariaLabel: 'Filtrar por link',
        allLabel: 'Todos os links',
        value: values.link ?? '',
        options: links.map((link) => ({ value: link, label: link })),
      },
      {
        key: 'source',
        label: 'Origem',
        control: 'select',
        ariaLabel: 'Filtrar por origem',
        allLabel: 'Todas as origens',
        value: values.source ?? '',
        options: sources.map((source) => ({ value: source, label: source })),
      },
    ];
  }

  /** Quanto durou, em palavras — ou que ainda está acontecendo. */
  export function durationLabelOf(event: NetworkEvent): string {
    const seconds = outageDurationSeconds(event.occurredAt, event.resolvedAt);

    return seconds === null ? 'Em aberto' : formatDuration(seconds);
  }

  /** As medidas que vieram, em uma linha. Vazio quando o aviso não trouxe número nenhum. */
  export function measuresOf(event: NetworkEvent): string {
    const parts: string[] = [];

    if (event.latencyMs !== null) parts.push(`${Math.round(event.latencyMs)} ms`);
    if (event.packetLossPercent !== null) {
      parts.push(`${event.packetLossPercent.toFixed(1).replace('.', ',')}% de perda`);
    }

    return parts.join(' · ');
  }

  /** "320 ms · 8,0% de perda": o pior momento do período, a ressalva do card de instabilidade. */
  export function worstMeasureOf(summary: NetworkSummary | null): string | null {
    if (!summary?.worstLatencyMs && !summary?.worstPacketLossPercent) return null;
    const parts = [
      summary.worstLatencyMs ? `pior: ${Math.round(summary.worstLatencyMs)} ms` : null,
      summary.worstPacketLossPercent
        ? `${summary.worstPacketLossPercent.toFixed(1).replace('.', ',')}% de perda`
        : null,
    ];

    return parts.filter(Boolean).join(' · ');
  }
</script>

<script lang="ts">
  import type { LucideIcon } from '@lucide/svelte';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Clock from '@lucide/svelte/icons/clock';
  import Gauge from '@lucide/svelte/icons/gauge';
  import Hand from '@lucide/svelte/icons/hand';
  import OctagonAlert from '@lucide/svelte/icons/octagon-alert';
  import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
  import Timer from '@lucide/svelte/icons/timer';
  import Unplug from '@lucide/svelte/icons/unplug';
  import Wifi from '@lucide/svelte/icons/wifi';
  import WifiOff from '@lucide/svelte/icons/wifi-off';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import OptionPicker from '$lib/components/azuos-option-picker/azuos-option-picker.svelte';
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
  import { formatDateTime } from '$lib/utils/format-date';

  let { data, state: viewState, actions }: AzuosNetworkListViewProps = $props();

  const view = $derived(data.view);

  /* O desenho de cada aviso no ícone cheio do card. */
  const NETWORK_TYPE_ICONS: Record<string, LucideIcon> = {
    wan_down: WifiOff,
    wan_up: Wifi,
    failover: ArrowLeftRight,
    high_latency: Timer,
    packet_loss: Unplug,
    other: Gauge,
  };

  const summaryCards = $derived([
    { key: 'open', label: 'Em aberto', value: view.cardCounts.open ?? 0, icon: WifiOff, tone: 'danger' as const },
    {
      key: 'outages',
      label: 'Quedas',
      value: view.cardCounts.outages ?? 0,
      hint: data.summary?.totalOutageSeconds ? `${formatDuration(data.summary.totalOutageSeconds)} fora do ar` : null,
      icon: Unplug,
      tone: 'warning' as const,
    },
    {
      key: 'unstable',
      label: 'Lentidão e perda',
      value: view.cardCounts.unstable ?? 0,
      hint: worstMeasureOf(data.summary),
      icon: Gauge,
      tone: 'brand' as const,
    },
    { key: 'resolved', label: 'Resolvidos', value: view.cardCounts.resolved ?? 0, icon: CircleCheck, tone: 'success' as const },
  ]);

  const indicators = $derived([
    { key: 'critical', label: 'Críticos', count: view.indicatorCounts.critical ?? 0, tone: 'danger' as const, icon: OctagonAlert },
    { key: 'failover', label: 'Troca de link', count: view.indicatorCounts.failover ?? 0, tone: 'plum' as const, icon: ArrowLeftRight },
    { key: 'manual', label: 'Registrados à mão', count: view.indicatorCounts.manual ?? 0, tone: 'steel' as const, icon: Hand },
  ]);
</script>

<DataView
  data={{
    title: 'Rede',
    description: 'Quedas e instabilidade do link de internet.',
    noun: ['evento', 'eventos'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Tipo de aviso, título, mensagem, link ou provedor' },
    featured: networkTypeField(view.featuredValue),
    panelFields: networkPanelFields(view.panelValues, data.links, data.sources),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    /* O silêncio não é notícia boa: o texto diz DE ONDE os eventos vêm. */
    empty: {
      title: 'Nenhum evento no período',
      description:
        'Os avisos chegam do UniFi, pelo endereço de webhook configurado nele. Se a internet caiu e nada apareceu aqui, vale conferir essa configuração — ou registrar a queda à mão.',
    },
  }}
  ui={{ emptyIcon: Wifi }}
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
    <OptionPicker
      data={{ value: String(data.days), options: PERIOD_OPTIONS }}
      ui={{ ariaLabel: 'Período' }}
      actions={{ onChange: (value: string) => actions.onPeriodChange(Number(value)) }}
    />
  {/snippet}

  {#snippet notice()}
    <!-- A falha de uma AÇÃO fica na tela, em vermelho, até resolver (CONTRIBUTING §15). -->
    {#if viewState.actionError}
      <ErrorState data={{ title: 'Não consegui salvar', message: viewState.actionError }} />
    {/if}
    <!-- Truncar calado é mentir sobre o tamanho do histórico. -->
    {#if viewState.isTruncated}
      <p class="text-ink-500 text-xs">
        Vieram {data.fetched} de {data.total} eventos do período. Use um período menor para chegar ao que procura.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleEvents as event (event.id)}
      <!-- O evento não tem ficha: o card não abre nada, e resolver (ou reabrir) mora no rodapé. -->
      <ContentCard
        data={{
          label: `${networkEventTypeLabel(event.type)} — ${event.title}`,
          title: networkEventTypeLabel(event.type),
          meta: event.title,
          status: { label: networkSeverityLabel(event.severity), tone: networkSeverityTone(event.severity) },
          tags: event.resolvedAt ? [{ label: durationLabelOf(event) }] : [{ label: 'Em aberto', tone: 'danger' }],
          metrics: [
            { key: 'link', label: 'Link', value: event.linkName ?? '—', isText: true },
            { key: 'measures', label: 'Medidas', value: measuresOf(event) || '—', isText: true },
          ],
          footer: { title: formatDateTime(event.occurredAt) },
        }}
        ui={{
          icon: NETWORK_TYPE_ICONS[event.type] ?? Wifi,
          iconTone: networkSeverityTone(event.severity),
          footerIcon: Clock,
          slot: 'network-card',
        }}
      >
        {#snippet body()}
          {#if event.message}
            <p class="text-muted-foreground line-clamp-2 text-xs break-words">{event.message}</p>
          {/if}
        {/snippet}
        {#snippet footerActions()}
          {#if event.resolvedAt}
            <ActionButton
              data={{ label: 'Reabrir' }}
              ui={{ variant: 'secondary', size: 'sm' }}
              state={{ isDisabled: viewState.isSaving }}
              actions={{ onClick: () => actions.onResolveChange(event, false) }}
            />
          {:else}
            <ActionButton
              data={{ label: 'Resolver' }}
              ui={{ variant: 'secondary', size: 'sm' }}
              state={{ isDisabled: viewState.isSaving }}
              actions={{ onClick: () => actions.onResolveChange(event, true) }}
            />
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="network-table-desktop">
      <Table class="min-w-[820px]">
        <TableHeader>
          <TableRow>
            <TableHead>Quando</TableHead>
            <TableHead>O que houve</TableHead>
            <TableHead>Link</TableHead>
            <TableHead>Medidas</TableHead>
            <TableHead>Durou</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleEvents as event (event.id)}
            <TableRow class="align-top">
              <TableCell class="text-ink-500 text-xs whitespace-nowrap">{formatDateTime(event.occurredAt)}</TableCell>
              <TableCell>
                <div class="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    data={{ label: networkSeverityLabel(event.severity) }}
                    ui={{ tone: networkSeverityTone(event.severity), size: 'sm' }}
                  />
                  <span class="text-ink-900 font-medium break-words">{networkEventTypeLabel(event.type)}</span>
                </div>
                <span class="text-ink-500 block text-xs">
                  <TableText data={{ text: event.title }} ui={{ className: 'max-w-80' }} />
                </span>
                {#if event.message}
                  <span class="text-ink-500 block text-xs">
                    <TableText data={{ text: event.message }} ui={{ className: 'max-w-80' }} />
                  </span>
                {/if}
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: event.linkName, empty: '—' }} ui={{ className: 'max-w-48' }} />
              </TableCell>
              <TableCell class="text-ink-700 text-xs whitespace-nowrap">{measuresOf(event) || '—'}</TableCell>
              <TableCell>
                {#if event.resolvedAt}
                  <span class="text-ink-700 text-xs">{durationLabelOf(event)}</span>
                {:else}
                  <StatusBadge data={{ label: 'Em aberto' }} ui={{ tone: 'danger', size: 'sm' }} />
                {/if}
              </TableCell>
              <!-- A ação principal da linha é só ícone, com o nome no balão. -->
              <TableActionsCell>
                {#if event.resolvedAt}
                  <ActionButton
                    data={{ label: 'Reabrir' }}
                    ui={{ variant: 'ghost', size: 'sm', icon: RotateCcw, isIconOnly: true }}
                    state={{ isDisabled: viewState.isSaving }}
                    actions={{ onClick: () => actions.onResolveChange(event, false) }}
                  />
                {:else}
                  <ActionButton
                    data={{ label: 'Marcar como resolvido' }}
                    ui={{ variant: 'ghost', size: 'sm', icon: CircleCheck, isIconOnly: true }}
                    state={{ isDisabled: viewState.isSaving }}
                    actions={{ onClick: () => actions.onResolveChange(event, true) }}
                  />
                {/if}
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Monitoramento de instabilidade de rede e link</span>
          <span>{data.events.length} evento(s)</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>
