<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { projectMapEntryFixture } from '$lib/utils/project-map.fixture.test-support';
  import Component from './azuos-project-map.svelte';

  /**
   * O mapa dos projetos nos cinco formatos solicitados: **Timeline Fluxo**, **Árvore Progressiva**,
   * **Constelação**, **Roadmap Gantt** e **Clusters**, com painel lateral de detalhes, isolamento
   * de cadeia e transição rápida de status das entregas.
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
    onDeliverableStatusChange: fn(),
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
  name="Timeline Fluxo"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'timeline', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Árvore Progressiva"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'tree', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Constelação"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'constellation', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Roadmap Gantt"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'gantt', ...base },
    state: { canEdit: true },
    actions,
  }}
/>
<Story
  name="Clusters"
  args={{
    data: { entries, projects, projectIds: [], mapMode: 'clusters', ...base },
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
