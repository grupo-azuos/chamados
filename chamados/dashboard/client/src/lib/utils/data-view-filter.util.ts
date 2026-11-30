/**
 * AS OPÇÕES DOS FILTROS da tela de dados que saem da própria lista: os PERÍODOS dos filtros de data,
 * os valores de um campo e as PESSOAS de um campo (para o seletor de pessoa, com a foto).
 *
 * OS PERÍODOS DOS FILTROS DE DATA da tela de dados ("Cadastrada em", "Alterada em") — os mesmos em
 * toda tela, para "Últimos 7 dias" querer dizer a mesma coisa em todo lugar. `''` é "qualquer
 * data" (o padrão, que não filtra).
 *
 * Regra pura: a tela passa o "agora" (parado enquanto ela está aberta), e o teste confere cada
 * período com um relógio fixo.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export const DATA_VIEW_PERIODS = ['', 'today', '7d', '30d', 'older'] as const;
export type DataViewPeriod = (typeof DATA_VIEW_PERIODS)[number];

export const DATA_VIEW_PERIOD_LABELS: Record<DataViewPeriod, string> = {
  '': 'Qualquer data',
  today: 'Hoje',
  '7d': 'Últimos 7 dias',
  '30d': 'Últimos 30 dias',
  older: 'Há mais de 30 dias',
};

/** As opções do seletor de período, sem o "qualquer data" (que é o `allLabel` do seletor). */
export const DATA_VIEW_PERIOD_OPTIONS = DATA_VIEW_PERIODS.filter((period) => period !== '').map(
  (period) => ({
    value: period,
    label: DATA_VIEW_PERIOD_LABELS[period],
  }),
);

/** Quantos dias se passaram desde a data. */
export function daysSince(iso: string, now: number): number {
  return (now - Date.parse(iso)) / DAY_MS;
}

function isSameDay(iso: string, now: number): boolean {
  return new Date(iso).toDateString() === new Date(now).toDateString();
}

const PERIOD_MATCHES: Record<Exclude<DataViewPeriod, ''>, (iso: string, now: number) => boolean> = {
  today: isSameDay,
  '7d': (iso, now) => daysSince(iso, now) <= 7,
  '30d': (iso, now) => daysSince(iso, now) <= 30,
  older: (iso, now) => daysSince(iso, now) > 30,
};

/** A data cai no período? Sem data (nunca alterada), não cai em nenhum período escolhido. */
export function isWithinPeriod(
  iso: string | null | undefined,
  period: string,
  now: number,
): boolean {
  if (period === '') return true;
  if (!iso) return false;

  return PERIOD_MATCHES[period as Exclude<DataViewPeriod, ''>]?.(iso, now) ?? true;
}

/** Os valores de um campo, sem repetir e sem vazio, na ordem alfabética — as opções de um filtro. */
export function distinctValues(values: readonly (string | null | undefined)[]): string[] {
  return [...new Set(values.filter((value): value is string => Boolean(value)))].sort((a, b) =>
    a.localeCompare(b, 'pt-BR'),
  );
}

/** Uma pessoa de um campo do registro: o id (quando o registro guardou) e o nome. */
export type DataViewPersonEntry = { id?: string | null; name?: string | null };

/**
 * As pessoas de um campo, sem repetir, na ordem alfabética — as do seletor de pessoa do filtro
 * (`select-standard`). O valor é o id; quando o registro só guardou o nome, o nome vira o id (e o
 * rosto acha a foto pelo nome, no diretório de pessoas).
 */
export function distinctPeople(
  entries: readonly DataViewPersonEntry[],
): { id: string; name: string; photo: null }[] {
  const people = new Map<string, string>();
  for (const entry of entries) {
    const name = entry.name?.trim();
    if (!name) continue;
    people.set(entry.id || name, name);
  }

  return [...people.entries()]
    .map(([id, name]) => ({ id, name, photo: null }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

/** O valor da pessoa no filtro: o id, ou o nome quando o registro não guardou o id. */
export function personKeyOf(entry: DataViewPersonEntry): string {
  return entry.id || entry.name?.trim() || '';
}
