import { disposalOriginLabel, disposalTypeLabel } from '@template/shared/domain/disposal.util';
import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { isWithinPeriod, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DESCARTE (Infraestrutura) — busca avançada, quatro cards
 * principais, indicadores por origem (Inventário, Depósito, Item livre), filtro de origem em
 * destaque e filtros no painel (departamento, responsável, data).
 */
export function disposalSearchFields(entry: DisposalEntry): string[] {
  return [
    entry.name,
    entry.code ?? '',
    entry.department ?? '',
    entry.responsibleName ?? '',
    entry.computerLabel ?? '',
    entry.partName ?? '',
    entry.ticketProtocol ?? '',
    disposalOriginLabel(entry.origin),
    disposalTypeLabel(entry.type),
    entry.reason ?? '',
  ];
}

export function disposalDataViewConfig(now: number): DataViewConfig<DisposalEntry> {
  return {
    searchFieldsOf: disposalSearchFields,
    cards: [
      { key: 'defect', matches: (entry) => entry.type === 'defect' },
      { key: 'scrap', matches: (entry) => entry.type === 'scrap' },
      { key: 'month', matches: (entry) => isWithinPeriod(entry.disposedAt, '30d', now) },
      { key: 'with-ticket', matches: (entry) => entry.ticketId !== null },
    ],
    indicators: [
      { key: 'origin-computer', matches: (entry) => entry.origin === 'computer' },
      { key: 'origin-part', matches: (entry) => entry.origin === 'part' },
      { key: 'origin-manual', matches: (entry) => entry.origin === 'manual' },
    ],
    featuredFilter: {
      key: 'origin',
      defaultValue: '',
      matches: (entry, value) => entry.origin === value,
    },
    panelFilters: [
      {
        key: 'department',
        defaultValue: '',
        matches: (entry, value) => entry.department === value,
      },
      {
        key: 'responsible',
        defaultValue: '',
        matches: (entry, value) =>
          personKeyOf({ id: entry.responsibleId, name: entry.responsibleName }) === value,
      },
      {
        key: 'disposedIn',
        defaultValue: '',
        matches: (entry, value) => isWithinPeriod(entry.disposedAt, value, now),
      },
    ],
  };
}
