<!--
  @component
  O DESCARTE DA MANUTENÇÃO: o que saiu de uso, quando, quanto e por quê — na TELA DE DADOS do grupo
  (`AzuosDataView`, skill `ui-standards`).

  É um REGISTRO, não um cadastro: descarte não se edita nem se apaga, porque é a prova de para onde
  foi o que não está mais na prateleira. Por isso a tela só tem um botão — "Registrar descarte" — e
  o card e a linha não abrem nada.

  - Cards principais: No mês, Zeraram o depósito, Quebrados e Vencidos.
  - Outros indicadores: Sumiram e Com observação.
  - Barra: a busca avançada, o MOTIVO em destaque e o "Filtros" com o produto, quem registrou (com
    a foto) e quando. Logo abaixo, o resumo: descartes e unidades, que são números diferentes.
  - Lista: cards (padrão, paginados) ou a tabela (rola). Lista cortada avisa que os mais antigos
    continuam guardados.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { inventoryUnitShortLabel } from '@template/shared/domain/inventory-catalog.util';
  import { disposalReasonLabel, disposalReasonOptions } from '@template/shared/domain/inventory-stock.util';
  import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type InventoryDisposalListView } from '$lib/hooks/use-inventory-disposal-list/use-inventory-disposal-list.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosInventoryDisposalListViewProps = {
    data: {
      disposals: InventoryMovement[];
      visibleDisposals: InventoryMovement[];
      units: number;
      items: string[];
      authors: { id: string; name: string; photo: null }[];
      view: InventoryDisposalListView;
    };
    state: DataViewListState & { error: string | null };
    actions: DataViewActions & { onRetry: () => void; onRegister: () => void };
  };

  /** O motivo, à vista ao lado da busca. */
  export function disposalReasonField(value: string): FilterPanelField {
    return {
      key: 'reason',
      label: 'Motivo',
      control: 'select',
      ariaLabel: 'Filtrar por motivo',
      allLabel: 'Todos os motivos',
      value,
      options: disposalReasonOptions(),
    };
  }

  /** O painel "Todos os filtros": o produto, quem registrou (com a foto) e quando. */
  export function inventoryDisposalPanelFields(
    values: Record<string, string>,
    items: string[],
    authors: { id: string; name: string; photo: null }[],
  ): FilterPanelField[] {
    return [
      {
        key: 'item',
        label: 'Produto',
        control: 'select',
        ariaLabel: 'Filtrar por produto',
        allLabel: 'Todos os produtos',
        value: values.item ?? '',
        options: items.map((item) => ({ value: item, label: item })),
        searchPlaceholder: 'Buscar produto…',
      },
      {
        key: 'author',
        label: 'Quem registrou',
        control: 'person',
        ariaLabel: 'Filtrar por quem registrou',
        allLabel: 'Qualquer pessoa',
        value: values.author ?? '',
        options: [],
        people: authors,
      },
      {
        key: 'createdIn',
        label: 'Quando',
        control: 'select',
        ariaLabel: 'Filtrar por data do descarte',
        allLabel: 'Qualquer data',
        value: values.createdIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }

  /** "3 descartes · 7 unidades": linhas e unidades são números diferentes, e os dois importam. */
  export function disposalSummaryOf(count: number, units: number): string {
    return `${count} ${count === 1 ? 'descarte' : 'descartes'} · ${units} ${units === 1 ? 'unidade' : 'unidades'}`;
  }

  function reasonOf(disposal: InventoryMovement): string {
    return disposal.reason ? disposalReasonLabel(disposal.reason) : 'Descarte';
  }
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CalendarX from '@lucide/svelte/icons/calendar-x';
  import MessageSquareText from '@lucide/svelte/icons/message-square-text';
  import PackageX from '@lucide/svelte/icons/package-x';
  import Plus from '@lucide/svelte/icons/plus';
  import SearchX from '@lucide/svelte/icons/search-x';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Wrench from '@lucide/svelte/icons/wrench';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableText,
  } from '$lib/components/azuos-table/azuos-table';
  import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
  import { formatDate } from '$lib/utils/format-date';

  let { data, state: listState, actions }: AzuosInventoryDisposalListViewProps = $props();

  function creatorNameOf(raw: string): string {
    return personDisplayNameOf({ email: raw.includes('@') ? raw : null, name: raw });
  }

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'month', label: 'No mês', value: view.cardCounts.month ?? 0, icon: CalendarClock, tone: 'brand' as const },
    { key: 'emptied', label: 'Zeraram o depósito', value: view.cardCounts.emptied ?? 0, icon: PackageX, tone: 'danger' as const },
    { key: 'broken', label: 'Quebrados', value: view.cardCounts.broken ?? 0, icon: Wrench, tone: 'copper' as const },
    { key: 'expired', label: 'Vencidos', value: view.cardCounts.expired ?? 0, icon: CalendarX, tone: 'warning' as const },
  ]);

  const indicators = $derived([
    { key: 'lost', label: 'Sumiram', count: view.indicatorCounts.lost ?? 0, tone: 'plum' as const, icon: SearchX },
    { key: 'with-note', label: 'Com observação', count: view.indicatorCounts['with-note'] ?? 0, tone: 'steel' as const, icon: MessageSquareText },
  ]);
</script>

<DataView
  data={{
    title: 'Descarte',
    description: 'O que saiu de uso, e por quê: quebrou, venceu, sumiu ou não serve mais.',
    noun: ['descarte', 'descartes'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Produto, motivo, observação ou quem registrou' },
    featured: disposalReasonField(view.featuredValue),
    panelFields: inventoryDisposalPanelFields(view.panelValues, data.items, data.authors),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum descarte registrado',
      description: 'Quando algo quebrar, vencer ou sumir, registre aqui para o depósito fechar.',
    },
  }}
  ui={{ emptyIcon: Trash2 }}
  state={{
    isLoading: listState.isLoading,
    isRefetching: listState.isRefetching,
    error: listState.error,
    isEmpty: listState.isEmpty,
    isFilteredOut: listState.isFilteredOut,
    hasFilter: listState.hasFilter,
  }}
  {actions}
>
  {#snippet headerActions()}
    <ActionButton data={{ label: 'Registrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Registrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet notice()}
    {#if !listState.isLoading && !listState.error && data.disposals.length > 0}
      <p class="text-muted-foreground text-xs">{disposalSummaryOf(data.disposals.length, data.units)}</p>
    {/if}
    {#if listState.isTruncated}
      <p class="text-muted-foreground text-xs">
        A lista mostra os descartes mais recentes. Os mais antigos continuam guardados.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleDisposals as disposal (disposal.id)}
      <!-- O descarte é história: o cartão não abre nada nem tem ação. -->
      <ContentCard
        data={{
          label: disposal.itemName,
          title: disposal.itemName,
          meta: `Descartado em ${formatDate(disposal.createdAt)}`,
          status: disposal.reason
            ? { label: disposalReasonLabel(disposal.reason), tone: 'danger' }
            : { label: 'Descarte', tone: 'neutral' },
          metrics: [
            {
              key: 'quantity',
              label: 'Descartado',
              value: `${disposal.quantity} ${inventoryUnitShortLabel(disposal.itemUnit)}`,
              tone: 'red',
            },
            {
              key: 'balance',
              label: 'No depósito',
              value: String(disposal.balanceAfter),
              tone: 'green',
              isOn: disposal.balanceAfter > 0,
            },
          ],
          /* Quem registrou, com o rosto e nome resolvido no diretório. */
          footer: {
            title: creatorNameOf(disposal.createdBy),
            subtitle: 'Quem registrou',
            person: {
              name: creatorNameOf(disposal.createdBy),
              email: disposal.createdBy.includes('@') ? disposal.createdBy : null,
            },
          },
        }}
        ui={{ icon: Trash2, iconTone: 'danger', slot: 'inventory-disposal-card' }}
      >
        {#snippet body()}
          {#if disposal.note}
            <p class="text-muted-foreground line-clamp-3 text-xs">{disposal.note}</p>
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="min-w-0" data-slot="inventory-disposal-table">
      <Table class="min-w-[880px]">
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Descartado</TableHead>
            <TableHead>No depósito</TableHead>
            <TableHead>Quando</TableHead>
            <TableHead>Quem registrou</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleDisposals as disposal (disposal.id)}
            <TableRow class="align-top">
              <TableCell>
                <span class="text-foreground block font-medium">
                  <TableText data={{ text: disposal.itemName }} ui={{ className: 'max-w-72' }} />
                </span>
                {#if disposal.note}
                  <span class="text-muted-foreground block text-xs">
                    <TableText data={{ text: disposal.note }} ui={{ className: 'max-w-72' }} />
                  </span>
                {/if}
              </TableCell>
              <TableCell>
                <StatusBadge data={{ label: reasonOf(disposal) }} ui={{ tone: disposal.reason ? 'danger' : 'neutral', size: 'sm' }} />
              </TableCell>
              <TableCell class="tabular-nums">
                {disposal.quantity} {inventoryUnitShortLabel(disposal.itemUnit)}
              </TableCell>
              <TableCell class="tabular-nums">{disposal.balanceAfter}</TableCell>
              <TableCell class="text-muted-foreground text-xs whitespace-nowrap">{formatDate(disposal.createdAt)}</TableCell>
              <TableCell>
                {@const creatorName = creatorNameOf(disposal.createdBy)}
                <span class="flex items-center gap-2">
                  <PersonAvatar
                    name={creatorName}
                    email={disposal.createdBy.includes('@') ? disposal.createdBy : null}
                    ui={{ size: 'sm' }}
                  />
                  <TableText data={{ text: creatorName }} ui={{ className: 'max-w-36' }} />
                </span>
              </TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>
