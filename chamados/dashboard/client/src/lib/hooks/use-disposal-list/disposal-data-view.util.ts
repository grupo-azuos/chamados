import { disposalTypeLabel } from '@template/shared/domain/disposal.util';
import { type Computer } from '@template/shared/schemas/computer.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { computerDepartmentLabel } from '$lib/utils/computer-place.util';
import { isWithinPeriod, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO DESCARTE (Infraestrutura) — o que a busca olha, os quatro cards,
 * os outros indicadores, o DEPARTAMENTO em destaque e os filtros do painel. Tudo sai do que a
 * máquina descartada JÁ TEM (tipo e motivo do descarte, quando saiu, departamento, responsável,
 * tipo de máquina).
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** O nome que a pessoa reconhece: o apelido ganha do nome técnico da máquina. */
export function machineLabelOf(computer: Computer): string {
  return computer.displayName?.trim() || computer.hardware?.hostname?.trim() || computer.name;
}

/** Os campos da busca: os nomes da máquina, o departamento, o responsável, o tipo e o motivo. */
export function disposalSearchFields(computer: Computer): string[] {
  return [
    machineLabelOf(computer),
    computer.name,
    computer.hardware?.hostname ?? '',
    computerDepartmentLabel(computer),
    computer.responsibleName ?? '',
    computer.disposalType ? disposalTypeLabel(computer.disposalType) : '',
    computer.disposalReason ?? '',
  ];
}

export function disposalDataViewConfig(now: number): DataViewConfig<Computer> {
  return {
    searchFieldsOf: disposalSearchFields,
    cards: [
      /* "Com defeito" e "Lixo" eram os atalhos do filtro de tipo: o primeiro ainda rende peça. */
      { key: 'defect', matches: (computer) => computer.disposalType === 'defect' },
      { key: 'scrap', matches: (computer) => computer.disposalType === 'scrap' },
      { key: 'month', matches: (computer) => isWithinPeriod(computer.disposedAt, '30d', now) },
      { key: 'without-reason', matches: (computer) => !computer.disposalReason?.trim() },
    ],
    indicators: [
      { key: 'without-department', matches: (computer) => computer.departmentId === null },
      { key: 'with-responsible', matches: (computer) => Boolean(computer.responsibleName) },
    ],
    featuredFilter: {
      key: 'department',
      defaultValue: '',
      matches: (computer, value) => computerDepartmentLabel(computer) === value,
    },
    panelFilters: [
      { key: 'kind', defaultValue: '', matches: (computer, value) => computer.kind === value },
      {
        key: 'responsible',
        defaultValue: '',
        matches: (computer, value) =>
          personKeyOf({ id: computer.responsibleId, name: computer.responsibleName }) === value,
      },
      {
        key: 'disposedIn',
        defaultValue: '',
        matches: (computer, value) => isWithinPeriod(computer.disposedAt, value, now),
      },
    ],
  };
}
