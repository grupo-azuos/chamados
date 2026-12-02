import { inventoryCategoryLabel } from '@template/shared/domain/inventory-catalog.util';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { type StockGroup } from '$lib/utils/inventory-stock-group.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DEPÓSITO DA MANUTENÇÃO — o que a busca olha, os quatro cards, os
 * outros indicadores, o filtro em destaque e os do painel. Tudo sai do que o produto (o grupo de
 * cadastros do mesmo nome) JÁ TEM: saldo, chamados que o prendem, quantos cadastros, categoria e
 * medida.
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte.
 */

/** Os campos da busca: o nome, a categoria e, de cada cadastro, o lugar, o código, o setor e a pessoa. */
export function stockSearchFields(group: StockGroup): string[] {
  return [
    group.name,
    inventoryCategoryLabel(group.category),
    ...group.items.flatMap((item) => [
      item.location ?? '',
      item.code ?? '',
      item.department ?? '',
      item.userName ?? '',
    ]),
  ];
}

export const stockDataViewConfig: DataViewConfig<StockGroup> = {
  searchFieldsOf: stockSearchFields,
  cards: [
    { key: 'in-stock', matches: (group) => group.balance > 0 },
    /* "Sem estoque" é o GRUPO que somou zero — a lista de compras da semana. */
    { key: 'out-of-stock', matches: (group) => group.balance === 0 },
    { key: 'linked', matches: (group) => group.ticketLinks.length > 0 },
    { key: 'in-use', matches: (group) => group.items.length > 1 },
  ],
  indicators: [
    { key: 'last-one', matches: (group) => group.balance === 1 },
    {
      key: 'without-place',
      matches: (group) => group.items.every((item) => !item.location?.trim()),
    },
  ],
  featuredFilter: {
    key: 'category',
    defaultValue: '',
    matches: (group, value) => group.category === value,
  },
  panelFilters: [
    { key: 'unit', defaultValue: '', matches: (group, value) => group.unit === value },
  ],
};
