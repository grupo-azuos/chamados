import { page as currentPage } from '$app/state';
import {
  longestSearchTerm,
  matchesAdvancedSearch,
  type SearchableValue,
} from '@template/shared/domain/advanced-search.util';
import { get } from 'svelte/store';

import { type ListLayout } from '$lib/components/azuos-list-toolbar/azuos-list-toolbar.svelte';
import { CARD_PAGE_SIZE, cardPageCountOf } from '$lib/hooks/use-card-page/use-card-page.svelte';
import { useMediaQuery, XL_BREAKPOINT } from '$lib/hooks/use-media-query/use-media-query.svelte';
import { persistedFilterStore } from '$lib/hooks/use-persisted-filters/use-persisted-filters.svelte';
import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
import {
  clearCardPage,
  loadCardPage,
  saveCardPage,
} from '$lib/utils/card-page-storage.util';

/**
 * O ESTADO DE TODA TELA DE DADOS do grupo (skill `ui-standards`, "Tela de dados") — e o recorte da
 * lista que sai dele. Nada aqui busca dado: o hook da tela entrega a lista que a API mandou e a
 * DEFINIÇÃO da tela (que campos a busca olha, quais são os cards, os indicadores e os filtros), e
 * recebe de volta a lista filtrada, as contagens, a página e as ações.
 *
 * É o `useDataView` do template (React), com o mesmo comportamento, em runes.
 *
 * O que a pessoa liga, e como cada coisa soma com as outras (todas valem juntas — E):
 * - a BUSCA avançada (`advanced-search.util`): cada termo em algum dos campos do registro;
 * - o FILTRO EM DESTAQUE, à vista na barra (o mais usado da tela: o responsável, o departamento);
 * - os FILTROS DO PAINEL ("Todos os filtros"), cada um com o seu valor padrão — o botão "Filtros"
 *   conta quantos saíram do padrão;
 * - o CARD PRINCIPAL escolhido (um só por vez): clicar filtra, clicar de novo tira;
 * - os INDICADORES marcados (vários): clicar marca, clicar de novo desmarca.
 *
 * As CONTAGENS dizem o que o clique vai mostrar, sem se anular:
 * - cada card conta o que casa com a busca, os filtros e os indicadores marcados — ignorando o
 *   card escolhido, senão os outros cards virariam zero no primeiro clique;
 * - cada indicador conta o que casa com a busca, os filtros e o card escolhido — ignorando os
 *   outros indicadores, para o número de um não depender da ordem em que se clicou.
 *
 * O MODO (Cards ou Lista) é a preferência do sistema (`use-table-view`, cards por padrão; abaixo de
 * `xl`, sempre cards). Os cards andam por PÁGINA (`CARD_PAGE_SIZE`); a lista CRESCE ao rolar. A
 * página escolhida fica guardada na aba (`sessionStorage`) por tela e endereço, para que abrir um
 * card e clicar em "Voltar" devolva a pessoa à mesma página. Toda troca de filtro volta à primeira
 * página e limpa a página salva: na página 5 de um recorte que agora tem duas, a lista pareceria
 * vazia.
 *
 * LEMBRAR OS FILTROS (`options.persist`): o valor de cada filtro (o em destaque, os do painel, o
 * card escolhido e os indicadores marcados) é guardado por pessoa (`persistedFilterStore`) e volta
 * no F5 e ao retornar de um item. O endereço (`fromUrl` e `initialCardKey`, ex.: o card do Painel
 * que traz `?status=open`) ganha do guardado. Só a busca textual não se guarda: é recorte do momento.
 */

/** Um recorte sim/não: o card principal ou o indicador. */
export type DataViewToggleDef<TRow> = { key: string; matches: (row: TRow) => boolean };

/** Um filtro de escolha: o valor padrão é o "não filtra" (normalmente `''`, "Todas"). */
export type DataViewFilterDef<TRow> = {
  key: string;
  defaultValue: string;
  /**
   * O valor com que a tela ABRE, quando não é o "não filtra" (ex.: a tela que abre só com as
   * ativas). Conta como filtro ligado, e "Limpar tudo" volta ao `defaultValue`.
   */
  initialValue?: string;
  matches: (row: TRow, value: string) => boolean;
};

export type DataViewConfig<TRow> = {
  /** Os campos que a busca olha (nome, código, apelido, responsável, departamento…). */
  searchFieldsOf: (row: TRow) => readonly SearchableValue[];
  cards: readonly DataViewToggleDef<TRow>[];
  indicators: readonly DataViewToggleDef<TRow>[];
  /** O filtro à vista na barra, ao lado da busca. */
  featuredFilter?: DataViewFilterDef<TRow>;
  /** Os filtros do painel "Todos os filtros". */
  panelFilters: readonly DataViewFilterDef<TRow>[];
};

export type DataViewState = {
  search: string;
  featured: string;
  panel: Record<string, string>;
  cardKey: string | null;
  indicatorKeys: string[];
};

/** Quantas linhas entram a cada vez que a tabela cresce. */
export const DATA_VIEW_SCROLL_STEP = 30;

/** Cards ou lista, e os números da barra da lista (`AzuosListToolbar`). */
export type DataViewPaging = {
  layout: ListLayout;
  /** Para o rodapé da LISTA, que rola. */
  scroll: { loaded: number; totalItems: number; hasMore: boolean };
  /** Para o rodapé dos CARDS, que paginam. */
  pages: { page: number; pageSize: number; totalItems: number; totalPages: number };
};

export type DataViewData<TRow> = {
  /** A lista inteira depois de todos os recortes. */
  rows: TRow[];
  /** O pedaço que vai para a tela: a página dos cards, ou o que a lista já rolou. */
  visibleRows: TRow[];
  paging: DataViewPaging;
  search: string;
  featuredValue: string;
  panelValues: Record<string, string>;
  /** Quantos filtros do painel saíram do padrão — o número no botão "Filtros". */
  panelActiveCount: number;
  cardKey: string | null;
  cardCounts: Record<string, number>;
  indicatorKeys: string[];
  indicatorCounts: Record<string, number>;
};

export type DataViewActions = {
  onSearchChange: (search: string) => void;
  onFeaturedChange: (value: string) => void;
  onPanelFilterChange: (key: string, value: string) => void;
  /** O "Limpar tudo" do painel: só os filtros do painel voltam ao padrão. */
  onClearPanel: () => void;
  onCardToggle: (key: string) => void;
  onIndicatorToggle: (key: string) => void;
  /** O "Limpar filtros" da tela: tudo volta ao "não filtra". */
  onClearAll: () => void;
  onPageChange: (page: number) => void;
  onLoadMore: () => void;
};

export type DataViewModel<TRow> = {
  readonly data: DataViewData<TRow>;
  readonly state: {
    /** Algum recorte está valendo: a lista vazia é "nada casou", e não "não há registro". */
    hasFilter: boolean;
  };
  /** O recorte que vale agora — para a tela que leva os filtros também ao servidor. */
  readonly current: DataViewState;
  actions: DataViewActions;
};

/** O valor guardado de cada filtro, pela chave dele. */
export type SavedDataViewValues = Record<string, string>;

export type DataViewOptions = {
  /**
   * Avisa cada troca de recorte, já com o estado novo — para a tela que leva os filtros também ao
   * SERVIDOR (a fila que pagina lá, a busca da lista cortada). A lista continua recortada aqui.
   */
  onChange?: (view: DataViewState) => void;
  /**
   * O card com que a tela ABRE, vindo do endereço (o "Sem estoque" do Painel leva a
   * `?outOfStockOnly=true`). É o ponto de partida daquela visita: não se guarda.
   */
  initialCardKey?: string | null;
  persist?: {
    /** O nome da tela na chave do armazenamento. Estável: renomear faz todo mundo perder o salvo. */
    screen: string;
    /** Os filtros que o ENDEREÇO pede (o card do Painel): ganham do guardado na abertura. */
    fromUrl?: (params: URLSearchParams) => SavedDataViewValues | null;
  };
};

export function useDataView<TRow>(
  getRows: () => readonly TRow[],
  config: DataViewConfig<TRow>,
  options: DataViewOptions = {},
): DataViewModel<TRow> {
  const saved = savedValuesStore(options);
  const savedValues = saved ? get(saved) : null;
  const opened = savedValues ? withSavedValues(config, savedValues) : config;

  let view = $state<DataViewState>({
    ...initialStateOf(opened),
    cardKey: resolveInitialCardKey(config, savedValues, options.initialCardKey),
    indicatorKeys: resolveInitialIndicatorKeys(config, savedValues, options.initialCardKey),
  });
  let requestedPage = $state(loadCardPage(currentUserId(), cardPageScreenKeyOf(options)));
  let visibleCount = $state(DATA_VIEW_SCROLL_STEP);

  const tableView = useTableViewModel();
  const narrow = useMediaQuery(XL_BREAKPOINT);

  const filtered = $derived(applyDataView(getRows(), config, view));
  const layout = $derived<ListLayout>(tableView.forceCards || narrow.current ? 'card' : 'table');
  const paging = $derived(pagingOf(filtered.length, layout, requestedPage, visibleCount));

  /* Toda troca de recorte volta à primeira página (e ao começo da lista que rola). */
  const update = (change: (current: DataViewState) => DataViewState) => {
    view = change(view);
    requestedPage = 1;
    visibleCount = DATA_VIEW_SCROLL_STEP;
    clearCardPage(currentUserId(), cardPageScreenKeyOf(options));
    options.onChange?.(view);
  };
  const save = (values: SavedDataViewValues) =>
    saved?.update((current) => ({ ...current, ...values }));
  const featured = config.featuredFilter;

  return {
    get data() {
      return {
        rows: filtered,
        visibleRows: visibleRowsOf(filtered, paging),
        paging,
        search: view.search,
        featuredValue: view.featured,
        panelValues: view.panel,
        panelActiveCount: panelActiveCountOf(config, view),
        cardKey: view.cardKey,
        cardCounts: cardCountsOf(getRows(), config, view),
        indicatorKeys: view.indicatorKeys,
        indicatorCounts: indicatorCountsOf(getRows(), config, view),
      };
    },
    get state() {
      return { hasFilter: hasAnyFilter(config, view) };
    },
    get current() {
      return view;
    },
    actions: {
      onSearchChange: (search) => update((current) => ({ ...current, search })),
      onFeaturedChange: (value) => {
        update((current) => ({ ...current, featured: value }));
        if (featured) save({ [featured.key]: value });
      },
      onPanelFilterChange: (key, value) => {
        update((current) => ({ ...current, panel: { ...current.panel, [key]: value } }));
        save({ [key]: value });
      },
      onClearPanel: () => {
        update((current) => ({ ...current, panel: panelValuesOf(config, 'default') }));
        save(panelValuesOf(config, 'default'));
      },
      onCardToggle: (key) => {
        const nextCardKey = view.cardKey === key ? null : key;
        update((current) => ({ ...current, cardKey: nextCardKey }));
        save({ [SAVED_CARD_KEY]: nextCardKey ?? '' });
      },
      onIndicatorToggle: (key) => {
        const nextIndicatorKeys = toggled(view.indicatorKeys, key);
        update((current) => ({ ...current, indicatorKeys: nextIndicatorKeys }));
        save({ [SAVED_INDICATOR_KEYS]: JSON.stringify(nextIndicatorKeys) });
      },
      onClearAll: () => {
        update(() => clearedStateOf(config));
        save({
          ...defaultValuesOf(config),
          [SAVED_CARD_KEY]: '',
          [SAVED_INDICATOR_KEYS]: '',
        });
      },
      onPageChange: (page) => {
        /* Preso entre a primeira e a última: um botão não leva a uma página que não existe. */
        const next = Math.min(Math.max(Math.floor(page), 1), paging.pages.totalPages);
        requestedPage = next;
        saveCardPage(currentUserId(), cardPageScreenKeyOf(options), next);
      },
      onLoadMore: () => {
        visibleCount += DATA_VIEW_SCROLL_STEP;
      },
    },
  };
}

/** O endereço da tela na memória de página dos cards (por tela/rota + parâmetros da URL). */
function cardPageScreenKeyOf(options: DataViewOptions): string {
  const url = currentPage.url as URL | undefined;
  const base = options.persist?.screen ?? url?.pathname ?? '';
  const search = url?.search ?? '';

  return search ? `${base}${search}` : base;
}

function currentUserId(): string | undefined {
  const data = currentPage.data as { user?: { id?: string } } | undefined;

  return data?.user?.id;
}

/** Chaves reservadas para guardar o card e os indicadores junto dos demais filtros da tela. */
export const SAVED_CARD_KEY = '__cardKey';
export const SAVED_INDICATOR_KEYS = '__indicatorKeys';

function resolveInitialCardKey<TRow>(
  config: DataViewConfig<TRow>,
  saved: SavedDataViewValues | null,
  initialCardKey: string | null | undefined,
): string | null {
  const hasCard = (key: string) => config.cards.some((card) => card.key === key);
  if (initialCardKey && hasCard(initialCardKey)) return initialCardKey;
  const stored = saved?.[SAVED_CARD_KEY];

  return stored && hasCard(stored) ? stored : null;
}

function parseSavedIndicatorKeys(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function resolveInitialIndicatorKeys<TRow>(
  config: DataViewConfig<TRow>,
  saved: SavedDataViewValues | null,
  initialCardKey: string | null | undefined,
): string[] {
  const hasUrlCard = Boolean(
    initialCardKey && config.cards.some((card) => card.key === initialCardKey),
  );
  if (hasUrlCard || !saved) return [];
  const validKeys = new Set(config.indicators.map((indicator) => indicator.key));

  return [...new Set(parseSavedIndicatorKeys(saved[SAVED_INDICATOR_KEYS]))].filter((key) =>
    validKeys.has(key),
  );
}

/** O armazenamento dos filtros da tela, quando ela lembra (`options.persist`). */
function savedValuesStore(options: DataViewOptions) {
  if (!options.persist) return null;

  return persistedFilterStore<SavedDataViewValues>({
    screen: `${options.persist.screen}-view`,
    defaults: {},
    parse: parseSavedValues,
    fromUrl: options.persist.fromUrl,
  });
}

/**
 * Cards ou lista e onde a pessoa está. A página e a quantidade visível são DERIVADAS do tamanho da
 * lista, nunca só guardadas: quem está na página 5 e aperta um filtro que deixa duas cai na 2.
 */
export function pagingOf(
  totalItems: number,
  layout: ListLayout,
  requestedPage: number,
  visibleCount: number,
): DataViewPaging {
  const totalPages = cardPageCountOf(totalItems, CARD_PAGE_SIZE);
  const loaded = Math.min(visibleCount, totalItems);

  return {
    layout,
    scroll: { loaded, totalItems, hasMore: loaded < totalItems },
    pages: {
      page: Math.min(requestedPage, totalPages),
      pageSize: CARD_PAGE_SIZE,
      totalItems,
      totalPages,
    },
  };
}

/** O pedaço que vai para a tela: a página dos cards, ou o começo da lista que rola. */
export function visibleRowsOf<TRow>(rows: readonly TRow[], paging: DataViewPaging): TRow[] {
  if (paging.layout === 'table') return rows.slice(0, paging.scroll.loaded);

  const { page, pageSize } = paging.pages;

  return rows.slice((page - 1) * pageSize, page * pageSize);
}

/** O estado de quem acaba de abrir a tela: nada buscado, cada filtro no valor de abertura. */
export function initialStateOf<TRow>(config: DataViewConfig<TRow>): DataViewState {
  const featured = config.featuredFilter;

  return {
    ...clearedStateOf(config),
    featured: featured?.initialValue ?? featured?.defaultValue ?? '',
    panel: panelValuesOf(config, 'initial'),
  };
}

/** O estado depois de "Limpar tudo": nada buscado, nenhum filtro (todo filtro no "não filtra"). */
export function clearedStateOf<TRow>(config: DataViewConfig<TRow>): DataViewState {
  return {
    search: '',
    featured: config.featuredFilter?.defaultValue ?? '',
    panel: panelValuesOf(config, 'default'),
    cardKey: null,
    indicatorKeys: [],
  };
}

function panelValuesOf<TRow>(
  config: DataViewConfig<TRow>,
  moment: 'initial' | 'default',
): Record<string, string> {
  return Object.fromEntries(
    config.panelFilters.map((filter) => [
      filter.key,
      moment === 'initial' ? (filter.initialValue ?? filter.defaultValue) : filter.defaultValue,
    ]),
  );
}

/** O "não filtra" de cada filtro (o em destaque e os do painel) — o que "Limpar" grava. */
function defaultValuesOf<TRow>(config: DataViewConfig<TRow>): SavedDataViewValues {
  const featured = config.featuredFilter;

  return {
    ...panelValuesOf(config, 'default'),
    ...(featured ? { [featured.key]: featured.defaultValue } : {}),
  };
}

function toggled(keys: readonly string[], key: string): string[] {
  return keys.includes(key) ? keys.filter((current) => current !== key) : [...keys, key];
}

/** O que fica de fora de uma contagem: o card escolhido, ou os indicadores marcados. */
type Skip = { card?: boolean; indicators?: boolean };

function filterMatches<TRow>(filter: DataViewFilterDef<TRow>, row: TRow, value: string): boolean {
  return value === filter.defaultValue || filter.matches(row, value);
}

function matchesFilters<TRow>(row: TRow, config: DataViewConfig<TRow>, view: DataViewState) {
  const featured = config.featuredFilter;
  if (featured && !filterMatches(featured, row, view.featured)) return false;

  return config.panelFilters.every((filter) =>
    filterMatches(filter, row, view.panel[filter.key] ?? filter.defaultValue),
  );
}

function matchesToggles<TRow>(
  row: TRow,
  config: DataViewConfig<TRow>,
  view: DataViewState,
  skip: Skip,
) {
  const card = config.cards.find((current) => current.key === view.cardKey);
  if (!skip.card && card && !card.matches(row)) return false;
  if (skip.indicators) return true;

  return config.indicators
    .filter((indicator) => view.indicatorKeys.includes(indicator.key))
    .every((indicator) => indicator.matches(row));
}

/** O registro passa em todos os recortes (menos os pulados, nas contagens)? */
export function rowMatchesDataView<TRow>(
  row: TRow,
  config: DataViewConfig<TRow>,
  view: DataViewState,
  skip: Skip = {},
): boolean {
  if (!matchesAdvancedSearch(config.searchFieldsOf(row), view.search)) return false;
  if (!matchesFilters(row, config, view)) return false;

  return matchesToggles(row, config, view, skip);
}

/** A lista depois de todos os recortes, na ordem em que veio. */
export function applyDataView<TRow>(
  rows: readonly TRow[],
  config: DataViewConfig<TRow>,
  view: DataViewState,
): TRow[] {
  return rows.filter((row) => rowMatchesDataView(row, config, view));
}

function countBy<TRow>(
  rows: readonly TRow[],
  defs: readonly DataViewToggleDef<TRow>[],
): Record<string, number> {
  return Object.fromEntries(defs.map((def) => [def.key, rows.filter(def.matches).length]));
}

export function cardCountsOf<TRow>(
  rows: readonly TRow[],
  config: DataViewConfig<TRow>,
  view: DataViewState,
) {
  const scope = rows.filter((row) => rowMatchesDataView(row, config, view, { card: true }));

  return countBy(scope, config.cards);
}

export function indicatorCountsOf<TRow>(
  rows: readonly TRow[],
  config: DataViewConfig<TRow>,
  view: DataViewState,
) {
  const scope = rows.filter((row) => rowMatchesDataView(row, config, view, { indicators: true }));

  return countBy(scope, config.indicators);
}

export function panelActiveCountOf<TRow>(
  config: DataViewConfig<TRow>,
  view: DataViewState,
): number {
  return config.panelFilters.filter(
    (filter) => (view.panel[filter.key] ?? filter.defaultValue) !== filter.defaultValue,
  ).length;
}

export function hasAnyFilter<TRow>(config: DataViewConfig<TRow>, view: DataViewState): boolean {
  if (view.search.trim() !== '') return true;
  if (view.featured !== (config.featuredFilter?.defaultValue ?? '')) return true;
  if (view.cardKey !== null || view.indicatorKeys.length > 0) return true;

  return panelActiveCountOf(config, view) > 0;
}

/** O que voltou do armazenamento: só os pares chave → texto; o resto é descartado. */
export function parseSavedValues(raw: unknown): SavedDataViewValues | null {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return null;

  return Object.fromEntries(
    Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
}

function openedWith<TRow>(
  filter: DataViewFilterDef<TRow>,
  saved: SavedDataViewValues,
): DataViewFilterDef<TRow> {
  const value = saved[filter.key];
  if (value === undefined) return filter;

  return { ...filter, initialValue: value };
}

/** A definição da tela com o valor guardado (ou do endereço) como abertura de cada filtro. */
export function withSavedValues<TRow>(
  config: DataViewConfig<TRow>,
  saved: SavedDataViewValues,
): DataViewConfig<TRow> {
  const featured = config.featuredFilter;

  return {
    ...config,
    featuredFilter: featured ? openedWith(featured, saved) : undefined,
    panelFilters: config.panelFilters.map((filter) => openedWith(filter, saved)),
  };
}

/**
 * A BUSCA QUE VAI AO SERVIDOR. A tela de dados busca no que já recebeu; mas, quando a lista chegou
 * CORTADA (há mais registros do que a tela recebe de uma vez), o que está além do corte nunca
 * apareceria. Aí o termo mais longo da busca vai também para o servidor, e a busca avançada
 * continua valendo no que voltar. Quem já está buscando no servidor continua até limpar a busca.
 */
export function serverSearchOf(input: {
  search: string;
  isTruncated: boolean;
  current: string;
}): string {
  if (!input.isTruncated && input.current === '') return '';

  return longestSearchTerm(input.search);
}

/** O que a tela de dados precisa saber da consulta da lista (a de qualquer `createQuery`). */
export type DataViewQueryLike<TRow> = {
  isPending: boolean;
  isSuccess: boolean;
  isRefetching: boolean;
  error: unknown;
  data: { items: TRow[]; total: number } | undefined;
};

/** Os estados de toda tela de dados, a partir da consulta e do recorte. */
export type DataViewListState = {
  isLoading: boolean;
  isRefetching: boolean;
  /** Não existe registro nenhum: o próximo passo é cadastrar. */
  isEmpty: boolean;
  /** Existem registros, mas os recortes esconderam todos: o próximo passo é limpar. */
  isFilteredOut: boolean;
  /** Algum recorte está valendo (inclusive o que foi ao servidor). */
  hasFilter: boolean;
  /** Veio menos do que existe: a tela avisa, nunca corta calada. */
  isTruncated: boolean;
};

/**
 * Vazio só é vazio DEPOIS que a consulta terminou — "nenhum registro" durante o carregamento faz a
 * pessoa achar que os dados sumiram. Com recorte (na tela ou no servidor), a lista vazia é "nada
 * casou", e não "não há registro".
 */
export function dataViewListStateOf<TRow>(input: {
  query: Omit<DataViewQueryLike<TRow>, 'error'>;
  filteredCount: number;
  hasFilter: boolean;
}): DataViewListState {
  const fetched = input.query.data?.items.length ?? 0;
  const isSettled = input.query.isSuccess;

  return {
    isLoading: input.query.isPending,
    isRefetching: input.query.isRefetching,
    isEmpty: isSettled && fetched === 0 && !input.hasFilter,
    isFilteredOut: isSettled && input.filteredCount === 0 && (fetched > 0 || input.hasFilter),
    hasFilter: input.hasFilter,
    isTruncated: (input.query.data?.total ?? 0) > fetched,
  };
}
