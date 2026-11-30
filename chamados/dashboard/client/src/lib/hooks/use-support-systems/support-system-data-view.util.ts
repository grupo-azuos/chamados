import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
import { type SupportSystem } from '@template/shared/schemas/project-map.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { isWithinPeriod } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DO ANDAMENTO DOS SISTEMAS na Central — o que a busca olha, os quatro
 * cards, os outros indicadores e o último movimento em destaque. Tudo sai do que o sistema JÁ TEM.
 * Não há outros filtros: sem eles, a barra não tem o botão "Filtros".
 *
 * Regra pura: o teste confere cada recorte com um relógio fixo.
 */

/** Os campos da busca: o nome, para que serve e a situação. */
export function supportSystemSearchFields(system: SupportSystem): string[] {
  return [system.name, system.description ?? '', softwareProjectStatusLabel(system.status)];
}

export function supportSystemDataViewConfig(now: number): DataViewConfig<SupportSystem> {
  return {
    searchFieldsOf: supportSystemSearchFields,
    cards: [
      { key: 'active', matches: (system) => system.status === 'active' },
      { key: 'maintenance', matches: (system) => system.status === 'maintenance' },
      { key: 'with-tickets', matches: (system) => system.openTickets > 0 },
      { key: 'with-issues', matches: (system) => system.openIssues > 0 },
    ],
    indicators: [
      { key: 'deprecated', matches: (system) => system.status === 'deprecated' },
      { key: 'moved', matches: (system) => isWithinPeriod(system.lastActivityAt, '7d', now) },
      { key: 'still', matches: (system) => system.lastActivityAt === null },
    ],
    featuredFilter: {
      key: 'movedIn',
      defaultValue: '',
      matches: (system, value) => isWithinPeriod(system.lastActivityAt, value, now),
    },
    panelFilters: [],
  };
}
