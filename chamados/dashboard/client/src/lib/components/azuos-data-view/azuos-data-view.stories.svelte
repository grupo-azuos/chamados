<script module lang="ts">
  import Layers from '@lucide/svelte/icons/layers';
  import Package from '@lucide/svelte/icons/package';
  import PackageCheck from '@lucide/svelte/icons/package-check';
  import PackageX from '@lucide/svelte/icons/package-x';
  import Recycle from '@lucide/svelte/icons/recycle';
  import Sparkles from '@lucide/svelte/icons/sparkles';
  import Warehouse from '@lucide/svelte/icons/warehouse';
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type ComponentProps } from 'svelte';
  import { fn } from 'storybook/test';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
  } from '$lib/components/azuos-table/azuos-table';
  import { type DataViewPaging } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import DataView from './azuos-data-view.svelte';

  /* Dados inventados: um depósito de peças qualquer. */
  const parts = Array.from({ length: 12 }, (_, index) => ({
    id: index + 1,
    name: `Peça de exemplo ${index + 1}`,
    balance: index % 4 === 0 ? 0 : index * 2,
  }));

  const cardPaging: DataViewPaging = {
    layout: 'card',
    scroll: { loaded: 12, totalItems: 30, hasMore: true },
    pages: { page: 1, pageSize: 12, totalItems: 30, totalPages: 3 },
  };

  const base = {
    data: {
      title: 'Depósito',
      description: 'As peças de reposição que a TI tem em mãos.',
      noun: ['peça', 'peças'] as [string, string],
      gender: 'feminine' as const,
      cards: [
        { key: 'all', label: 'Tipos de peça', value: 30, icon: Layers, tone: 'brand' as const },
        { key: 'in', label: 'Com estoque', value: 22, icon: PackageCheck, tone: 'success' as const },
        { key: 'out', label: 'Sem estoque', value: 8, icon: PackageX, tone: 'danger' as const, hint: 'podem precisar de compra' },
        { key: 'used', label: 'Usadas', value: 5, icon: Recycle, tone: 'warning' as const },
      ],
      selectedCardKey: null,
      indicators: [
        { key: 'new', label: 'Novas', count: 17, tone: 'brand' as const, icon: Sparkles },
        { key: 'linked', label: 'Ligadas a chamado', count: 3, tone: 'plum' as const, icon: Package },
      ],
      selectedIndicatorKeys: [],
      search: { value: '', placeholder: 'Nome da peça' },
      featured: {
        key: 'category',
        label: 'Categoria',
        control: 'select' as const,
        ariaLabel: 'Filtrar por categoria',
        allLabel: 'Todas as categorias',
        value: '',
        options: [
          { value: 'memory', label: 'Memória' },
          { value: 'disk', label: 'Disco' },
        ],
      },
      panelFields: [
        {
          key: 'condition',
          label: 'Condição',
          control: 'pills' as const,
          ariaLabel: 'Filtrar por condição',
          allLabel: 'Novas e usadas',
          value: '',
          options: [
            { value: 'new', label: 'Nova' },
            { value: 'used', label: 'Usada' },
          ],
        },
      ],
      panelActiveCount: 0,
      paging: cardPaging,
      empty: { title: 'Nenhuma peça cadastrada', description: 'Cadastre a primeira peça para começar.' },
    },
    ui: { icon: Warehouse },
    state: { isLoading: false, error: null, isEmpty: false, isFilteredOut: false, hasFilter: false },
    actions: {
      onSearchChange: fn(),
      onFeaturedChange: fn(),
      onPanelFilterChange: fn(),
      onCardToggle: fn(),
      onIndicatorToggle: fn(),
      onClearPanel: fn(),
      onClearAll: fn(),
      onRetry: fn(),
      onPageChange: fn(),
      onLoadMore: fn(),
    },
  };

  type Args = Omit<ComponentProps<typeof DataView>, 'cards' | 'table'>;

  const { Story } = defineMeta({
    title: 'Componentes/DataView',
    component: DataView,
    tags: ['autodocs'],
    parameters: { layout: 'padded' },
  });
</script>

{#snippet template(args: Args)}
  <DataView {...args}>
    {#snippet headerActions()}
      <ActionButton data={{ label: 'Cadastrar peça' }} actions={{ onClick: () => {} }} />
    {/snippet}
    {#snippet cards()}
      {#each parts as part (part.id)}
        <ContentCard
          data={{
            label: `Abrir ${part.name}`,
            title: part.name,
            metrics: [{ key: 'balance', label: 'Na prateleira', value: String(part.balance) }],
          }}
          ui={{ icon: Package, iconTone: part.balance === 0 ? 'danger' : 'success' }}
          actions={{ onOpen: () => {} }}
        />
      {/each}
    {/snippet}
    {#snippet table()}
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Peça</TableHead>
            <TableHead>Na prateleira</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each parts as part (part.id)}
            <TableRow onOpen={() => {}}>
              <TableCell>{part.name}</TableCell>
              <TableCell>{part.balance}</TableCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    {/snippet}
  </DataView>
{/snippet}

<!-- O padrão: cards principais, selos, a barra com busca, destaque e "Filtros", e os cards. -->
<Story name="Default" args={base} {template} />

<!-- Um card escolhido, um selo marcado e um filtro do painel valendo. -->
<Story
  name="Filtered"
  args={{
    ...base,
    data: { ...base.data, selectedCardKey: 'out', selectedIndicatorKeys: ['new'], panelActiveCount: 1 },
    state: { ...base.state, hasFilter: true },
  }}
  {template}
/>

<!-- A lista: a tabela com a linha inteira clicável e o rodapé que pede mais ao rolar. -->
<Story
  name="Table"
  args={{
    ...base,
    data: { ...base.data, paging: { ...cardPaging, layout: 'table' as const, scroll: { loaded: 12, totalItems: 30, hasMore: true } } },
  }}
  {template}
/>

<Story name="Loading" args={{ ...base, state: { ...base.state, isLoading: true } }} {template} />

<Story name="Empty" args={{ ...base, state: { ...base.state, isEmpty: true } }} {template} />

<!-- Caso limite: o filtro escondeu tudo — o "Limpar filtros" mora no aviso. -->
<Story
  name="FilteredOut"
  args={{ ...base, data: { ...base.data, search: { value: 'nada', placeholder: 'Nome da peça' } }, state: { ...base.state, isFilteredOut: true, hasFilter: true } }}
  {template}
/>

<Story name="Error" args={{ ...base, state: { ...base.state, error: 'A API não respondeu.' } }} {template} />

<!-- Dentro de uma tela maior (uma aba): sem o cabeçalho. -->
<Story name="AsSection" args={{ ...base, ui: { isSection: true } }} {template} />
