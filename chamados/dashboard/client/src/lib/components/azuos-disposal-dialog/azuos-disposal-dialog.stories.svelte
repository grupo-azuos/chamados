<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-disposal-dialog.svelte';

  const data = {
    computers: [
      { value: '5', label: 'Computador 05', code: 'FIN-05', department: 'Financeiro', isOnline: false },
    ],
    parts: [
      {
        value: '7',
        name: 'Monitor 24P 75hz',
        label: 'Monitor 24P 75hz (8 na prateleira)',
        categoryLabel: 'Monitor',
        conditionLabel: 'Nova',
        balance: 8,
      },
      {
        value: '8',
        name: 'SSD 240 GB',
        label: 'SSD 240 GB (2 na prateleira)',
        categoryLabel: 'SSD',
        conditionLabel: 'Usada',
        balance: 2,
      },
    ],
    tickets: [
      {
        value: '12',
        protocol: 'CH-0012',
        label: 'CH-0012 — Monitor sem sinal no Financeiro',
        requesterName: 'Ana Exemplo',
        assignee: 'Carlos TI',
        department: 'Financeiro',
        status: 'in_progress' as const,
      },
    ],
    categories: [
      { value: 'Monitor 24P 75hz', label: 'Monitor 24P 75hz' },
      { value: 'monitor', label: 'Monitor' },
      { value: 'other', label: 'Outro' },
    ],
    reasons: [
      { value: 'Placa queimada', label: 'Placa queimada' },
      { value: 'Tela trincada', label: 'Tela trincada' },
      { value: 'Obsolescência', label: 'Obsolescência' },
    ],
  };
  const actions = {
    onConfirm: fn(),
    onUpdateManual: fn(),
    onCreateCategory: fn(),
    onCreateReason: fn(),
    onCancel: fn(),
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosDisposalDialog',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story name="Default" args={{ data, state: { isOpen: true }, actions }} />
<Story
  name="Descartar peça do estoque"
  args={{
    data: { ...data, defaults: { origin: 'part', partId: 7, lockOrigin: true } },
    state: { isOpen: true },
    actions,
  }}
/>
<Story name="Com erro" args={{ data, state: { isOpen: true, error: 'Não consegui gravar o descarte.' }, actions }} />
