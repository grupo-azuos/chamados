<!--
  @component
  O ANDAMENTO DOS SISTEMAS na Central — para quem pede chamado ver o que já está em curso antes de
  abrir outro — na TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`).

  - Cards principais: Ativos, Em manutenção, Com chamados abertos e Com issues abertas.
  - Outros indicadores: Legado, Movimento na semana e Sem movimento.
  - Barra: a busca avançada (o nome, para que serve) e o ÚLTIMO MOVIMENTO em destaque — não há
    outros filtros, então não há o botão "Filtros".
  - Lista: cards (padrão, paginados; o card inteiro abre o mapa do sistema) ou a tabela (rola; a
    linha inteira abre o mapa).

  - `data`: `systems` (já recortados), `visibleSystems`, `total` e o estado da tela (`view`).
  - `state`: carregando, vazio, filtrado, erro.
  - `actions`: as da tela de dados, `onOpen` e `onRetry`.
-->
<script lang="ts" module>
  import { type SupportSystem } from '@template/shared/schemas/project-map.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type SupportSystemsView } from '$lib/hooks/use-support-systems/use-support-systems.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosSupportSystemsViewProps = {
    data: { systems: SupportSystem[]; visibleSystems: SupportSystem[]; total: number; view: SupportSystemsView };
    state: DataViewListState & { error: string | null };
    actions: DataViewActions & { onOpen: (id: number) => void; onRetry: () => void };
  };

  const STATUS_TONES = { active: 'success', maintenance: 'warning', deprecated: 'neutral' } as const;

  /** O último movimento no GitHub, à vista ao lado da busca. */
  export function supportMovedField(value: string): FilterPanelField {
    return {
      key: 'movedIn',
      label: 'Último movimento',
      control: 'select',
      ariaLabel: 'Filtrar pelo último movimento',
      allLabel: 'Qualquer data',
      value,
      options: DATA_VIEW_PERIOD_OPTIONS,
    };
  }
</script>

<script lang="ts">
  import Archive from '@lucide/svelte/icons/archive';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleDot from '@lucide/svelte/icons/circle-dot';
  import CodeXml from '@lucide/svelte/icons/code-xml';
  import Activity from '@lucide/svelte/icons/activity';
  import LifeBuoy from '@lucide/svelte/icons/life-buoy';
  import MapIcon from '@lucide/svelte/icons/map';
  import PauseCircle from '@lucide/svelte/icons/circle-pause';
  import Wrench from '@lucide/svelte/icons/wrench';
  import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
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

  let { data, state: viewState, actions }: AzuosSupportSystemsViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'active', label: 'Ativos', value: view.cardCounts.active ?? 0, icon: CircleCheck, tone: 'success' as const },
    { key: 'maintenance', label: 'Em manutenção', value: view.cardCounts.maintenance ?? 0, icon: Wrench, tone: 'warning' as const },
    { key: 'with-tickets', label: 'Com chamados abertos', value: view.cardCounts['with-tickets'] ?? 0, icon: LifeBuoy, tone: 'red' as const },
    { key: 'with-issues', label: 'Com issues abertas', value: view.cardCounts['with-issues'] ?? 0, icon: CircleDot, tone: 'green' as const },
  ]);

  const indicators = $derived([
    { key: 'deprecated', label: 'Legado', count: view.indicatorCounts.deprecated ?? 0, tone: 'neutral' as const, icon: Archive },
    { key: 'moved', label: 'Movimento na semana', count: view.indicatorCounts.moved ?? 0, tone: 'brand' as const, icon: Activity },
    { key: 'still', label: 'Sem movimento', count: view.indicatorCounts.still ?? 0, tone: 'slate' as const, icon: PauseCircle },
  ]);

  function lastMoveOf(system: SupportSystem): string {
    return system.lastActivityAt ? `Último movimento em ${formatDate(system.lastActivityAt)}` : 'Sem movimento no GitHub ainda';
  }
</script>

<DataView
  data={{
    title: 'Sistemas',
    description:
      'O que está em andamento em cada sistema. Confira antes de abrir um chamado: pode ser que já estejam cuidando disso.',
    noun: ['sistema', 'sistemas'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome do sistema ou para que serve' },
    featured: supportMovedField(view.featuredValue),
    panelFields: [],
    panelActiveCount: 0,
    paging: view.paging,
    empty: { title: 'Nenhum sistema cadastrado', description: 'Quando o time cadastrar os sistemas, eles aparecem aqui.' },
  }}
  ui={{ emptyIcon: CodeXml }}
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
  {#snippet cards()}
    {#each data.visibleSystems as system (system.id)}
      <ContentCard
        data={{
          label: `Ver o andamento de ${system.name}`,
          title: system.name,
          meta: system.description,
          status: { label: softwareProjectStatusLabel(system.status), tone: STATUS_TONES[system.status] },
          metrics: [
            { key: 'tickets', label: 'Chamados abertos', value: String(system.openTickets), tone: 'red', isOn: system.openTickets > 0 },
            { key: 'issues', label: 'Issues abertas', value: String(system.openIssues), tone: 'green', isOn: system.openIssues > 0 },
          ],
          footer: { title: lastMoveOf(system) },
          openLabel: 'Ver o mapa',
        }}
        ui={{ icon: CodeXml, iconTone: 'blue', slot: 'support-system-card' }}
        actions={{ onOpen: () => actions.onOpen(system.id) }}
      />
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="support-system-table">
      <Table class="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Sistema</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead>Chamados abertos</TableHead>
            <TableHead>Issues abertas</TableHead>
            <TableHead>Último movimento</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleSystems as system (system.id)}
            <!-- A linha inteira abre o andamento do sistema, como o card. -->
            <TableRow class="align-top" aria-label={`Ver o andamento de ${system.name}`} onOpen={() => actions.onOpen(system.id)}>
              <TableCell>
                <span class="text-foreground block font-medium">
                  <TableText data={{ text: system.name }} ui={{ className: 'max-w-72' }} />
                </span>
                {#if system.description}
                  <span class="text-muted-foreground block text-xs">
                    <TableText data={{ text: system.description }} ui={{ className: 'max-w-72' }} />
                  </span>
                {/if}
              </TableCell>
              <TableCell>
                <StatusBadge data={{ label: softwareProjectStatusLabel(system.status) }} ui={{ tone: STATUS_TONES[system.status], size: 'sm' }} />
              </TableCell>
              <TableCell class="tabular-nums">{system.openTickets}</TableCell>
              <TableCell class="tabular-nums">{system.openIssues}</TableCell>
              <TableCell class="text-muted-foreground text-xs">{lastMoveOf(system)}</TableCell>
              <!-- A ação da linha é só ícone, com o nome no balão, na coluna presa à direita. -->
              <TableActionsCell>
                <ActionButton
                  data={{ label: `Ver o mapa de ${system.name}` }}
                  ui={{ variant: 'ghost', size: 'sm', icon: MapIcon, isIconOnly: true }}
                  actions={{ onClick: () => actions.onOpen(system.id) }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>
