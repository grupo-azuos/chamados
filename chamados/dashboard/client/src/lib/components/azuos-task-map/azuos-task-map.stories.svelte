<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import { TEST_NOW, taskFixture } from '$lib/utils/task-fixture.test-support';
  import Component from './azuos-task-map.svelte';

  const { Story } = defineMeta({
    title: 'Features/Tasks/AzuosTaskMap',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<script lang="ts">
  const actions = { onPeopleChange: fn(), onIslandMove: fn(), onResetLayout: fn() };
  const tasks = [
    taskFixture({
      id: 1,
      people: [{ id: 'bia', name: 'Bia Souza', avatarUrl: null }],
      links: [
        { id: 1, kind: 'computer', targetId: 3, label: 'Computador 03', source: 'task' as const },
        { id: 2, kind: 'ticket', targetId: 9, label: 'CH-0009', source: 'task' as const },
      ],
    }),
    taskFixture({ id: 2, title: 'Finalizada', status: 'done', links: [{ id: 3, kind: 'part', targetId: 1, label: 'SSD 480GB', source: 'task' as const }] }),
    taskFixture({ id: 3, title: 'Sem responsável', owner: null }),
  ];
</script>

<Story name="Default" args={{ data: { tasks, people: [], peopleIds: [], positions: {}, now: TEST_NOW }, actions }} />
<Story name="Vazio" args={{ data: { tasks, people: [], peopleIds: ['ninguem'], positions: {}, now: TEST_NOW }, actions }} />
<Story
  name="SystemModuleLinks"
  args={{
    data: {
      tasks: [
        taskFixture({
          id: 10,
          area: 'sistema',
          title: 'Validar deploy da entrega de prazos',
          links: [
            { id: 10, kind: 'schedule_event', targetId: 7, label: 'Janela de deploy · 10/12/2026', source: 'task' as const },
            { id: 11, kind: 'project', targetId: 2, label: 'paralegal', source: 'task' as const },
            { id: 12, kind: 'project_deliverable', targetId: 3, label: 'paralegal · Painel de prazos', source: 'task' as const },
          ],
        }),
      ],
      people: [],
      peopleIds: [],
      positions: {},
      now: TEST_NOW,
      base: '/system',
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
    },
    actions,
  }}
/>
