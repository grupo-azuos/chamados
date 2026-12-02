<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { fn } from 'storybook/test';

  import Component from './azuos-ticket-disposals-section.svelte';

  const entries = [
    {
      key: 'part:14',
      origin: 'part' as const,
      recordId: 14,
      name: 'Monitor 24P 75hz',
      code: 'Monitor',
      category: 'monitor' as const,
      quantity: 2,
      type: 'defect' as const,
      reason: 'Tela com linha vertical',
      department: null,
      responsibleId: null,
      responsibleName: null,
      computerKind: null,
      computerId: 5,
      computerLabel: 'Computador 05',
      partId: 7,
      partName: 'Monitor 24P 75hz',
      ticketId: 18,
      ticketProtocol: 'CH-0018',
      canRevert: true,
      disposedAt: '2026-10-15T12:00:00.000Z',
      createdBy: 'ti@empresa.com.br',
    },
  ];
  const actions = {
    onRegister: fn(),
    onOpenDisposal: fn(),
    onOpenComputer: fn(),
    onRevert: fn(),
  };

  const { Story } = defineMeta({
    title: 'Components/AzuosTicketDisposalsSection',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story name="Com itens" args={{ data: { entries }, state: { canWrite: true }, actions }} />
<Story name="Vazio" args={{ data: { entries: [] }, state: { canWrite: true }, actions }} />
<Story
  name="Com erro"
  args={{
    data: { entries: [] },
    state: { canWrite: true, error: 'Não consegui carregar os descartes vinculados.' },
    actions,
  }}
/>
