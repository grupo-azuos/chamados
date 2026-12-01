<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
  import { fn } from 'storybook/test';

  import Component from './azuos-disposal-detail-dialog.svelte';

  const computerEntry: DisposalEntry = {
    key: 'computer:9',
    origin: 'computer',
    recordId: 9,
    name: 'Computador 05',
    code: 'GYNDP-D23',
    category: 'desktop',
    quantity: 1,
    type: 'Placa-mãe queimada',
    reason: 'Máquina teve uma queda; pinos da memória e processador entortados, sem conserto.',
    department: 'Paralegal',
    responsibleId: 'person-ana',
    responsibleName: 'Ana Exemplo',
    computerKind: 'desktop',
    computerId: 9,
    computerLabel: 'Computador 05',
    partId: null,
    partName: null,
    ticketId: 12,
    ticketProtocol: 'CH-0012',
    canRevert: true,
    disposedAt: '2026-09-22T14:30:00.000Z',
    createdBy: 'suporte@empresa.com.br',
    computerMeta: {
      id: 9,
      name: 'GYNDP-D23',
      displayName: 'Computador 05',
      kind: 'desktop',
      department: 'Paralegal',
      responsibleId: 'person-ana',
      responsibleName: 'Ana Exemplo',
      os: 'Windows 11 Pro',
      platform: 'windows',
      cpuModel: 'Intel Core i5-10400',
      totalMemoryBytes: 16 * 1024 ** 3,
      totalDiskBytes: 512 * 1024 ** 3,
      localIp: '192.168.10.55',
      macAddress: 'AA:BB:CC:DD:EE:FF',
      agentVersion: '1.4.2',
      lastSeenAt: '2026-09-21T18:00:00.000Z',
      notes: 'Estação da sala de reuniões.',
    },
    ticketMeta: {
      id: 12,
      protocol: 'CH-0012',
      status: 'resolved',
      priority: 'high',
      problemType: 'hardware',
      requesterName: 'Bruno Teste',
      assignee: 'Wellington Queiroz',
      department: 'Paralegal',
      description: 'Computador caiu durante mudança de mesa.',
      createdAt: '2026-09-20T09:00:00.000Z',
    },
  };

  const actions = {
    onClose: fn(),
    onOpenComputer: fn(),
    onOpenTicket: fn(),
    onOpenParts: fn(),
    onEdit: fn(),
    onAskRestore: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Disposal/AzuosDisposalDetailDialog',
    component: Component,
    tags: ['autodocs'],
  });
</script>

<Story name="MaquinaComMetadados" args={{ data: { entry: computerEntry }, state: { canRegister: true }, actions }} />
<Story
  name="ItemLivreMinimo"
  args={{
    data: {
      entry: {
        ...computerEntry,
        key: 'manual:21',
        origin: 'manual',
        recordId: 21,
        name: 'Fonte ATX 500W',
        code: 'Outro',
        category: 'other',
        reason: null,
        computerId: null,
        computerLabel: null,
        computerMeta: null,
        ticketId: null,
        ticketProtocol: null,
        ticketMeta: null,
      },
    },
    state: { canRegister: true },
    actions,
  }}
/>
