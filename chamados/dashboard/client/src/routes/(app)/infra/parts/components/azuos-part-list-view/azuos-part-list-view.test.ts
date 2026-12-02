import { type Part } from '@template/shared/schemas/part.schema';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type DataViewPaging } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { type PartListView } from '$lib/hooks/use-part-list/use-part-list.svelte';
import PartListViewComponent, {
  partFeaturedField,
  partPanelFields,
} from './azuos-part-list-view.svelte';

function part(over: Partial<Part> = {}): Part {
  return {
    id: 1,
    name: 'SSD 240 GB Kingston',
    category: 'ssd',
    condition: 'new',
    balance: 3,
    createdAt: '2026-09-01T12:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function pagingOf(layout: 'card' | 'table', total: number): DataViewPaging {
  return {
    layout,
    scroll: { loaded: total, totalItems: total, hasMore: false },
    pages: { page: 1, pageSize: 12, totalItems: total, totalPages: 1 },
  };
}

function viewOf(over: Partial<PartListView> = {}): PartListView {
  return {
    paging: pagingOf('card', 1),
    search: '',
    featuredValue: '',
    panelValues: { condition: '', createdIn: '' },
    panelActiveCount: 0,
    cardKey: null,
    cardCounts: { 'in-stock': 7, 'out-of-stock': 1, linked: 0, recent: 2 },
    indicatorKeys: [],
    indicatorCounts: { 'last-one': 1, 'edited-recently': 0 },
    ...over,
  };
}

function actionsOf() {
  return {
    onSearchChange: vi.fn(),
    onFeaturedChange: vi.fn(),
    onPanelFilterChange: vi.fn(),
    onClearPanel: vi.fn(),
    onCardToggle: vi.fn(),
    onIndicatorToggle: vi.fn(),
    onClearAll: vi.fn(),
    onPageChange: vi.fn(),
    onLoadMore: vi.fn(),
    onRetry: vi.fn(),
    onRegister: vi.fn(),
    onEdit: vi.fn(),
    onMove: vi.fn(),
    onDispose: vi.fn(),
    onOpenLedger: vi.fn(),
  };
}

const settled = {
  isLoading: false,
  isRefetching: false,
  isEmpty: false,
  isFilteredOut: false,
  hasFilter: false,
  isTruncated: false,
  error: null as string | null,
};

function renderView(
  over: {
    parts?: Part[];
    view?: Partial<PartListView>;
    state?: Partial<typeof settled>;
    total?: number;
  } = {},
) {
  const parts = over.parts ?? [part()];
  const actions = actionsOf();
  render(PartListViewComponent, {
    props: {
      data: {
        parts,
        visibleParts: parts,
        total: over.total ?? parts.length,
        fetched: parts.length,
        shelfUnits: 23,
        view: viewOf(over.view),
      },
      state: { ...settled, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosPartListView — the data screen', () => {
  // feliz
  it('shows the four cards, the shelf total and the chips, and filters by them', async () => {
    const actions = renderView();

    expect(screen.getByText('23 na prateleira')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Sem estoque 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('out-of-stock');

    await userEvent.click(
      screen.getByRole('button', { name: 'Só uma na prateleira 1: filtrar a lista' }),
    );
    expect(actions.onIndicatorToggle).toHaveBeenCalledWith('last-one');
  });

  // feliz
  it('offers the category beside the search and the rest in the panel', () => {
    expect(partFeaturedField('ssd')).toMatchObject({
      key: 'category',
      control: 'select',
      value: 'ssd',
    });
    expect(partPanelFields({ condition: 'used' }).map((field) => [field.key, field.value])).toEqual(
      [
        ['condition', 'used'],
        ['createdIn', ''],
      ],
    );
  });

  // feliz
  it('opens the ledger from the card, moves from its footer and edits from its menu', async () => {
    const actions = renderView({ parts: [part(), part({ id: 2, name: 'Fone', balance: 0 })] });

    await userEvent.click(
      screen.getByRole('button', { name: /Ver o histórico de SSD 240 GB Kingston/ }),
    );
    expect(actions.onOpenLedger).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));

    const [entry] = screen.getAllByRole('button', { name: 'Entrada' });
    await userEvent.click(entry!);
    expect(actions.onMove).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }), 'in');

    /* Sem saldo, não há saída nem descarte. */
    expect(screen.getAllByRole('button', { name: 'Saída' })[1]).toBeDisabled();
    expect(screen.getAllByRole('button', { name: 'Descartar' })[1]).toBeDisabled();

    const [dispose] = screen.getAllByRole('button', { name: 'Descartar' });
    await userEvent.click(dispose!);
    expect(actions.onDispose).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));
  });

  // feliz
  it('opens the ledger from the whole row of the table, and the row menu does its own action', async () => {
    const actions = renderView({ view: { paging: pagingOf('table', 1) } });

    /* O contêiner externo não pode ter overflow-x-auto para não cortar o shadow-card da tabela. */
    const wrapper = document.querySelector('[data-slot="part-table-desktop"]') as HTMLElement;
    expect(wrapper).not.toHaveClass('overflow-x-auto');
    expect(wrapper.querySelector('[data-slot="table-surface"]')).toHaveClass('shadow-card');
    expect(wrapper.querySelector('[data-slot="table-container"]')).toHaveClass('overflow-x-auto');

    await userEvent.click(screen.getByRole('row', { name: /Ver o histórico de SSD/ }));
    expect(actions.onOpenLedger).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Ações de SSD 240 GB Kingston' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Descartar' }));
    expect(actions.onDispose).toHaveBeenCalledWith(expect.objectContaining({ id: 1 }));

    await userEvent.click(screen.getByRole('button', { name: 'Ações de SSD 240 GB Kingston' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Corrigir' }));
    expect(actions.onEdit).toHaveBeenCalledOnce();
    expect(actions.onOpenLedger).toHaveBeenCalledOnce();
  });

  // triste
  it('keeps a part with an empty shelf on the list, marked in the strip', () => {
    renderView({ parts: [part({ balance: 0 })] });

    const card = screen.getByRole('button', { name: /Ver o histórico de SSD/ }).closest('[data-slot]') as HTMLElement;
    expect(within(card.parentElement as HTMLElement).getByText('Sem estoque')).toBeInTheDocument();
  });

  // triste
  it('says the list was cut instead of hiding it', () => {
    renderView({ total: 340, state: { isTruncated: true } });

    expect(screen.getByText(/Vieram 1 de 340 peças/)).toBeInTheDocument();
  });

  // triste
  it('separates an empty storeroom from a filter that hid everything', async () => {
    const empty = renderView({ parts: [], state: { isEmpty: true } });
    expect(screen.getByText('Nenhuma peça cadastrada')).toBeInTheDocument();
    await userEvent.click(screen.getAllByRole('button', { name: 'Cadastrar peça' }).at(-1)!);
    expect(empty.onRegister).toHaveBeenCalled();
  });

  // triste
  it('offers to clear everything when the filters hid every part', async () => {
    const actions = renderView({ parts: [], state: { isFilteredOut: true, hasFilter: true } });

    expect(screen.getByText('Nenhuma peça encontrada')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(actions.onClearAll).toHaveBeenCalledOnce();
  });

  // triste
  it('shows the reason the storeroom did not load', () => {
    renderView({ state: { error: 'Banco fora do ar.' } });

    expect(screen.getByText('Banco fora do ar.')).toBeInTheDocument();
  });
});
