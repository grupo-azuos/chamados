import { render } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { page } from '$app/state';
import Harness from './use-data-view-harness.test.svelte';
import {
  dataViewListStateOf,
  type DataViewConfig,
  type DataViewModel,
  type DataViewOptions,
  parseSavedValues,
  serverSearchOf,
  withSavedValues,
} from './use-data-view.svelte';

/* Cards por padrão: cada teste diz se a pessoa escolheu a lista e se a tela é estreita. */
const screen = vi.hoisted(() => ({ forceCards: true, isNarrow: false }));
vi.mock('$lib/hooks/use-table-view/use-table-view.svelte', () => ({
  useTableViewModel: () => ({
    get view() {
      return screen.forceCards ? 'cards' : 'auto';
    },
    get forceCards() {
      return screen.forceCards;
    },
    actions: { onToggle: () => undefined },
  }),
}));
vi.mock('$lib/hooks/use-media-query/use-media-query.svelte', () => ({
  XL_BREAKPOINT: 1280,
  useMediaQuery: () => ({
    get current() {
      return screen.isNarrow;
    },
  }),
}));

type Row = { id: number; title: string; owner: string; status: 'open' | 'done'; late: boolean };

const ROWS: Row[] = [
  { id: 1, title: 'Relatório de vendas', owner: 'Ana', status: 'open', late: true },
  { id: 2, title: 'Ligar para o cliente', owner: 'Bruno', status: 'open', late: false },
  { id: 3, title: 'Relatório de caixa', owner: 'Ana', status: 'done', late: false },
  { id: 4, title: 'Conferir notas', owner: 'Caio', status: 'done', late: true },
];

const CONFIG: DataViewConfig<Row> = {
  searchFieldsOf: (row) => [row.title, row.owner],
  cards: [
    { key: 'open', matches: (row) => row.status === 'open' },
    { key: 'done', matches: (row) => row.status === 'done' },
  ],
  indicators: [{ key: 'late', matches: (row) => row.late }],
  featuredFilter: { key: 'owner', defaultValue: '', matches: (row, value) => row.owner === value },
  panelFilters: [
    { key: 'title', defaultValue: 'all', matches: (row, value) => row.title.startsWith(value) },
  ],
};

const OPENS_OPEN: DataViewConfig<Row> = {
  ...CONFIG,
  panelFilters: [
    {
      key: 'status',
      defaultValue: '',
      initialValue: 'open',
      matches: (row, value) => row.status === value,
    },
  ],
};

const ids = (rows: Row[]) => rows.map((row) => row.id);

function mount(
  rows: Row[] = ROWS,
  config: DataViewConfig<Row> = CONFIG,
  options?: DataViewOptions,
): DataViewModel<Row> {
  let model!: DataViewModel<Row>;
  render(Harness, {
    props: { getRows: () => rows, config, options, onReady: (ready) => (model = ready) },
  });

  return model;
}

/** Uma ação e o que ela mudou, já desenhado. */
function act(run: () => void) {
  run();
  flushSync();
}

beforeEach(() => {
  window.localStorage.clear();
  window.sessionStorage.clear();
  (page as { data: Record<string, unknown> }).data = { user: { id: 'u-1' } };
  page.url = new URL('http://localhost:5173/');
});

afterEach(() => {
  screen.forceCards = true;
  screen.isNarrow = false;
});

describe('useDataView', () => {
  // feliz
  it('opens with everything, on cards, with the counts of each card and indicator', () => {
    const view = mount();

    expect(ids(view.data.rows)).toEqual([1, 2, 3, 4]);
    expect(view.data.paging.layout).toBe('card');
    expect(view.data.cardCounts).toEqual({ open: 2, done: 2 });
    expect(view.data.indicatorCounts).toEqual({ late: 2 });
    expect(view.state.hasFilter).toBe(false);
  });

  // feliz
  it('searches several terms across the fields', () => {
    const view = mount();

    act(() => view.actions.onSearchChange('ana relatorio'));

    expect(ids(view.data.rows)).toEqual([1, 3]);
    expect(view.state.hasFilter).toBe(true);
  });

  // feliz
  it('filters by the chosen card and clears it on a second click', () => {
    const view = mount();

    act(() => view.actions.onCardToggle('done'));
    expect(ids(view.data.rows)).toEqual([3, 4]);
    expect(view.data.cardKey).toBe('done');
    /* Os outros cards continuam contando: o card escolhido não entra na conta deles. */
    expect(view.data.cardCounts).toEqual({ open: 2, done: 2 });

    act(() => view.actions.onCardToggle('done'));
    expect(view.data.cardKey).toBeNull();
    expect(view.data.rows).toHaveLength(4);
  });

  // feliz
  it('adds a marked indicator to the other filters', () => {
    const view = mount();

    act(() => view.actions.onCardToggle('open'));
    act(() => view.actions.onIndicatorToggle('late'));

    expect(ids(view.data.rows)).toEqual([1]);
    expect(view.data.indicatorKeys).toEqual(['late']);
    /* O indicador conta dentro do card escolhido; o card conta dentro do indicador marcado. */
    expect(view.data.indicatorCounts).toEqual({ late: 1 });
    expect(view.data.cardCounts).toEqual({ open: 1, done: 1 });

    act(() => view.actions.onIndicatorToggle('late'));
    expect(view.data.indicatorKeys).toEqual([]);
  });

  // feliz
  it('counts the panel filters out of their default and clears only them', () => {
    const view = mount();

    act(() => view.actions.onFeaturedChange('Ana'));
    act(() => view.actions.onPanelFilterChange('title', 'Relatório de c'));

    expect(ids(view.data.rows)).toEqual([3]);
    expect(view.data.panelActiveCount).toBe(1);

    act(() => view.actions.onClearPanel());
    expect(view.data.panelActiveCount).toBe(0);
    expect(view.data.featuredValue).toBe('Ana');
    expect(ids(view.data.rows)).toEqual([1, 3]);
  });

  // feliz
  it('opens already cut by a filter with an opening value, and "clear all" shows everything', () => {
    const view = mount(ROWS, OPENS_OPEN);

    expect(ids(view.data.rows)).toEqual([1, 2]);
    expect(view.data.panelActiveCount).toBe(1);
    expect(view.state.hasFilter).toBe(true);

    act(() => view.actions.onClearAll());
    expect(ids(view.data.rows)).toEqual([1, 2, 3, 4]);
    expect(view.data.panelActiveCount).toBe(0);
  });

  // triste
  it('does not bring the opening value back when only the panel is cleared', () => {
    const view = mount(ROWS, OPENS_OPEN);

    act(() => view.actions.onClearPanel());
    expect(view.data.panelValues).toEqual({ status: '' });
    expect(ids(view.data.rows)).toEqual([1, 2, 3, 4]);
  });

  // feliz
  it('pages the cards and goes back to the first page on a new filter', () => {
    const many = Array.from({ length: 30 }, (_, index) => ({ ...ROWS[0]!, id: index + 1 }));
    const view = mount(many);

    act(() => view.actions.onPageChange(2));
    expect(view.data.paging.pages.page).toBe(2);
    expect(view.data.visibleRows).toHaveLength(12);

    act(() => view.actions.onPageChange(9));
    expect(view.data.paging.pages.page).toBe(3);

    act(() => view.actions.onSearchChange('vendas'));
    expect(view.data.paging.pages.page).toBe(1);
  });

  // feliz
  it('scrolls the list when the person chose it on a computer', () => {
    screen.forceCards = false;
    const many = Array.from({ length: 45 }, (_, index) => ({ ...ROWS[0]!, id: index + 1 }));
    const view = mount(many);

    expect(view.data.paging.layout).toBe('table');
    expect(view.data.visibleRows).toHaveLength(30);
    expect(view.data.paging.scroll.hasMore).toBe(true);

    act(() => view.actions.onLoadMore());
    expect(view.data.visibleRows).toHaveLength(45);
    expect(view.data.paging.scroll.hasMore).toBe(false);
  });

  // triste
  it('stays on cards on a narrow screen, even when the person chose the list', () => {
    screen.forceCards = false;
    screen.isNarrow = true;

    expect(mount().data.paging.layout).toBe('card');
  });

  // triste
  it('shows nothing when the filters exclude every row, and clears all at once', () => {
    const view = mount();

    act(() => view.actions.onSearchChange('compras'));
    act(() => view.actions.onIndicatorToggle('late'));
    expect(view.data.rows).toEqual([]);

    act(() => view.actions.onClearAll());
    expect(view.data.rows).toHaveLength(4);
    expect(view.data.search).toBe('');
    expect(view.data.indicatorKeys).toEqual([]);
    expect(view.state.hasFilter).toBe(false);
  });

  // feliz
  it('tells each change of the cut, for the screens that also filter on the server', () => {
    const onChange = vi.fn();
    const view = mount(ROWS, CONFIG, { onChange });

    expect(view.current.featured).toBe('');
    act(() => view.actions.onFeaturedChange('Ana'));

    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ featured: 'Ana' }));
    expect(view.current.featured).toBe('Ana');
  });

  // feliz
  it('opens with the card the address asked for, and ignores an unknown one', () => {
    expect(mount(ROWS, CONFIG, { initialCardKey: 'done' }).data.cardKey).toBe('done');
    expect(mount(ROWS, CONFIG, { initialCardKey: 'nope' }).data.cardKey).toBeNull();
  });

  // triste
  it('works with an empty list', () => {
    const view = mount([]);

    expect(view.data.rows).toEqual([]);
    expect(view.data.cardCounts).toEqual({ open: 0, done: 0 });
    expect(view.data.paging.pages.totalPages).toBe(1);
  });
});

describe('useDataView that remembers the filters', () => {
  const remember: DataViewOptions = { persist: { screen: 'things' } };

  // feliz
  it('opens with the filters chosen on the last visit', () => {
    const first = mount(ROWS, OPENS_OPEN, remember);
    act(() => first.actions.onFeaturedChange('Ana'));
    act(() => first.actions.onPanelFilterChange('status', 'done'));

    const again = mount(ROWS, OPENS_OPEN, remember);

    expect(again.data.featuredValue).toBe('Ana');
    expect(ids(again.data.rows)).toEqual([3]);
  });

  // feliz
  it('lets the address win over the saved value', () => {
    const first = mount(ROWS, OPENS_OPEN, remember);
    act(() => first.actions.onFeaturedChange('Ana'));
    page.url = new URL('http://localhost:5173/?owner=Caio');

    const linked = mount(ROWS, OPENS_OPEN, {
      persist: {
        screen: 'things',
        fromUrl: (params) => (params.get('owner') ? { owner: params.get('owner')! } : null),
      },
    });

    expect(linked.data.featuredValue).toBe('Caio');
  });

  // triste
  it('saves the cleared state, so the reload shows what was on screen', () => {
    const first = mount(ROWS, OPENS_OPEN, remember);
    act(() => first.actions.onFeaturedChange('Ana'));
    act(() => first.actions.onClearAll());

    const again = mount(ROWS, OPENS_OPEN, remember);

    /* "Limpar" volta ao "não filtra" — e não ao valor de abertura. */
    expect(again.data.featuredValue).toBe('');
    expect(again.data.panelValues.status).toBe('');
    expect(again.data.rows).toHaveLength(4);
  });

  // triste
  it('opens with the screen defaults when nothing (or garbage) was saved', () => {
    expect(parseSavedValues('não é objeto')).toBeNull();
    expect(parseSavedValues({ status: 7, owner: 'Ana' })).toEqual({ owner: 'Ana' });

    const view = mount(ROWS, OPENS_OPEN, remember);

    expect(view.data.panelValues.status).toBe('open');
    expect(ids(view.data.rows)).toEqual([1, 2]);
  });

  // feliz
  it('turns the saved value into the opening value of each filter', () => {
    const config = withSavedValues(OPENS_OPEN, { status: 'done' });

    expect(config.panelFilters[0]?.initialValue).toBe('done');
    expect(config.featuredFilter?.initialValue).toBeUndefined();
  });

  // feliz
  it('remembers the chosen card filter and indicator chips across visits, and forgets them when deselected or cleared', () => {
    const first = mount(ROWS, CONFIG, remember);
    act(() => first.actions.onCardToggle('done'));
    act(() => first.actions.onIndicatorToggle('late'));

    const again = mount(ROWS, CONFIG, remember);
    expect(again.data.cardKey).toBe('done');
    expect(again.data.indicatorKeys).toEqual(['late']);
    expect(ids(again.data.rows)).toEqual([4]);

    /* Limpar só o painel não apaga o card nem os indicadores salvos. */
    act(() => again.actions.onClearPanel());
    const afterPanelClear = mount(ROWS, CONFIG, remember);
    expect(afterPanelClear.data.cardKey).toBe('done');
    expect(afterPanelClear.data.indicatorKeys).toEqual(['late']);

    /* Clicar de novo no card desmarca e grava a desmarcação. */
    act(() => afterPanelClear.actions.onCardToggle('done'));
    const unchecked = mount(ROWS, CONFIG, remember);
    expect(unchecked.data.cardKey).toBeNull();
    expect(unchecked.data.indicatorKeys).toEqual(['late']);

    /* "Limpar tudo" limpa card e indicadores salvos. */
    act(() => unchecked.actions.onClearAll());
    const cleared = mount(ROWS, CONFIG, remember);
    expect(cleared.data.cardKey).toBeNull();
    expect(cleared.data.indicatorKeys).toEqual([]);
  });

  // feliz
  it('lets a card requested by the URL win over the saved card and indicators', () => {
    const first = mount(ROWS, CONFIG, remember);
    act(() => first.actions.onCardToggle('done'));
    act(() => first.actions.onIndicatorToggle('late'));

    const linked = mount(ROWS, CONFIG, { ...remember, initialCardKey: 'open' });
    expect(linked.data.cardKey).toBe('open');
    expect(linked.data.indicatorKeys).toEqual([]);
    expect(ids(linked.data.rows)).toEqual([1, 2]);
  });

  // triste
  it('ignores unknown saved card keys and broken saved indicator lists', () => {
    window.localStorage.setItem(
      'azuos:filters:v1:u-1',
      JSON.stringify({
        version: 1,
        screens: {
          'things-view': {
            __cardKey: 'unknown-card',
            __indicatorKeys: '{broken-json',
          },
        },
      }),
    );

    const view = mount(ROWS, CONFIG, remember);
    expect(view.data.cardKey).toBeNull();
    expect(view.data.indicatorKeys).toEqual([]);
  });
});

describe('useDataView that remembers the card page when returning from a card', () => {
  const many = Array.from({ length: 30 }, (_, index) => ({ ...ROWS[0]!, id: index + 1 }));

  // feliz
  it('restores the chosen card page when returning to the screen, even without persisted filters', () => {
    page.url = new URL('http://localhost:5173/infra/tasks');
    const first = mount(many);
    act(() => first.actions.onPageChange(3));
    expect(first.data.paging.pages.page).toBe(3);

    const returned = mount(many);

    expect(returned.data.paging.pages.page).toBe(3);
    expect(ids(returned.data.visibleRows)).toEqual([25, 26, 27, 28, 29, 30]);
  });

  // feliz
  it('keeps the saved card page after async data finishes loading on return', async () => {
    page.url = new URL('http://localhost:5173/infra/tickets');
    const persist: DataViewOptions = { persist: { screen: 'infra-tickets-data' } };
    const first = mount(many, CONFIG, persist);
    act(() => first.actions.onPageChange(2));

    let returned!: DataViewModel<Row>;
    const rendered = render(Harness, {
      props: {
        getRows: () => [],
        config: CONFIG,
        options: persist,
        onReady: (ready) => (returned = ready),
      },
    });
    expect(returned.data.paging.pages.page).toBe(1);

    await rendered.rerender({
      getRows: () => many,
      config: CONFIG,
      options: persist,
      onReady: (ready) => (returned = ready),
    });

    expect(returned.data.paging.pages.page).toBe(2);
    expect(ids(returned.data.visibleRows)).toEqual([13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);
  });

  // feliz
  it('keeps pages isolated across different screens and URL query cuts', () => {
    page.url = new URL('http://localhost:5173/infra/computers');
    const first = mount(many, CONFIG, { persist: { screen: 'computers' } });
    act(() => first.actions.onPageChange(3));

    /* Um corte vindo do painel (`?healthStatus=critical`) abre na página 1 sem herdar a página 3. */
    page.url = new URL('http://localhost:5173/infra/computers?healthStatus=critical');
    const filtered = mount(many, CONFIG, { persist: { screen: 'computers' } });
    expect(filtered.data.paging.pages.page).toBe(1);

    act(() => filtered.actions.onPageChange(2));
    expect(mount(many, CONFIG, { persist: { screen: 'computers' } }).data.paging.pages.page).toBe(2);

    page.url = new URL('http://localhost:5173/infra/computers');
    expect(mount(many, CONFIG, { persist: { screen: 'computers' } }).data.paging.pages.page).toBe(3);
  });

  // triste
  it('clears the saved page when a filter changes and clamps if the list shrank while away', () => {
    page.url = new URL('http://localhost:5173/system/projects');
    const first = mount(many);
    act(() => first.actions.onPageChange(3));
    act(() => first.actions.onSearchChange('vendas'));

    /* Alterar filtro limpa a página salva: ao voltar, continua na 1. */
    expect(mount(many).data.paging.pages.page).toBe(1);

    /* Se a lista encolher enquanto a pessoa estava no card, cai na última página existente. */
    const second = mount(many);
    act(() => second.actions.onPageChange(3));
    const shrunk = mount(many.slice(0, 15));
    expect(shrunk.data.paging.pages.page).toBe(2);
    expect(ids(shrunk.data.visibleRows)).toEqual([13, 14, 15]);
  });
});

describe('serverSearchOf', () => {
  // feliz
  it('sends the longest term to the server when the list came cut', () => {
    expect(serverSearchOf({ search: 'ana relatório', isTruncated: true, current: '' })).toBe(
      'relatorio',
    );
  });

  // feliz
  it('keeps searching on the server until the search is cleared', () => {
    expect(serverSearchOf({ search: 'caixa', isTruncated: false, current: 'relatorio' })).toBe(
      'caixa',
    );
    expect(serverSearchOf({ search: '', isTruncated: false, current: 'relatorio' })).toBe('');
  });

  // triste
  it('searches only on screen when the whole list came', () => {
    expect(serverSearchOf({ search: 'ana relatório', isTruncated: false, current: '' })).toBe('');
  });
});

describe('dataViewListStateOf', () => {
  const settled = (items: number[], total = items.length) => ({
    isPending: false,
    isSuccess: true,
    isRefetching: false,
    data: { items, total },
  });

  // feliz
  it('says the list came cut when more exist than came', () => {
    const state = dataViewListStateOf({
      query: settled([1, 2], 500),
      filteredCount: 2,
      hasFilter: false,
    });

    expect(state.isTruncated).toBe(true);
    expect(state.isEmpty).toBe(false);
  });

  // feliz
  it('tells a true empty list from a filter that hid everything', () => {
    expect(
      dataViewListStateOf({ query: settled([]), filteredCount: 0, hasFilter: false }).isEmpty,
    ).toBe(true);
    const hidden = dataViewListStateOf({ query: settled([1]), filteredCount: 0, hasFilter: true });
    expect(hidden.isEmpty).toBe(false);
    expect(hidden.isFilteredOut).toBe(true);
  });

  // triste
  it('is neither empty nor filtered out while still loading', () => {
    const state = dataViewListStateOf({
      query: { isPending: true, isSuccess: false, isRefetching: false, data: undefined },
      filteredCount: 0,
      hasFilter: true,
    });

    expect(state.isLoading).toBe(true);
    expect(state.isEmpty).toBe(false);
    expect(state.isFilteredOut).toBe(false);
  });
});
