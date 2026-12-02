<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { projectMapEntryFixture } from '$lib/utils/project-map.fixture.test-support';
  import Component from './azuos-project-map.svelte';

  /**
   * O mapa dos projetos em dois formatos leves: **Clusters** (por projeto ou por faixa de prazo) e
   * **Timeline Fluxo** (colunas de prazo × raias recolhíveis por projeto). Mostra entregas,
   * tarefas, chamados, PRs/issues e cronograma com link compartilhável para o gestor.
   */
  const { Story } = defineMeta({
    title: 'Components/AzuosProjectMap',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const actions = {
    onSearchChange: fn(),
    onProjectsChange: fn(),
    onPeriodChange: fn(),
    onPersonChange: fn(),
    onMapModeChange: fn(),
    onStatusFilterChange: fn(),
    onGroupByChange: fn(),
    onCopyShareLink: fn(),
    onAddDeliverable: fn(),
    onEditDeliverable: fn(),
  };
  const base = {
    search: '',
    period: { from: null, to: null },
    personId: '',
    people: [
      { id: 'u-ana', name: 'Ana Exemplo', photo: null },
      { id: 'u-bruno', name: 'Bruno Teste', photo: null },
    ],
    statusFilter: 'all' as const,
    groupBy: 'project' as const,
  };
  const projects = [
    { id: 1, name: 'Paralegal' },
    { id: 2, name: 'Chamados' },
  ];
  const entries = [projectMapEntryFixture(1, 'Paralegal'), projectMapEntryFixture(2, 'Chamados')];
</script>

<Story
  name="Clusters"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'clusters', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Clusters por prazo"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'clusters', ...base, groupBy: 'deadline' },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Timeline Fluxo"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'timeline', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Vazio"
  args={{
    data: { entries: [], projects, projectIds: ['9'], mapMode: 'clusters', ...base },
    actions,
  }}
/>
<Story
  name="Carregando"
  args={{
    data: { entries: [], projects, projectIds: [], mapMode: 'clusters', ...base },
    state: { isLoading: true },
    actions,
  }}
/>
