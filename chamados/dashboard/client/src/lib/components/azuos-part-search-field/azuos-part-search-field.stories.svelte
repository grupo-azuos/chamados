<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-part-search-field.svelte';

  const options = [
    {
      value: '7',
      name: 'Monitor 24P 75hz',
      label: 'Monitor 24P 75hz (10 na prateleira)',
      categoryLabel: 'Monitor',
      conditionLabel: 'Nova',
      balance: 10,
    },
    {
      value: '8',
      name: 'SSD 240 GB',
      label: 'SSD 240 GB (0 na prateleira)',
      categoryLabel: 'SSD',
      conditionLabel: 'Usada',
      balance: 0,
    },
  ];
  const actions = { onChange: fn() };

  const { Story } = defineMeta({
    title: 'Components/AzuosPartSearchField',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story
  name="Default"
  args={{
    data: { value: '', options, extraOption: { value: '', label: '(Sem vínculo com o depósito)' } },
    ui: { ariaLabel: 'Peça do depósito' },
    actions,
  }}
/>
<Story
  name="Selecionada"
  args={{
    data: { value: '7', options },
    ui: { ariaLabel: 'Peça do depósito' },
    actions,
  }}
/>
