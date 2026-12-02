/**
 * A BUSCA AVANÇADA DE TODA TELA DE DADOS do grupo — a caixa "Buscar" da barra de filtros.
 *
 * Como a pessoa busca, e por isso como a regra é:
 * - VÁRIOS TERMOS: "ana relatório" acha o registro em que "ana" aparece num campo (o responsável)
 *   e "relatório" em outro (o título). Cada termo precisa aparecer em ALGUM campo — todos os
 *   termos valem juntos (E), porque quem digita mais quer menos resultado, nunca mais.
 * - SEM ACENTO E SEM MAIÚSCULA: "relatorio" acha "Relatório". Ninguém lembra do acento que o
 *   cadastro usou.
 * - TRECHO DE PALAVRA: "relat" já acha "Relatório" — a lista vai estreitando enquanto se digita.
 * - FRASE ENTRE ASPAS: `"nota fiscal"` busca as duas palavras JUNTAS, nessa ordem, no mesmo campo.
 *   Aspa aberta sem fechar vale até o fim (a pessoa ainda está digitando).
 *
 * Mora no `shared` porque é regra pura: a tela filtra com ela e, se um dia a API precisar filtrar
 * do mesmo jeito, usa a mesma função — duas regras de busca divergem na primeira correção.
 */

/** Um campo pesquisável de um registro. Vazio (`null`, `undefined`) simplesmente não casa. */
export type SearchableValue = string | number | null | undefined;

/** O texto como a busca o compara: sem acento, minúsculo, com um espaço só entre as palavras. */
export function normalizeSearchText(value: SearchableValue): string {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Os termos de uma busca: cada frase entre aspas é UM termo; o resto, uma palavra por termo. Termo
 * vazio (aspas sem nada dentro, espaço sobrando) some — senão casaria com tudo e não diria nada.
 */
export function parseSearchTerms(query: SearchableValue): string[] {
  const text = String(query ?? '');
  const terms: string[] = [];
  /* Uma frase entre aspas (fechada ou não) ou uma palavra solta. */
  const pattern = /"([^"]*)"?|(\S+)/g;

  for (const match of text.matchAll(pattern)) {
    const term = normalizeSearchText(match[1] ?? match[2]);
    if (term) terms.push(term);
  }

  return terms;
}

/**
 * O registro (pelos seus campos) passa na busca? Busca vazia deixa tudo passar: a caixa em branco é
 * "não estou procurando nada", e não "não quero nada".
 */
export function matchesAdvancedSearch(
  fields: readonly SearchableValue[],
  query: SearchableValue,
): boolean {
  const terms = parseSearchTerms(query);
  if (terms.length === 0) return true;

  const haystack = fields.map(normalizeSearchText).filter(Boolean);
  if (haystack.length === 0) return false;

  return terms.every((term) => haystack.some((field) => field.includes(term)));
}

/** A lista que passa na busca, na mesma ordem em que veio. */
export function filterByAdvancedSearch<TRow>(
  rows: readonly TRow[],
  query: SearchableValue,
  fieldsOf: (row: TRow) => readonly SearchableValue[],
): TRow[] {
  if (parseSearchTerms(query).length === 0) return [...rows];

  return rows.filter((row) => matchesAdvancedSearch(fieldsOf(row), query));
}

/**
 * O termo que vai para o SERVIDOR quando a lista chegou cortada (mais registros do que a tela
 * recebe de uma vez): a busca do servidor procura um texto só, então vai o termo MAIS LONGO — o que
 * mais estreita —, e a tela aplica a busca avançada inteira no que voltar. Sem termo, `''`.
 */
export function longestSearchTerm(query: SearchableValue): string {
  return parseSearchTerms(query).reduce(
    (longest, term) => (term.length > longest.length ? term : longest),
    '',
  );
}
