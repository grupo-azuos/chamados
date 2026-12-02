import { computerKindLabel } from '@template/shared/domain/computer-kind.util';
import { healthStatusLabel } from '@template/shared/domain/computer-health.util';
import { resourceConditionOf } from '@template/shared/domain/computer-resource.util';
import {
  type ComputerUpgradeFilter,
  matchesUpgradeFilter,
} from '@template/shared/domain/computer-upgrade.util';
import { isNotInformed } from '@template/shared/domain/department.util';
import {
  COMPUTER_NO_DEPARTMENT_FILTER,
  COMPUTER_NO_RESPONSIBLE_FILTER,
  type ComputerListItem,
  type ComputerListQuery,
} from '@template/shared/schemas/computer.schema';

import {
  type DataViewConfig,
  type DataViewState,
} from '$lib/hooks/use-data-view/use-data-view.svelte';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO INVENTÁRIO DE MÁQUINAS — o que a busca olha, os quatro cards, os
 * outros indicadores, o DEPARTAMENTO em destaque e os filtros do painel. Os recortes são os MESMOS
 * do servidor (`use-computer-list` os mandava para a API): saúde, conexão, alerta, recursos,
 * upgrade, preventiva, tipo, responsável e departamento — aqui sobre a lista que veio inteira.
 * "Arquivadas" continua indo ao servidor: é ele que decide se elas vêm.
 *
 * Regra pura: o teste confere cada recorte.
 */

/** O nome que a pessoa reconhece: o apelido ganha do nome técnico da máquina. */
function machineNameOf(computer: ComputerListItem): string {
  return computer.displayName?.trim() || computer.hardware?.hostname?.trim() || computer.name;
}

/** Os campos da busca: os nomes da máquina, o departamento, o responsável, o tipo e a saúde. */
export function computerSearchFields(computer: ComputerListItem): string[] {
  return [
    machineNameOf(computer),
    computer.name,
    computer.hardware?.hostname ?? '',
    computer.departmentName ?? '',
    computer.responsibleName ?? '',
    computerKindLabel(computer.kind),
    healthStatusLabel(computer.healthStatus),
    computer.notes ?? '',
  ];
}

/** O departamento escolhido: o id do RH, ou "Não informado" (sem departamento ou o do RH). */
export function matchesDepartment(computer: ComputerListItem, value: string): boolean {
  if (value !== COMPUTER_NO_DEPARTMENT_FILTER) return String(computer.departmentId ?? '') === value;

  return computer.departmentId === null || isNotInformed(computer.departmentName ?? '');
}

export function matchesResponsible(computer: ComputerListItem, value: string): boolean {
  if (value === COMPUTER_NO_RESPONSIBLE_FILTER) return !computer.responsibleId;

  return computer.responsibleId === value;
}

export function matchesAlert(computer: ComputerListItem, value: string): boolean {
  if (value === 'any') return computer.activeAlerts > 0;

  return (computer.activeAlertMetrics as readonly string[]).includes(value);
}

/** A preventiva: "Precisa de manutenção" junta a vencida e a nunca feita. */
export function matchesPreventive(computer: ComputerListItem, value: string): boolean {
  if (value === 'needed')
    return computer.preventiveStatus === 'due' || computer.preventiveStatus === 'never';

  return computer.preventiveStatus === value;
}

function needsUpgrade(computer: ComputerListItem, filter: ComputerUpgradeFilter): boolean {
  return matchesUpgradeFilter(computer.hardware ?? {}, filter);
}

export const computerDataViewConfig: DataViewConfig<ComputerListItem> = {
  searchFieldsOf: computerSearchFields,
  cards: [
    { key: 'online', matches: (computer) => computer.isOnline },
    { key: 'critical', matches: (computer) => computer.healthStatus === 'critical' },
    { key: 'attention', matches: (computer) => computer.healthStatus === 'attention' },
    { key: 'alerts', matches: (computer) => computer.activeAlerts > 0 },
  ],
  indicators: [
    { key: 'offline', matches: (computer) => !computer.isOnline },
    { key: 'upgrade', matches: (computer) => needsUpgrade(computer, 'any') },
    { key: 'cpu', matches: (computer) => matchesAlert(computer, 'cpu') },
    { key: 'memory', matches: (computer) => matchesAlert(computer, 'memory') },
    { key: 'never-seen', matches: (computer) => computer.lastSeenAt === null },
    { key: 'preventive', matches: (computer) => matchesPreventive(computer, 'needed') },
  ],
  featuredFilter: { key: 'department', defaultValue: '', matches: matchesDepartment },
  panelFilters: [
    { key: 'responsible', defaultValue: '', matches: matchesResponsible },
    {
      key: 'connection',
      defaultValue: '',
      matches: (computer, value) => computer.isOnline === (value === 'online'),
    },
    {
      key: 'health',
      defaultValue: '',
      matches: (computer, value) => computer.healthStatus === value,
    },
    {
      key: 'resource',
      defaultValue: '',
      matches: (computer, value) => resourceConditionOf(computer.hardware ?? {}) === value,
    },
    {
      key: 'upgrade',
      defaultValue: '',
      matches: (computer, value) => needsUpgrade(computer, value as ComputerUpgradeFilter),
    },
    { key: 'kind', defaultValue: '', matches: (computer, value) => computer.kind === value },
    { key: 'alert', defaultValue: '', matches: matchesAlert },
    { key: 'preventive', defaultValue: '', matches: matchesPreventive },
    /* Arquivadas: o servidor já trouxe (ou não) as arquivadas; aqui não recorta de novo. */
    { key: 'archived', defaultValue: '', matches: () => true },
  ],
};

/** O card que o endereço pede: os do Painel (`?healthStatus=critical`, `?onlyOnline=true`). */
export function computerCardFromUrl(params: URLSearchParams): string | null {
  const health = params.get('healthStatus');
  if (health === 'critical' || health === 'attention') return health;
  if (params.get('onlyOnline') === 'true') return 'online';

  return params.get('alert') === 'any' ? 'alerts' : null;
}

/** Os filtros que o endereço pede, com os nomes do painel. */
export function computerFiltersFromUrl(params: URLSearchParams): Record<string, string> | null {
  const values: Record<string, string> = {};
  const direct: [string, string][] = [
    ['departmentId', 'department'],
    ['responsibleId', 'responsible'],
    ['resourceCondition', 'resource'],
    ['upgrade', 'upgrade'],
    ['kind', 'kind'],
    ['preventive', 'preventive'],
  ];
  for (const [param, key] of direct) {
    const value = params.get(param);
    if (value) values[key] = value;
  }
  if (params.get('healthStatus') === 'good') values.health = 'good';
  if (params.get('onlyOffline') === 'true') values.connection = 'offline';
  if (params.get('includeArchived') === 'true') values.archived = 'yes';
  const alert = params.get('alert');
  if (alert && alert !== 'any') values.alert = alert;

  return Object.keys(values).length > 0 ? values : null;
}

type ApiQuery = Partial<ComputerListQuery>;

/** O texto de um filtro no formato da API: vazio não vai. */
function valueOf<TKey extends keyof ApiQuery>(value: string | undefined): ApiQuery[TKey] {
  return (value || undefined) as ApiQuery[TKey];
}

/** A saúde, a conexão e o alerta: o card escolhido conta junto com o painel. */
function situationScopeOf(view: DataViewState): ApiQuery {
  const { panel, cardKey } = view;
  const isHealthCard = cardKey === 'critical' || cardKey === 'attention';

  return {
    healthStatus: valueOf<'healthStatus'>(isHealthCard ? (cardKey ?? '') : panel.health),
    onlyOnline: cardKey === 'online' || panel.connection === 'online' || undefined,
    onlyOffline: panel.connection === 'offline' || undefined,
    alert: valueOf<'alert'>(cardKey === 'alerts' ? 'any' : panel.alert),
  };
}

/** O cadastro: responsável, tipo, recursos, preventiva, upgrade e arquivadas. */
function assetScopeOf(panel: Record<string, string>): ApiQuery {
  return {
    responsibleId: valueOf<'responsibleId'>(panel.responsible),
    kind: valueOf<'kind'>(panel.kind),
    resourceCondition: valueOf<'resourceCondition'>(panel.resource),
    preventive: valueOf<'preventive'>(panel.preventive),
    upgrade: valueOf<'upgrade'>(panel.upgrade),
    includeArchived: panel.archived === 'yes' || undefined,
  };
}

/** O recorte da tela no formato da API — o mesmo do relatório (Excel, Word, PDF). */
export function computerReportScopeOf(view: DataViewState): ApiQuery {
  return {
    search: view.search.trim() || undefined,
    departmentId: departmentScopeOf(view.featured),
    ...situationScopeOf(view),
    ...assetScopeOf(view.panel),
  };
}

function departmentScopeOf(value: string): ComputerListQuery['departmentId'] {
  if (value === COMPUTER_NO_DEPARTMENT_FILTER) return COMPUTER_NO_DEPARTMENT_FILTER;

  return value ? Number(value) : undefined;
}
