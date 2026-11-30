import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { isWithinPeriod, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DOS SISTEMAS E PROJETOS — o que a busca olha, os quatro cards (as
 * três situações e quem tem chamado aberto), os outros indicadores, o RESPONSÁVEL em destaque e o
 * filtro do painel. Tudo sai do que o sistema JÁ TEM.
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte com um relógio fixo.
 */

/** Os campos da busca: nome, repositório, descrição, situação e responsável. */
export function projectSearchFields(project: SoftwareProject): string[] {
  return [
    project.name,
    project.repositoryUrl,
    project.githubRepoName ?? '',
    project.description ?? '',
    softwareProjectStatusLabel(project.status),
    project.responsibleName ?? '',
  ];
}

export function projectDataViewConfig(now: number): DataViewConfig<SoftwareProject> {
  return {
    searchFieldsOf: projectSearchFields,
    cards: [
      { key: 'active', matches: (project) => project.status === 'active' },
      { key: 'maintenance', matches: (project) => project.status === 'maintenance' },
      { key: 'deprecated', matches: (project) => project.status === 'deprecated' },
      { key: 'with-tickets', matches: (project) => project.openTicketsCount > 0 },
    ],
    indicators: [
      { key: 'with-prs', matches: (project) => project.pullRequestsCount > 0 },
      { key: 'unowned', matches: (project) => !project.responsibleName },
      {
        key: 'without-github',
        matches: (project) => !project.githubRepoOwner || !project.githubRepoName,
      },
    ],
    featuredFilter: {
      key: 'responsible',
      defaultValue: '',
      matches: (project, value) =>
        personKeyOf({ id: project.responsibleId, name: project.responsibleName }) === value,
    },
    panelFilters: [
      {
        key: 'updatedIn',
        defaultValue: '',
        matches: (project, value) =>
          isWithinPeriod(project.updatedAt ?? project.createdAt, value, now),
      },
    ],
  };
}
