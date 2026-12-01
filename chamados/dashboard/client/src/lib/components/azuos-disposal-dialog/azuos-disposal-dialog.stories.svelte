<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-disposal-dialog.svelte';

  const data = {
    computers: [
      { value: '5', label: 'Computador 05', code: 'FIN-05', department: 'Financeiro', isOnline: false },
    ],
    parts: [
      { value: '7', label: 'Monitor 24P 75hz (8 na prateleira)', balance: 8 },
      { value: '8', label: 'SSD 240 GB (2 na prateleira)', balance: 2 },
    ],
    tickets: [{ value: '12', label: 'CH-0012 — Monitor sem sinal no Financeiro' }],
  };
  const actions = { onConfirm: fn(), onUpdateManual: fn(), onCancel: fn() };

  const { Story } = defineMeta({
    title: 'Components/AzuosDisposalDialog',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story name="Default" args={{ data, state: { isOpen: true }, actions }} />
<Story
  name="Descartar peça do depósito"
  args={{
    data: { ...data, defaults: { origin: 'part', partId: 7, lockOrigin: true } },
    state: { isOpen: true },
    actions,
  }}
/>
<Story name="Com erro" args={{ data, state: { isOpen: true, error: 'Não consegui gravar o descarte.' }, actions }} />
