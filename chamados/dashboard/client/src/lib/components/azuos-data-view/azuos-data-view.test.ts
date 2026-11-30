import Package from '@lucide/svelte/icons/package';
import PackageX from '@lucide/svelte/icons/package-x';
import { fireEvent, render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type DataViewPaging } from '$lib/hooks/use-data-view/use-data-view.svelte';
import Harness from './azuos-data-view-harness.test.svelte';
import { type AzuosDataViewProps, notFoundTitleOf } from './azuos-data-view.svelte';

const CARD_PAGING: DataViewPaging = {
  layout: 'card',
  scroll: { loaded: 2, totalItems: 2, hasMore: false },
  pages: { page: 1, pageSize: 12, totalItems: 2, totalPages: 1 },
};

const TABLE_PAGING: DataViewPaging = {
  layout: 'table',
  scroll: { loaded: 30, totalItems: 45, hasMore: true },
  pages: { page: 1, pageSize: 12, totalItems: 45, totalPages: 4 },
};

function propsOf(
  over: {
    data?: Partial<AzuosDataViewProps['data']>;
    state?: Partial<AzuosDataViewProps['state']>;
  } = {},
): Omit<AzuosDataViewProps, 'cards' | 'table'> {
  return {
    data: {
      title: 'Depósito',
      description: 'As peças de reposição.',
      noun: ['peça', 'peças'],
      gender: 'feminine',
      cards: [
        { key: 'stock', label: 'Com estoque', value: 1200, icon: Package, tone: 'success' },
        { key: 'out', label: 'Sem estoque', value: 3, icon: PackageX, tone: 'danger' },
      ],
      selectedCardKey: null,
      indicators: [{ key: 'used', label: 'Usadas', count: 4, tone: 'warning' }],
      selectedIndicatorKeys: [],
      search: { value: '', placeholder: 'Nome da peça' },
      featured: {
        key: 'category',
        label: 'Categoria',
        control: 'select',
        ariaLabel: 'Filtrar por categoria',
        allLabel: 'Todas',
        value: '',
        options: [{ value: 'memory', label: 'Memória' }],
      },
      panelFields: [
        {
          key: 'condition',
          label: 'Condição',
          control: 'pills',
          ariaLabel: 'Filtrar por condição',
          allLabel: 'Todas',
          value: '',
          options: [
            { value: 'new', label: 'Nova' },
            { value: 'used', label: 'Usada' },
          ],
        },
      ],
      panelActiveCount: 0,
      paging: CARD_PAGING,
      empty: { title: 'Nenhuma peça cadastrada', description: 'Cadastre a primeira peça.' },
      ...over.data,
    },
    state: {
      isLoading: false,
      error: null,
      isEmpty: false,
      isFilteredOut: false,
      hasFilter: false,
      ...over.state,
    },
    actions: {
      onSearchChange: vi.fn(),
      onFeaturedChange: vi.fn(),
      onPanelFilterChange: vi.fn(),
      onCardToggle: vi.fn(),
      onIndicatorToggle: vi.fn(),
      onClearPanel: vi.fn(),
      onClearAll: vi.fn(),
      onRetry: vi.fn(),
      onPageChange: vi.fn(),
      onLoadMore: vi.fn(),
    },
  };
}

describe('AzuosDataView', () => {
  // feliz
  it('draws the header, the cards, the chips, the filter bar and the cards page', () => {
    render(Harness, { props: { props: propsOf() } });

    expect(screen.getByRole('heading', { name: 'Depósito' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cadastrar peça' })).toBeInTheDocument();
    expect(screen.getByText('Quadro antes dos números')).toBeInTheDocument();
    expect(screen.getByText('1.200')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Usadas 4: filtrar a lista' })).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Filtros de peças' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filtros' })).toBeInTheDocument();
    expect(screen.getByText('Card da peça')).toBeInTheDocument();
    expect(screen.queryByText('Linha da peça')).toBeNull();
  });

  // feliz
  it('filters by a card, a chip and the search', async () => {
    const props = propsOf();
    render(Harness, { props: { props } });

    await fireEvent.click(screen.getByRole('button', { name: /Sem estoque/ }));
    expect(props.actions.onCardToggle).toHaveBeenCalledWith('out');

    await fireEvent.click(screen.getByRole('button', { name: 'Usadas 4: filtrar a lista' }));
    expect(props.actions.onIndicatorToggle).toHaveBeenCalledWith('used');

    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar' }), 'x');
    expect(props.actions.onSearchChange).toHaveBeenLastCalledWith('x');
  });

  // feliz
  it('shows the table with the footer that asks for more when the list is chosen', () => {
    render(Harness, { props: { props: propsOf({ data: { paging: TABLE_PAGING } }) } });

    expect(screen.getByText('Linha da peça')).toBeInTheDocument();
    expect(screen.queryByText('Card da peça')).toBeNull();
    expect(screen.getByRole('button', { name: /Carregar mais/ })).toBeInTheDocument();
  });

  // feliz
  it('puts the board in place of the list when it is chosen', () => {
    render(Harness, { props: { props: propsOf({ state: { isBoard: true } }), withBoard: true } });

    expect(screen.getByText('Quadro das peças')).toBeInTheDocument();
    expect(screen.queryByText('Card da peça')).toBeNull();
  });

  // triste
  it('shows the true empty state, with nothing to clear', () => {
    render(Harness, { props: { props: propsOf({ state: { isEmpty: true } }) } });

    expect(screen.getByText('Nenhuma peça cadastrada')).toBeInTheDocument();
    expect(screen.queryByText('Card da peça')).toBeNull();
  });

  // triste
  it('offers to clear everything when the filters hid every record', async () => {
    const props = propsOf({ state: { isFilteredOut: true, hasFilter: true } });
    render(Harness, { props: { props } });

    expect(screen.getByText('Nenhuma peça encontrada')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(props.actions.onClearAll).toHaveBeenCalledOnce();
  });

  // triste
  it('shows the error with a retry, and the skeleton while loading', async () => {
    const props = propsOf({ state: { error: 'Sem conexão' } });
    const { unmount } = render(Harness, { props: { props } });

    expect(screen.getByText('Sem conexão')).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: /Tentar de novo/ }));
    expect(props.actions.onRetry).toHaveBeenCalledOnce();
    unmount();

    render(Harness, { props: { props: propsOf({ state: { isLoading: true } }) } });
    expect(screen.getByLabelText('Carregando peças')).toHaveAttribute('aria-busy', 'true');
  });

  // feliz
  it('drops the header inside a bigger screen', () => {
    const props = propsOf();
    render(Harness, { props: { props: { ...props, ui: { isSection: true } } } });

    expect(screen.queryByRole('heading', { name: 'Depósito' })).toBeNull();
    expect(screen.getByRole('region', { name: 'Depósito' })).toBeInTheDocument();
  });

  // triste
  it('agrees the "not found" title with the noun', () => {
    expect(notFoundTitleOf(['chamado', 'chamados'], undefined)).toBe('Nenhum chamado encontrado');
    expect(notFoundTitleOf(['peça', 'peças'], 'feminine')).toBe('Nenhuma peça encontrada');
  });
});
