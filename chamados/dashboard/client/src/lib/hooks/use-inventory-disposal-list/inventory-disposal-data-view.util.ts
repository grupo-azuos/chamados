import { disposalReasonLabel } from '@template/shared/domain/inventory-stock.util';
import { type InventoryMovement } from '@template/shared/schemas/inventory-movement.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
import { isWithinPeriod } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DESCARTE DA MANUTENÇÃO — o que a busca olha, os quatro cards, os
 * outros indicadores, o MOTIVO em destaque e os filtros do painel. Tudo sai do que o descarte JÁ
 * TEM (produto, quantidade, saldo depois, motivo, observação, quando e quem registrou).
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** Os campos da busca: o produto, o motivo, a observação e quem registrou. */
export function inventoryDisposalSearchFields(disposal: InventoryMovement): string[] {
  return [
    disposal.itemName,
    disposal.reason ? disposalReasonLabel(disposal.reason) : 'Descarte',
    disposal.note ?? '',
    disposal.createdBy,
    personDisplayNameOf({
      email: disposal.createdBy.includes('@') ? disposal.createdBy : null,
      name: disposal.createdBy,
    }),
  ];
}

export function inventoryDisposalDataViewConfig(now: number): DataViewConfig<InventoryMovement> {
  return {
    searchFieldsOf: inventoryDisposalSearchFields,
    cards: [
      { key: 'month', matches: (disposal) => isWithinPeriod(disposal.createdAt, '30d', now) },
      /* O descarte que levou o depósito a zero: é o que vira compra. */
      { key: 'emptied', matches: (disposal) => disposal.balanceAfter === 0 },
      { key: 'broken', matches: (disposal) => disposal.reason === 'broken' },
      { key: 'expired', matches: (disposal) => disposal.reason === 'expired' },
    ],
    indicators: [
      { key: 'lost', matches: (disposal) => disposal.reason === 'lost' },
      { key: 'with-note', matches: (disposal) => Boolean(disposal.note?.trim()) },
    ],
    featuredFilter: {
      key: 'reason',
      defaultValue: '',
      matches: (disposal, value) => disposal.reason === value,
    },
    panelFilters: [
      { key: 'item', defaultValue: '', matches: (disposal, value) => disposal.itemName === value },
      {
        key: 'author',
        defaultValue: '',
        matches: (disposal, value) => disposal.createdBy === value,
      },
      {
        key: 'createdIn',
        defaultValue: '',
        matches: (disposal, value) => isWithinPeriod(disposal.createdAt, value, now),
      },
    ],
  };
}

/** Quantas UNIDADES somam os descartes — a soma das quantidades, não das linhas. */
export function disposedUnitsOf(disposals: readonly InventoryMovement[]): number {
  return disposals.reduce((sum, disposal) => sum + disposal.quantity, 0);
}
