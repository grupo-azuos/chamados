<!--
  @component
  O DEPÓSITO DA MANUTENÇÃO: quanto há de cada produto, e os dois botões que mudam o número — na
  TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`).

  São os mesmos produtos do Inventário, lidos de outro jeito: lá importa O QUE é o produto (foto,
  lugar, etiqueta), aqui importa QUANTO há — e por NOME: "Cadeira", "CADEIRA" e "cadeira" são um
  cartão só, com a soma dos saldos e quantos cadastros o nome tem.

  - Cards principais: Com estoque, Sem estoque (a lista de compras), Presos a chamado e Em uso (o
    nome com mais de um cadastro).
  - Outros indicadores: Só um na prateleira e Sem lugar.
  - Barra: a busca avançada, a CATEGORIA em destaque e o "Filtros" com a medida.
  - Lista: cards (padrão, paginados) ou a tabela (rola). O depósito não tem ficha: o card e a linha
    não abrem nada — Entrada e Saída moram no rodapé do card e no menu da linha. Saída fica apagada
    sem estoque, em vez de abrir um diálogo que o servidor recusaria.

  Depósito vazio é inventário vazio: o aviso leva ao Inventário. Função pura de props.

  - `data`: os grupos que passaram nos recortes, os visíveis e o estado da tela de dados (`view`).
  - `state`: carregando, vazio, filtrado, cortado, erro.
  - `actions`: as da tela de dados, `onRetry`, `onEntry(group)`, `onExit(group)` e `onOpenInventory`.
-->
<script lang="ts" module>
  import {
    inventoryCategoryLabel,
    inventoryCategoryOptions,
    inventoryUnitLabel,
    inventoryUnitOptions,
  } from '@template/shared/domain/inventory-catalog.util';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type InventoryStockView } from '$lib/hooks/use-inventory-stock/use-inventory-stock.svelte';
  import { type StockGroup } from '$lib/utils/inventory-stock-group.util';

  export type AzuosStockListViewProps = {
    data: {
      groups: StockGroup[];
      visibleGroups: StockGroup[];
      view: InventoryStockView;
    };
    state: DataViewListState & { error: string | null };
    actions: DataViewActions & {
      onRetry: () => void;
      onEntry: (group: StockGroup) => void;
      onExit: (group: StockGroup) => void;
      onOpenInventory: () => void;
    };
  };

  /** A categoria, à vista ao lado da busca. */
  export function stockFeaturedField(value: string): FilterPanelField {
    return {
      key: 'category',
      label: 'Categoria',
      control: 'select',
      ariaLabel: 'Filtrar por categoria',
      allLabel: 'Todas as categorias',
      value,
      options: inventoryCategoryOptions(),
    };
  }

  /** Os filtros do painel "Todos os filtros": a medida do produto. */
  export function stockPanelFields(values: Record<string, string>): FilterPanelField[] {
    return [
      {
        key: 'unit',
        label: 'Medida',
        control: 'select',
        ariaLabel: 'Filtrar por medida',
        allLabel: 'Todas as medidas',
        value: values.unit ?? '',
        options: inventoryUnitOptions(),
      },
    ];
  }

  /* A linha de baixo do nome: a categoria e, com um cadastro só, o lugar; com vários, quantos
     estão em uso (as cadeiras com pessoa e lugar no Inventário). */
  export function stockDetailOf(group: StockGroup): string {
    const where = group.items.length > 1 ? `${group.items.length} em uso` : group.items[0]?.location;

    return [inventoryCategoryLabel(group.category), where].filter(Boolean).join(' · ');
  }
</script>

<script lang="ts">
  import ArrowDownLeft from '@lucide/svelte/icons/arrow-down-left';
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Layers from '@lucide/svelte/icons/layers';
  import Link from '@lucide/svelte/icons/link';
  import MapPinOff from '@lucide/svelte/icons/map-pin-off';
  import Package from '@lucide/svelte/icons/package';
  import PackageCheck from '@lucide/svelte/icons/package-check';
  import PackageMinus from '@lucide/svelte/icons/package-minus';
  import PackageX from '@lucide/svelte/icons/package-x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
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
  import TicketStockLinks from '$lib/components/azuos-ticket-stock-links/azuos-ticket-stock-links.svelte';
  import { inventoryCategoryIconOf } from '$lib/utils/record-icon.util';

  let { data, state: listState, actions }: AzuosStockListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'in-stock', label: 'Com estoque', value: view.cardCounts['in-stock'] ?? 0, icon: PackageCheck, tone: 'success' as const },
    {
      key: 'out-of-stock',
      label: 'Sem estoque',
      value: view.cardCounts['out-of-stock'] ?? 0,
      hint: view.cardCounts['out-of-stock'] ? 'a lista de compras' : null,
      icon: PackageX,
      tone: 'danger' as const,
    },
    { key: 'linked', label: 'Presos a chamado', value: view.cardCounts.linked ?? 0, icon: Link, tone: 'plum' as const },
    { key: 'in-use', label: 'Em uso', value: view.cardCounts['in-use'] ?? 0, hint: 'mais de um cadastro', icon: Layers, tone: 'brand' as const },
  ]);

  const indicators = $derived([
    { key: 'last-one', label: 'Só um na prateleira', count: view.indicatorCounts['last-one'] ?? 0, tone: 'warning' as const, icon: PackageMinus },
    { key: 'without-place', label: 'Sem lugar', count: view.indicatorCounts['without-place'] ?? 0, tone: 'slate' as const, icon: MapPinOff },
  ]);

  /* Na linha da tabela, Entrada e Saída moram no menu de três pontinhos (nunca botões
     enfileirados). Sem estoque não há o que tirar: a Saída nem aparece. */
  function menuOf(group: StockGroup) {
    return {
      label: `Movimentar ${group.name}`,
      items: [
        { id: 'in', label: 'Entrada', icon: ArrowDownLeft },
        ...(group.balance > 0 ? [{ id: 'out', label: 'Saída', icon: ArrowUpRight }] : []),
      ],
    };
  }

  function selectMenu(group: StockGroup, id: string) {
    if (id === 'out') return actions.onExit(group);

    actions.onEntry(group);
  }
</script>

<DataView
  data={{
    title: 'Depósito',
    description: 'Quanto há de cada produto. Entrada soma, saída tira — e o número se explica.',
    noun: ['produto', 'produtos'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome do produto, onde fica, código, setor ou pessoa' },
    featured: stockFeaturedField(view.featuredValue),
    panelFields: stockPanelFields(view.panelValues),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum produto para guardar ainda',
      description: 'O depósito conta os produtos do inventário. Cadastre o primeiro por lá.',
    },
  }}
  ui={{ emptyIcon: Package }}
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
  {#snippet emptyAction()}
    <!-- Depósito vazio é inventário vazio: o produto nasce lá, e só depois ganha estoque. -->
    <ActionButton data={{ label: 'Abrir o inventário' }} actions={{ onClick: actions.onOpenInventory }} />
  {/snippet}

  {#snippet notice()}
    {#if listState.isTruncated}
      <p class="text-muted-foreground text-xs">
        A lista mostra os primeiros produtos. A busca também procura no servidor para achar o que falta.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleGroups as item (item.key)}
      <!-- O depósito não tem ficha: o cartão não abre nada, e as ações moram no rodapé. -->
      <ContentCard
        data={{
          label: item.name,
          title: item.name,
          code: item.items.length === 1 ? item.items[0]!.code : null,
          meta: stockDetailOf(item),
          status: item.balance === 0 ? { label: 'Sem estoque', tone: 'danger' } : { label: 'Com estoque', tone: 'success' },
          metrics: [
            {
              key: 'balance',
              label: inventoryUnitLabel(item.unit),
              value: String(item.balance),
              tone: item.balance === 0 ? 'danger' : 'success',
            },
          ],
        }}
        ui={{ icon: inventoryCategoryIconOf(item.category), iconTone: item.balance === 0 ? 'danger' : 'slate', slot: 'stock-card' }}
      >
        {#snippet notes()}
          <TicketStockLinks data={{ links: item.ticketLinks, balance: item.balance, ticketsPath: '/maintenance/tickets' }} />
        {/snippet}
        {#snippet footerActions()}
          <ActionButton
            data={{ label: 'Entrada' }}
            ui={{ variant: 'secondary', size: 'sm', icon: ArrowDownLeft }}
            actions={{ onClick: () => actions.onEntry(item) }}
          />
          <!-- Sem estoque não há o que tirar: o botão fica apagado em vez de abrir um diálogo que
               só serviria para o servidor recusar. -->
          <ActionButton
            data={{ label: 'Saída' }}
            ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
            state={{ isDisabled: item.balance === 0 }}
            actions={{ onClick: () => actions.onExit(item) }}
          />
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="stock-table">
      <Table class="min-w-[820px]">
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead>Categoria e lugar</TableHead>
            <TableHead>Saldo</TableHead>
            <TableHead>Chamados</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleGroups as group (group.key)}
            <TableRow class="align-top">
              <TableCell>
                <!-- O nome numa linha só, cortado com "…" no teto da coluna (o inteiro no balão). -->
                <span class="text-foreground block font-medium">
                  <TableText data={{ text: group.name }} ui={{ className: 'max-w-72' }} />
                </span>
                {#if group.items.length === 1 && group.items[0]!.code}
                  <span class="text-muted-foreground block font-mono text-xs">{group.items[0]!.code}</span>
                {/if}
              </TableCell>
              <TableCell class="text-muted-foreground">
                <TableText data={{ text: stockDetailOf(group) }} ui={{ className: 'max-w-48' }} />
              </TableCell>
              <TableCell>
                <span class="flex items-center gap-2">
                  <span class="text-foreground font-semibold tabular-nums">{group.balance}</span>
                  <span class="text-muted-foreground text-xs">{inventoryUnitLabel(group.unit)}</span>
                  {#if group.balance === 0}
                    <StatusBadge data={{ label: 'Sem estoque' }} ui={{ tone: 'danger', size: 'sm' }} />
                  {/if}
                </span>
              </TableCell>
              <TableCell>
                <TicketStockLinks data={{ links: group.ticketLinks, balance: group.balance, ticketsPath: '/maintenance/tickets' }} />
              </TableCell>
              <TableActionsCell>
                <ActionMenu data={menuOf(group)} ui={{ isIconOnly: true }} actions={{ onSelect: (id) => selectMenu(group, id) }} />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>
