import { quoteKindLabel, quoteStatusLabel } from '@template/shared/domain/maintenance-quote.util';
import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
import { isWithinPeriod } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DOS ORÇAMENTOS — o que a busca olha, os quatro cards (as três
 * situações e o que está sem documento), os outros indicadores, o tipo em destaque e os filtros do
 * painel. Tudo sai do que o orçamento JÁ TEM.
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** Quem mexeu por último no orçamento: é quem responde por ele. */
export function quoteAuthorOf(quote: MaintenanceQuote): string {
  return quote.updatedBy ?? quote.createdBy;
}

/** Os campos da busca: empresa, o que foi orçado, tipo, situação, observação e quem mexeu. */
export function quoteSearchFields(quote: MaintenanceQuote): string[] {
  const author = quoteAuthorOf(quote);
  return [
    quote.supplier,
    quote.description,
    quoteKindLabel(quote.kind),
    quoteStatusLabel(quote.status),
    quote.note ?? '',
    quote.attachmentName ?? '',
    author,
    personDisplayNameOf({ email: author.includes('@') ? author : null, name: author }),
  ];
}

export function quoteDataViewConfig(now: number): DataViewConfig<MaintenanceQuote> {
  return {
    searchFieldsOf: quoteSearchFields,
    cards: [
      { key: 'pending', matches: (quote) => quote.status === 'pending' },
      { key: 'approved', matches: (quote) => quote.status === 'approved' },
      { key: 'rejected', matches: (quote) => quote.status === 'rejected' },
      { key: 'without-document', matches: (quote) => !quote.attachmentUrl },
    ],
    indicators: [
      { key: 'recent', matches: (quote) => isWithinPeriod(quote.quotedOn, '30d', now) },
      { key: 'with-note', matches: (quote) => Boolean(quote.note?.trim()) },
    ],
    featuredFilter: {
      key: 'kind',
      defaultValue: '',
      matches: (quote, value) => quote.kind === value,
    },
    panelFilters: [
      { key: 'supplier', defaultValue: '', matches: (quote, value) => quote.supplier === value },
      {
        key: 'author',
        defaultValue: '',
        matches: (quote, value) => quoteAuthorOf(quote) === value,
      },
      {
        key: 'quotedIn',
        defaultValue: '',
        matches: (quote, value) => isWithinPeriod(quote.quotedOn, value, now),
      },
    ],
  };
}
