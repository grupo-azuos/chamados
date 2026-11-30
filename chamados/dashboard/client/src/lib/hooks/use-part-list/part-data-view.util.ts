import { partCategoryLabel, partConditionLabel } from '@template/shared/domain/part-catalog.util';
import { type Part } from '@template/shared/schemas/part.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { daysSince, isWithinPeriod } from '$lib/utils/data-view-period.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DEPÓSITO — o que a busca olha, os quatro cards principais, os
 * outros indicadores, o filtro em destaque e os do painel. Tudo sai do que a peça JÁ TEM
 * (categoria, condição, saldo, chamados que a prendem, quando foi cadastrada e alterada) — nenhum
 * dado inventado para a tela.
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo. Os textos
 * de tela (rótulos, ícones, cores) moram na view; aqui só as chaves e as regras.
 */

/** Peça cadastrada há até isso é NOVA no depósito. */
export const PART_RECENT_DAYS = 7;

export const PART_CARD_KEYS = ['in-stock', 'out-of-stock', 'linked', 'recent'] as const;
export const PART_INDICATOR_KEYS = ['last-one', 'edited-recently'] as const;

/** Os campos da busca: nome, categoria, condição e quem cadastrou e alterou. */
export function partSearchFields(part: Part): string[] {
  return [
    part.name,
    partCategoryLabel(part.category),
    partConditionLabel(part.condition),
    part.createdBy,
    part.updatedBy ?? '',
  ];
}

/** A peça está presa a algum chamado aberto (reservada para sair ou para voltar)? */
export function isLinkedToTicket(part: Part): boolean {
  return (part.ticketLinks?.length ?? 0) > 0;
}

export function partDataViewConfig(now: number): DataViewConfig<Part> {
  return {
    searchFieldsOf: partSearchFields,
    cards: [
      { key: 'in-stock', matches: (part) => part.balance > 0 },
      /* Peça com saldo zero NÃO some da lista: é por ela que se descobre o que comprar. */
      { key: 'out-of-stock', matches: (part) => part.balance === 0 },
      { key: 'linked', matches: isLinkedToTicket },
      { key: 'recent', matches: (part) => daysSince(part.createdAt, now) <= PART_RECENT_DAYS },
    ],
    indicators: [
      { key: 'last-one', matches: (part) => part.balance === 1 },
      { key: 'edited-recently', matches: (part) => isWithinPeriod(part.updatedAt, '7d', now) },
    ],
    featuredFilter: {
      key: 'category',
      defaultValue: '',
      matches: (part, value) => part.category === value,
    },
    panelFilters: [
      { key: 'condition', defaultValue: '', matches: (part, value) => part.condition === value },
      {
        key: 'createdIn',
        defaultValue: '',
        matches: (part, value) => isWithinPeriod(part.createdAt, value, now),
      },
    ],
  };
}

/** Quantas peças há na prateleira, somando tudo — a ressalva do card "Com estoque". */
export function shelfUnitsOf(parts: readonly Part[]): number {
  return parts.reduce((total, part) => total + Math.max(part.balance, 0), 0);
}
