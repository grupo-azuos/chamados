import { softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { isWithinPeriod, personKeyOf } from '$lib/utils/data-view-filter.util';

/**
 * A TELA DE DADOS DOS SISTEMAS E PROJETOS: total de sistemas, chamados abertos, responsável e
 * filtros. Situação é um cadastro livre, não uma categoria fixa de card.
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
      { key: 'all', matches: () => true },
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
      { key: 'status', defaultValue: '', matches: (project, value) => project.status === value },
      {
        key: 'updatedIn',
        defaultValue: '',
        matches: (project, value) =>
          isWithinPeriod(project.updatedAt ?? project.createdAt, value, now),
      },
    ],
  };
}
