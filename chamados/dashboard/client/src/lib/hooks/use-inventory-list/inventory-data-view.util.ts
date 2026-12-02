import {
  inventoryCategoryLabel,
  inventoryUnitLabel,
} from '@template/shared/domain/inventory-catalog.util';
import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { daysSince, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO INVENTÁRIO DA MANUTENÇÃO — o que a busca olha, os quatro cards, os
 * outros indicadores, o filtro em destaque e os do painel. Tudo sai do que o produto JÁ TEM
 * (categoria, medida, lugar, setor, responsável, código, foto, saldo, quando foi cadastrado).
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** Produto cadastrado há até isso é NOVO. */
export const INVENTORY_RECENT_DAYS = 7;

/** Os campos da busca: nome, código, categoria, medida, lugar, setor, responsável e observação. */
export function inventorySearchFields(item: InventoryItem): string[] {
  return [
    item.name,
    item.code ?? '',
    inventoryCategoryLabel(item.category),
    inventoryUnitLabel(item.unit),
    item.location ?? '',
    item.department ?? '',
    item.userName ?? '',
    item.note ?? '',
  ];
}

export function inventoryDataViewConfig(now: number): DataViewConfig<InventoryItem> {
  return {
    searchFieldsOf: inventorySearchFields,
    cards: [
      { key: 'with-person', matches: (item) => Boolean(item.userName) },
      { key: 'without-person', matches: (item) => !item.userName },
      /* "Sem foto" é por onde o cadastro termina aos poucos — era o filtro "Foto" da tela. */
      { key: 'without-photo', matches: (item) => !item.photoUrl },
      { key: 'out-of-stock', matches: (item) => item.balance === 0 },
    ],
    indicators: [
      { key: 'without-place', matches: (item) => !item.location?.trim() },
      { key: 'without-code', matches: (item) => !item.code?.trim() },
      { key: 'recent', matches: (item) => daysSince(item.createdAt, now) <= INVENTORY_RECENT_DAYS },
    ],
    featuredFilter: {
      key: 'category',
      defaultValue: '',
      matches: (item, value) => item.category === value,
    },
    panelFilters: [
      {
        key: 'person',
        defaultValue: '',
        matches: (item, value) => personKeyOf({ id: item.userId, name: item.userName }) === value,
      },
      { key: 'department', defaultValue: '', matches: (item, value) => item.department === value },
      { key: 'unit', defaultValue: '', matches: (item, value) => item.unit === value },
    ],
  };
}
