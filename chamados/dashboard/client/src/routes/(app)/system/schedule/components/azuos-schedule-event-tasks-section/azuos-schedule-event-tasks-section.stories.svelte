<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-schedule-event-tasks-section.svelte';

  const { Story } = defineMeta({
    title: 'Features/System/AzuosScheduleEventTasksSection',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const linked = [
    { id: 51, title: 'Validar homologação do portal', status: 'open' as const, linkId: 12 },
  ];
  const available = [
    ...linked,
    { id: 52, title: 'Preparar notas da versão 2.3', status: 'open' as const, linkId: null },
    { id: 53, title: 'Auditar permissões de acesso', status: 'done' as const, linkId: null },
  ];
  const longSingle = [
    {
      id: 99,
      title:
        'Validar migração de relatórios mensais com conferência de competências e integração completa de homologação antes da janela',
      status: 'open' as const,
      linkId: 21,
    },
  ];
  const actions = { onSelectionChange: fn(), onUnlink: fn() };
</script>

<Story
  name="Default"
  args={{
    data: { linked, available, selectedIds: ['51'] },
    state: { isLoading: false, isMutating: false, error: null },
    actions,
  }}
/>

<Story
  name="Loading"
  args={{
    data: { linked: [], available: [], selectedIds: [] },
    state: { isLoading: true, isMutating: false, error: null },
    actions,
  }}
/>

<Story
  name="TruncatedNotice"
  args={{
    data: { linked, available, selectedIds: ['51'], hasMoreAvailable: true },
    state: { isLoading: false, isMutating: false, error: null },
    actions,
  }}
/>

<Story
  name="LongTitleSingleTask"
  args={{
    data: { linked: longSingle, available: longSingle, selectedIds: ['99'] },
    state: { isLoading: false, isMutating: false, error: null },
    actions,
  }}
/>

<Story
  name="Error"
  args={{
    data: { linked: [], available, selectedIds: [] },
    state: { isLoading: false, isMutating: false, error: 'Falha ao vincular tarefa.' },
    actions,
  }}
/>

<Story
  name="Empty"
  args={{
    data: { linked: [], available: [], selectedIds: [] },
    state: { isLoading: false, isMutating: false, error: null },
    actions,
  }}
/>
