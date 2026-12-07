<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-schedule-tasks-search-field.svelte';

  const tasks = [
    { id: 51, title: 'Validar homologação', status: 'open' as const, linkId: null },
    { id: 52, title: 'Publicar release', status: 'done' as const, linkId: null },
    {
      id: 53,
      /* Caso limite: título longo, que no seletor suspenso antigo sobrepunha as linhas. */
      title:
        'Implementação de opção para retornar à página inicial após abertura de chamados, sem precisar voltar pelo menu toda vez',
      status: 'reopened' as const,
      linkId: null,
    },
  ];
  const ui = { ariaLabel: 'Tarefas de Sistema vinculadas', placeholder: 'Selecionar tarefas de Sistema' };
  const actions = { onChange: fn() };

  const { Story } = defineMeta({
    title: 'Features/System/AzuosScheduleTasksSearchField',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story name="Default" args={{ data: { values: [], tasks }, ui, actions }} />
<Story name="Várias marcadas" args={{ data: { values: ['51', '53'], tasks }, ui, actions }} />
<Story
  name="Desabilitado"
  args={{ data: { values: ['52'], tasks }, ui, state: { isDisabled: true }, actions }}
/>
<Story name="Sem tarefas" args={{ data: { values: [], tasks: [] }, ui, actions }} />
