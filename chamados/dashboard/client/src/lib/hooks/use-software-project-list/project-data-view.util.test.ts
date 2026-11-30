import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
import { describe, expect, it } from 'vitest';

import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { projectDataViewConfig, projectSearchFields } from './project-data-view.util';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');

function project(over: Partial<SoftwareProject> = {}): SoftwareProject {
  return {
    id: 1,
    name: 'Portal do cliente',
    description: 'O site onde o cliente acompanha o pedido.',
    repositoryUrl: 'https://github.com/exemplo/portal',
    status: 'active',
    color: 'blue',
    githubRepoOwner: 'exemplo',
    githubRepoName: 'portal',
    responsibleId: 'u-ana',
    responsibleName: 'Ana Prado',
    openTicketsCount: 2,
    pullRequestsCount: 0,
    createdAt: '2026-01-01T12:00:00.000Z',
    updatedAt: '2026-11-25T12:00:00.000Z',
    archive: null,
    ...over,
  } as SoftwareProject;
}

const PROJECTS = [
  project(),
  project({
    id: 2,
    name: 'Intranet',
    status: 'maintenance',
    openTicketsCount: 0,
    pullRequestsCount: 3,
    updatedAt: null,
  }),
  project({
    id: 3,
    name: 'Sistema antigo',
    status: 'deprecated',
    openTicketsCount: 0,
    responsibleId: null,
    responsibleName: null,
    githubRepoOwner: null,
  }),
];

const config = projectDataViewConfig(NOW);

function only(change: Partial<ReturnType<typeof clearedStateOf>>) {
  return applyDataView(PROJECTS, config, { ...clearedStateOf(config), ...change }).map(
    (row) => row.id,
  );
}

describe('projectDataViewConfig', () => {
  // feliz
  it('cuts by each card', () => {
    expect(only({ cardKey: 'active' })).toEqual([1]);
    expect(only({ cardKey: 'maintenance' })).toEqual([2]);
    expect(only({ cardKey: 'deprecated' })).toEqual([3]);
    expect(only({ cardKey: 'with-tickets' })).toEqual([1]);
  });

  // feliz
  it('cuts by the indicators, the responsible and the date', () => {
    expect(only({ indicatorKeys: ['with-prs'] })).toEqual([2]);
    expect(only({ indicatorKeys: ['unowned'] })).toEqual([3]);
    expect(only({ indicatorKeys: ['without-github'] })).toEqual([3]);
    expect(only({ featured: 'u-ana' })).toEqual([1, 2]);
    expect(only({ panel: { updatedIn: '7d' } })).toEqual([1, 3]);
  });

  // feliz
  it('searches the name, the repository and the description', () => {
    expect(projectSearchFields(PROJECTS[0]!)).toContain('https://github.com/exemplo/portal');
    expect(only({ search: 'sistema antigo' })).toEqual([3]);
  });

  // triste
  it('finds nothing when the cuts do not meet', () => {
    expect(only({ cardKey: 'deprecated', featured: 'u-ana' })).toEqual([]);
  });
});
