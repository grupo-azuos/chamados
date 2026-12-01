<script module>
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from '@storybook/test';

  import ViewModeToggle from './azuos-view-mode-toggle.svelte';

  const { Story } = defineMeta({
    title: 'Components/AzuosViewModeToggle',
    component: ViewModeToggle,
    args: {
      actions: { onChange: fn() },
    },
  });
</script>

<Story
  name="Todas as opções (Tarefas)"
  args={{
    data: {
      modes: ['table', 'cards', 'board', 'calendar', 'timeline', 'map'],
      value: 'cards',
    },
  }}
/>

<Story
  name="Fila de chamados (Tabela, Cards, Quadro)"
  args={{
    data: {
      modes: ['table', 'cards', 'board'],
      value: 'board',
    },
  }}
/>

<Story
  name="Lista simples (Tabela, Cards)"
  args={{
    data: {
      modes: ['table', 'cards'],
      value: 'cards',
    },
  }}
/>
