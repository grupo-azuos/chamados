import { disposalOriginLabel, disposalTypeLabel } from '@template/shared/domain/disposal.util';
import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
import { isWithinPeriod, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DESCARTE (Infraestrutura) — busca avançada, quatro cards
 * principais, indicadores extras, filtro de origem em destaque e filtros no painel (motivo
 * dinâmico, departamento, responsável, data).
 */
export function disposalSearchFields(entry: DisposalEntry): string[] {
  const fields: (string | null | undefined)[] = [
    entry.name,
    entry.code,
    entry.department,
    entry.responsibleName,
    entry.createdBy,
    personDisplayNameOf({ email: entry.createdBy, name: entry.createdBy }),
    entry.computerLabel,
    entry.computerMeta?.os,
    entry.computerMeta?.localIp,
    entry.partName,
    entry.ticketProtocol,
    entry.ticketMeta?.requesterName,
    disposalOriginLabel(entry.origin),
    disposalTypeLabel(entry.type),
    entry.reason,
  ];

  return fields.filter((value): value is string => Boolean(value));
}

export function disposalDataViewConfig(now: number): DataViewConfig<DisposalEntry> {
  return {
    searchFieldsOf: disposalSearchFields,
    cards: [
      { key: 'origin-computer', matches: (entry) => entry.origin === 'computer' },
      { key: 'origin-part', matches: (entry) => entry.origin === 'part' },
      { key: 'month', matches: (entry) => isWithinPeriod(entry.disposedAt, '30d', now) },
      { key: 'with-ticket', matches: (entry) => entry.ticketId !== null },
    ],
    indicators: [
      { key: 'origin-manual', matches: (entry) => entry.origin === 'manual' },
      { key: 'with-notes', matches: (entry) => Boolean(entry.reason?.trim()) },
      { key: 'without-ticket', matches: (entry) => entry.ticketId === null },
    ],
    featuredFilter: {
      key: 'origin',
      defaultValue: '',
      matches: (entry, value) => entry.origin === value,
    },
    panelFilters: [
      {
        key: 'reasonType',
        defaultValue: '',
        matches: (entry, value) => disposalTypeLabel(entry.type) === value,
      },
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
