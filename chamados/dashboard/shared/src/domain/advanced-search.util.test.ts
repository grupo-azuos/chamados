import { describe, expect, it } from 'vitest';

import {
  filterByAdvancedSearch,
  longestSearchTerm,
  matchesAdvancedSearch,
  normalizeSearchText,
  parseSearchTerms,
} from './advanced-search.util';

describe('normalizeSearchText', () => {
  // feliz
  it('drops accents, case and extra spaces', () => {
    expect(normalizeSearchText('  Relatório   FISCAL ')).toBe('relatorio fiscal');
  });

  // triste
  it('turns an empty value into an empty text', () => {
    expect(normalizeSearchText(null)).toBe('');
    expect(normalizeSearchText(undefined)).toBe('');
  });
});

describe('parseSearchTerms', () => {
  // feliz
  it('splits words and keeps a quoted phrase together', () => {
    expect(parseSearchTerms('ana "Nota Fiscal" março')).toEqual(['ana', 'nota fiscal', 'marco']);
  });

  // feliz
  it('takes an unclosed quote up to the end', () => {
    expect(parseSearchTerms('ana "nota fis')).toEqual(['ana', 'nota fis']);
  });

  // triste
  it('ignores empty quotes and blank input', () => {
    expect(parseSearchTerms('  "" ')).toEqual([]);
    expect(parseSearchTerms(null)).toEqual([]);
  });
});

describe('matchesAdvancedSearch', () => {
  const fields = ['Relatório mensal de vendas', 'Ana Souza', 'Financeiro', 'TAR-0042'];

  // feliz
  it('needs every term somewhere in the fields, each in any of them', () => {
    expect(matchesAdvancedSearch(fields, 'ana relatorio')).toBe(true);
    expect(matchesAdvancedSearch(fields, 'FINANCEIRO vendas')).toBe(true);
  });

  // feliz
  it('matches a piece of a word', () => {
    expect(matchesAdvancedSearch(fields, 'relat 0042')).toBe(true);
  });

  // feliz
  it('matches a quoted phrase only with the words together', () => {
    expect(matchesAdvancedSearch(fields, '"mensal de vendas"')).toBe(true);
    expect(matchesAdvancedSearch(fields, '"vendas mensal"')).toBe(false);
  });

  // feliz
  it('lets everything through with an empty search', () => {
    expect(matchesAdvancedSearch(fields, '   ')).toBe(true);
  });

  // triste
  it('fails when one of the terms is nowhere', () => {
    expect(matchesAdvancedSearch(fields, 'ana compras')).toBe(false);
  });

  // triste
  /* Uma frase não se monta juntando dois campos: "Souza Financeiro" não está escrito em lugar nenhum. */
  it('does not join two fields to match a phrase', () => {
    expect(matchesAdvancedSearch(fields, '"souza financeiro"')).toBe(false);
  });

  // triste
  it('fails a record with no searchable field', () => {
    expect(matchesAdvancedSearch([null, undefined, ''], 'ana')).toBe(false);
  });
});

describe('filterByAdvancedSearch', () => {
  const rows = [
    { id: 1, title: 'Ligar para o cliente', owner: 'Ana' },
    { id: 2, title: 'Revisar o relatório', owner: 'Bruno' },
    { id: 3, title: 'Relatório de caixa', owner: 'Ana' },
  ];
  const fieldsOf = (row: (typeof rows)[number]) => [row.title, row.owner, row.id];

  // feliz
  it('keeps the matching rows in their order', () => {
    expect(filterByAdvancedSearch(rows, 'relatorio ana', fieldsOf).map((row) => row.id)).toEqual([
      3,
    ]);
  });

  // feliz
  it('returns a copy of the whole list with an empty search', () => {
    const result = filterByAdvancedSearch(rows, '', fieldsOf);

    expect(result).toEqual(rows);
    expect(result).not.toBe(rows);
  });

  // triste
  it('returns nothing when no row matches', () => {
    expect(filterByAdvancedSearch(rows, 'compras', fieldsOf)).toEqual([]);
  });
});

describe('longestSearchTerm', () => {
  // feliz
  it('picks the longest term, normalized, for the server search', () => {
    expect(longestSearchTerm('ana Relatório "nf"')).toBe('relatorio');
  });

  // feliz
  it('keeps a quoted phrase as one term', () => {
    expect(longestSearchTerm('ti "nota fiscal"')).toBe('nota fiscal');
  });

  // triste
  it('returns an empty term for a blank search', () => {
    expect(longestSearchTerm('   ')).toBe('');
    expect(longestSearchTerm(null)).toBe('');
  });
});
