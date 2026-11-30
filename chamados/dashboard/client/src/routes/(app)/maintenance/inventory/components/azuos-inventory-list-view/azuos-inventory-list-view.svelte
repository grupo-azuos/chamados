<!--
  @component
  A tela do INVENTÁRIO da Manutenção — na TELA DE DADOS do grupo (`AzuosDataView`, skill
  `ui-standards`): o que existe no escritório, em cartões com foto.

  - Cards principais: Com responsável, Sem responsável, Sem foto (era o filtro "Foto") e Sem estoque.
  - Outros indicadores: Sem lugar, Sem código e Novos na semana.
  - Barra: a busca avançada, a CATEGORIA em destaque e o "Filtros" com o responsável (seletor de
    pessoa, com a foto), o setor e a medida.
  - Lista: cards (padrão, paginados; o card inteiro abre a correção, com editar e excluir no menu)
    ou a tabela (rola; a linha inteira abre a correção; ações no menu da coluna presa à direita).

  Cartão com imagem: quem cuida do escritório reconhece "aquela cadeira" pela foto antes de ler o
  nome. Excluir arquiva, mas some da tela: pergunta antes, com o nome do produto na frase.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import {
    inventoryCategoryLabel,
    inventoryCategoryOptions,
    inventoryUnitLabel,
    inventoryUnitOptions,
  } from '@template/shared/domain/inventory-catalog.util';
  import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type InventoryListView } from '$lib/hooks/use-inventory-list/use-inventory-list.svelte';

  export type AzuosInventoryListViewProps = {
    data: {
      items: InventoryItem[];
      visibleItems: InventoryItem[];
      people: { id: string; name: string; photo: null }[];
      departments: string[];
      view: InventoryListView;
      deleting: InventoryItem | null;
    };
    state: DataViewListState & {
      isDeleting: boolean;
      error: string | null;
      deleteError: string | null;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onRegister: () => void;
      onEdit: (item: InventoryItem) => void;
      onAskDelete: (item: InventoryItem) => void;
      onCancelDelete: () => void;
      onConfirmDelete: () => void;
    };
  };

  /** A categoria, à vista ao lado da busca. */
  export function inventoryFeaturedField(value: string): FilterPanelField {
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

  /** O painel "Todos os filtros": o responsável (com a foto), o setor e a medida. */
  export function inventoryPanelFields(
    values: Record<string, string>,
    people: { id: string; name: string; photo: null }[],
    departments: string[],
  ): FilterPanelField[] {
    return [
      {
        key: 'person',
        label: 'Responsável',
        control: 'person',
        ariaLabel: 'Filtrar por responsável',
        allLabel: 'Todos os responsáveis',
        value: values.person ?? '',
        options: [],
        people,
      },
      {
        key: 'department',
        label: 'Setor',
        control: 'select',
        ariaLabel: 'Filtrar por setor',
        allLabel: 'Todos os setores',
        value: values.department ?? '',
        options: departments.map((department) => ({ value: department, label: department })),
        searchPlaceholder: 'Buscar setor…',
      },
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

  /* A linha de baixo do cartão: onde fica e como é contado, sem repetir rótulo nenhum. */
  export function inventoryDetailOf(item: InventoryItem): string {
    return [item.department, item.location, inventoryUnitLabel(item.unit)].filter(Boolean).join(' · ');
  }

  function placeOf(item: InventoryItem): string {
    return [item.department, item.location].filter(Boolean).join(' · ') || '—';
  }
</script>

<script lang="ts">
  import Barcode from '@lucide/svelte/icons/barcode';
  import CameraOff from '@lucide/svelte/icons/camera-off';
  import MapPinOff from '@lucide/svelte/icons/map-pin-off';
  import Package from '@lucide/svelte/icons/package';
  import PackageX from '@lucide/svelte/icons/package-x';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import UserCheck from '@lucide/svelte/icons/user-check';
  import UserX from '@lucide/svelte/icons/user-x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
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
  import { formatDate } from '$lib/utils/format-date';
  import { inventoryCategoryIconOf } from '$lib/utils/record-icon.util';

  let { data, state: listState, actions }: AzuosInventoryListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'with-person', label: 'Com responsável', value: view.cardCounts['with-person'] ?? 0, icon: UserCheck, tone: 'success' as const },
    { key: 'without-person', label: 'Sem responsável', value: view.cardCounts['without-person'] ?? 0, icon: UserX, tone: 'warning' as const },
    {
      key: 'without-photo',
      label: 'Sem foto',
      value: view.cardCounts['without-photo'] ?? 0,
      hint: view.cardCounts['without-photo'] ? 'falta terminar o cadastro' : null,
      icon: CameraOff,
      tone: 'steel' as const,
    },
    { key: 'out-of-stock', label: 'Sem estoque', value: view.cardCounts['out-of-stock'] ?? 0, icon: PackageX, tone: 'danger' as const },
  ]);

  const indicators = $derived([
    { key: 'without-place', label: 'Sem lugar', count: view.indicatorCounts['without-place'] ?? 0, tone: 'slate' as const, icon: MapPinOff },
    { key: 'without-code', label: 'Sem código', count: view.indicatorCounts['without-code'] ?? 0, tone: 'copper' as const, icon: Barcode },
    { key: 'recent', label: 'Novos na semana', count: view.indicatorCounts.recent ?? 0, tone: 'brand' as const, icon: Sparkles },
  ]);

  /* Editar e excluir: o mesmo menu de três pontinhos no card e na linha da tabela. */
  function menuOf(item: InventoryItem) {
    return {
      label: `Ações de ${item.name}`,
      items: [
        { id: 'edit', label: 'Editar', icon: Pencil },
        { id: 'delete', label: 'Excluir', icon: Trash2, isDestructive: true, separatorBefore: true },
      ],
    };
  }

  function selectMenu(item: InventoryItem, id: string) {
    if (id === 'delete') return actions.onAskDelete(item);

    actions.onEdit(item);
  }
</script>

<DataView
  data={{
    title: 'Inventário',
    description: 'O que existe no escritório: mobiliário, mercadinho, limpeza e o resto.',
    noun: ['produto', 'produtos'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome, código, onde fica, setor ou responsável' },
    featured: inventoryFeaturedField(view.featuredValue),
    panelFields: inventoryPanelFields(view.panelValues, data.people, data.departments),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum produto cadastrado ainda',
      description: 'Comece pelo que a Manutenção repõe toda semana: café, água, limpeza.',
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
  {#snippet headerActions()}
    <ActionButton data={{ label: 'Cadastrar produto' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Cadastrar produto' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet notice()}
    {#if listState.isTruncated}
      <p class="text-muted-foreground text-xs">
        A lista mostra os primeiros produtos. A busca também procura no servidor para achar o que falta.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleItems as item (item.id)}
      <!-- O cartão de registro do sistema: clicar em qualquer ponto abre a correção; com foto, ela
           entra pequena no lugar do ícone da categoria. Corrigir e excluir moram no menu. -->
      <ContentCard
        data={{
          label: `Editar ${item.name}`,
          title: item.name,
          code: item.code,
          meta: inventoryDetailOf(item),
          status: { label: inventoryCategoryLabel(item.category), tone: 'neutral' },
          tags: item.photoUrl ? [] : [{ label: 'Sem foto' }],
          footer: {
            title: item.userName ?? 'Sem responsável',
            subtitle: `Atualizado em ${formatDate(item.updatedAt ?? item.createdAt)}`,
            person: item.userName ? { id: item.userId, name: item.userName } : null,
          },
          openLabel: 'Editar',
          menu: menuOf(item),
        }}
        ui={{ icon: inventoryCategoryIconOf(item.category), iconTone: 'slate', thumbnailUrl: item.photoUrl, slot: 'inventory-card' }}
        actions={{ onOpen: () => actions.onEdit(item), onMenuSelect: (id) => selectMenu(item, id) }}
      >
        {#snippet notes()}
          {#if item.note}
            <p class="text-muted-foreground line-clamp-2 text-xs">{item.note}</p>
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="inventory-table">
      <Table class="min-w-[880px]">
        <TableHeader>
          <TableRow>
            <TableHead>Produto</TableHead>
            <TableHead>Categoria</TableHead>
            <TableHead>Onde fica</TableHead>
            <TableHead>Responsável</TableHead>
            <TableHead>Atualizado em</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleItems as item (item.id)}
            <!-- A linha inteira abre o item, como o card. -->
            <TableRow aria-label={`Editar ${item.name}`} onOpen={() => actions.onEdit(item)}>
              <TableCell>
                <span class="text-foreground block font-medium">
                  <TableText data={{ text: item.name }} ui={{ className: 'max-w-72' }} />
                </span>
                {#if item.code}
                  <span class="text-muted-foreground block font-mono text-xs">{item.code}</span>
                {/if}
              </TableCell>
              <TableCell>
                <span class="flex flex-wrap items-center gap-1.5">
                  <StatusBadge data={{ label: inventoryCategoryLabel(item.category) }} ui={{ size: 'sm' }} />
                  {#if !item.photoUrl}
                    <StatusBadge data={{ label: 'Sem foto' }} ui={{ size: 'sm' }} />
                  {/if}
                </span>
              </TableCell>
              <TableCell class="text-muted-foreground">
                <TableText data={{ text: placeOf(item) }} ui={{ className: 'max-w-48' }} />
              </TableCell>
              <TableCell>
                {#if item.userName}
                  <span class="flex items-center gap-2">
                    <PersonAvatar name={item.userName} personId={item.userId} ui={{ size: 'sm' }} />
                    <TableText data={{ text: item.userName }} ui={{ className: 'max-w-36' }} />
                  </span>
                {:else}
                  <span class="text-muted-foreground">Sem responsável</span>
                {/if}
              </TableCell>
              <TableCell class="text-muted-foreground text-xs whitespace-nowrap">
                {formatDate(item.updatedAt ?? item.createdAt)}
              </TableCell>
              <TableActionsCell>
                <ActionMenu data={menuOf(item)} ui={{ isIconOnly: true }} actions={{ onSelect: (id) => selectMenu(item, id) }} />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>

<!-- Excluir arquiva, mas some da tela: pergunta antes, com o nome do produto na frase. -->
<ConfirmDialog
  data={{
    title: 'Excluir este produto?',
    description: data.deleting
      ? `"${data.deleting.name}" sai do inventário, com a foto e o extrato guardados. Ele fica em "Removidos", onde dá para desfazer.`
      : '',
    confirmLabel: 'Excluir produto',
    confirmingLabel: 'Excluindo…',
  }}
  ui={{ tone: 'danger' }}
  state={{ isOpen: data.deleting !== null, isConfirming: listState.isDeleting, error: listState.deleteError }}
  actions={{ onConfirm: actions.onConfirmDelete, onCancel: actions.onCancelDelete }}
/>
