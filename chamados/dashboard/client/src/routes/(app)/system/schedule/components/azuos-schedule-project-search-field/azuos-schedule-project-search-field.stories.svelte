<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-schedule-project-search-field.svelte';

  const base = {
    description: null,
    repositoryUrl: 'https://github.com/example/sample',
    color: 'blue',
    githubRepoOwner: null,
    githubRepoName: null,
    openTicketsCount: 0,
    pullRequestsCount: 0,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: null,
    archive: null,
  };
  const projects = [
    {
      ...base,
      id: 1,
      name: 'Portal do cliente',
      status: 'active',
      responsibleId: 'u-ana',
      responsibleName: 'Ana Exemplo',
    },
    {
      ...base,
      id: 2,
      /* Caso limite: nome longo, que no combobox antigo sobrepunha as linhas. */
      name: 'Painel de currículos com filtro dentro da aba, abrindo a ficha completa do candidato ao clicar e trazendo as informações do cadastro',
      status: 'maintenance',
      responsibleId: 'u-bruno',
      responsibleName: 'Bruno Teste',
    },
  ];
  const extraOption = { value: '', label: '(Nenhum)' };
  const actions = { onChange: fn() };

  const { Story } = defineMeta({
    title: 'Features/System/AzuosScheduleProjectSearchField',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{ data: { value: '', projects, extraOption }, ui: { ariaLabel: 'Sistema vinculado' }, actions }}
/>
<Story
  name="Selecionado com nome longo"
  args={{ data: { value: '2', projects, extraOption }, ui: { ariaLabel: 'Sistema vinculado' }, actions }}
/>
<Story
  name="Desabilitado"
  args={{
    data: { value: '1', projects, extraOption },
    ui: { ariaLabel: 'Sistema vinculado' },
    state: { isDisabled: true },
    actions,
  }}
/>
<Story
  name="Sem sistemas"
  args={{ data: { value: '', projects: [], extraOption }, ui: { ariaLabel: 'Sistema vinculado' }, actions }}
/>
