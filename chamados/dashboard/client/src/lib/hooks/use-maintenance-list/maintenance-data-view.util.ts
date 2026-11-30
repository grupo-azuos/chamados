import { departmentLabel } from '@template/shared/domain/department.util';
import { maintenanceTypeLabel } from '@template/shared/domain/maintenance.util';
import { type Maintenance } from '@template/shared/schemas/maintenance.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { personNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
import { isWithinPeriod } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO HISTÓRICO DE MANUTENÇÃO — o que a busca olha, os quatro cards, os
 * outros indicadores, o DEPARTAMENTO em destaque e os filtros do painel. Tudo sai do que o registro
 * JÁ TEM (tipo, máquina ou equipamento de fora, departamento, quem fez, quando, o que foi feito).
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** O equipamento do serviço: o apelido da máquina do inventário, ou o que foi digitado. */
export function maintenanceMachineOf(maintenance: Maintenance): string {
  if (maintenance.computerId) {
    return maintenance.computerDisplayName?.trim() || maintenance.computerName || 'Máquina';
  }

  return maintenance.otherMachine ?? 'Equipamento não identificado';
}

/** Onde a máquina mora: o departamento dela, ou o aviso de que está fora do inventário. */
export function maintenancePlaceOf(maintenance: Maintenance): string {
  if (!maintenance.computerId) return 'Fora do inventário';

  return maintenance.computerDepartment
    ? departmentLabel(maintenance.computerDepartment)
    : 'Sem departamento';
}

/**
 * Quem fez, uma entrada por pessoa: o id escolhido na lista (com o nome de hoje no diretório) e,
 * no registro antigo que só guardou o nome, o nome. É a mesma pessoa do rosto do card.
 */
export function maintenancePerformersOf(
  maintenance: Maintenance,
): { id: string | null; name: string }[] {
  const names = (maintenance.performedBy ?? '')
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);
  const ids = maintenance.performedByIds ?? [];
  const count = Math.max(ids.length, names.length);

  return Array.from({ length: count }, (_, index) => {
    const id = ids[index] ?? null;

    return { id, name: personNameOf(id) ?? names[index] ?? 'Sem cadastro' };
  });
}

/** O valor de cada pessoa no filtro "Quem fez": o id, ou o nome quando não há id. */
function performerKeysOf(maintenance: Maintenance): string[] {
  return maintenancePerformersOf(maintenance).map((person) => person.id ?? person.name);
}

/** Os campos da busca: o equipamento, o lugar, o tipo, o que foi feito e quem fez. */
export function maintenanceSearchFields(maintenance: Maintenance): string[] {
  return [
    maintenanceMachineOf(maintenance),
    maintenance.computerName ?? '',
    maintenancePlaceOf(maintenance),
    maintenanceTypeLabel(maintenance.type),
    maintenance.description ?? '',
    ...maintenancePerformersOf(maintenance).map((person) => person.name),
  ];
}

export function maintenanceDataViewConfig(now: number): DataViewConfig<Maintenance> {
  return {
    searchFieldsOf: maintenanceSearchFields,
    cards: [
      { key: 'preventive', matches: (maintenance) => maintenance.type === 'preventive' },
      { key: 'corrective', matches: (maintenance) => maintenance.type === 'corrective' },
      {
        key: 'part_replacement',
        matches: (maintenance) => maintenance.type === 'part_replacement',
      },
      {
        key: 'month',
        matches: (maintenance) => isWithinPeriod(maintenance.performedAt, '30d', now),
      },
    ],
    indicators: [
      { key: 'outside', matches: (maintenance) => maintenance.computerId === null },
      { key: 'team', matches: (maintenance) => maintenancePerformersOf(maintenance).length > 1 },
      { key: 'without-description', matches: (maintenance) => !maintenance.description?.trim() },
    ],
    featuredFilter: {
      key: 'place',
      defaultValue: '',
      matches: (maintenance, value) => maintenancePlaceOf(maintenance) === value,
    },
    panelFilters: [
      {
        key: 'type',
        defaultValue: '',
        matches: (maintenance, value) => maintenance.type === value,
      },
      {
        key: 'performer',
        defaultValue: '',
        matches: (maintenance, value) => performerKeysOf(maintenance).includes(value),
      },
      {
        key: 'performedIn',
        defaultValue: '',
        matches: (maintenance, value) => isWithinPeriod(maintenance.performedAt, value, now),
      },
    ],
  };
}
