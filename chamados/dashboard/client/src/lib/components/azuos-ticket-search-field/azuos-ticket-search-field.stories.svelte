<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-ticket-search-field.svelte';

  const options = [
    {
      value: '52',
      protocol: 'CH-0052',
      label: 'CH-0052 — Trocar monitores da estação',
      requesterName: 'Ana Exemplo',
      assignee: 'Carlos TI',
      department: 'Financeiro',
      status: 'in_progress' as const,
    },
    {
      value: '48',
      protocol: 'CH-0048',
      label: 'CH-0048 — Troca de teclado e mouse',
      requesterName: 'Bruno Teste',
      assignee: 'Marcos TI',
      department: 'Comercial',
      status: 'open' as const,
    },
  ];
  const actions = { onChange: fn() };

  const { Story } = defineMeta({
    title: 'Components/AzuosTicketSearchField',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{
    data: { value: '', options, extraOption: { value: '', label: '(Sem chamado vinculado)' } },
    ui: { ariaLabel: 'Chamado vinculado' },
    actions,
  }}
/>
<Story
  name="Selecionado"
  args={{
    data: { value: '52', options, extraOption: { value: '', label: '(Sem chamado vinculado)' } },
    ui: { ariaLabel: 'Chamado vinculado' },
    actions,
  }}
/>
