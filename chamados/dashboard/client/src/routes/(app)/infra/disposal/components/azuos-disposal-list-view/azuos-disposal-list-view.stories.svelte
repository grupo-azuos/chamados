<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type Computer } from '@template/shared/schemas/computer.schema';

  import { fn } from 'storybook/test';

  import DisposalListView from './azuos-disposal-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  const GB = 1024 ** 3;

  function computer(over: Partial<Computer> = {}): Computer {
    return {
      id: 9,
      name: 'RECEPCAO-09',
      displayName: 'Recepção — micro antigo do balcão',
      responsibleId: 'person-bia-costa',
      responsibleName: 'Bia Costa',
      responsibleAvatarUrl: null,
      departmentId: null, departmentName: null,
      notes: null,
      kind: 'desktop',
      hardware: {
        os: 'Microsoft Windows 10 Pro',
        platform: 'windows',
        platformVersion: null,
        kernelVersion: null,
        arch: 'amd64',
        cpuModel: 'Intel Core i3-3220',
        logicalCpus: 4,
        physicalCpus: 2,
        totalMemoryBytes: 4 * GB,
        macAddress: null,
        localIp: null,
        totalDiskBytes: 120 * GB,
        freeDiskBytes: 30 * GB,
        uptimeSeconds: null,
        bootTime: null,
      },
      healthScore: 88,
      healthStatus: 'attention',
      warnings: [],
      isOnline: false,
      lastSeenAt: '2026-03-01T12:00:00.000Z',
      agentVersion: '0.9.0',
      isArchived: false,
      isBlocked: false,
      blockReason: null,
      disposedAt: '2026-08-09T12:00:00.000Z',
      disposalType: 'defect',
      disposalReason: 'Fonte queimada duas vezes no mesmo semestre; peças aproveitadas.',
      createdAt: '2026-05-01T12:00:00.000Z',
      createdBy: 'suporte@azuos.local',
      updatedAt: null,
      updatedBy: null,
      ...over,
    };
  }

  const computers: Computer[] = [
    computer(),
    computer({
      id: 10,
      name: 'FISCAL-10',
      displayName: 'Fiscal — micro que pegou raio',
      departmentId: 5, departmentName: 'Fiscal',
      notes: null,
      disposalType: 'scrap',
      disposalReason: 'Placa-mãe queimada em descarga elétrica; sem conserto.',
      disposedAt: '2026-05-28T12:00:00.000Z',
    }),
    /* CASO LIMITE: motivo comprido, que precisa quebrar linha em vez de esticar a tabela. */
    computer({
      id: 11,
      name: 'PARALEGAL-11-ESTACAO-COMPARTILHADA',
      displayName: 'Paralegal — estação compartilhada do corredor',
      departmentId: 6, departmentName: 'Paralegal',
      notes: null,
      disposalReason:
        'Travava três vezes por semana desde a troca do disco; o técnico externo não achou defeito, e o custo de continuar investigando passou do valor de uma máquina nova.',
    }),
  ];

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', computers.length),
    cardCounts: { defect: 2, scrap: 1, month: 1, 'without-reason': 0 },
    indicatorCounts: { 'without-department': 1, 'with-responsible': 2 },
  });
  const data = { computers, visibleComputers: computers, departments: [], responsibles: [], view, restoring: null };
  const none = { ...data, computers: [], visibleComputers: [] };
  const actions = {
    ...dataViewActionsOf(fn),
    onRetry: fn(),
    onOpenMachine: fn(),
    onAskRestore: fn(),
    onCancelRestore: fn(),
    onConfirmRestore: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Disposal/AzuosDisposalListView',
    component: DisposalListView,
  });
</script>

<!-- O uso mais comum: máquinas com defeito e no lixo, com o motivo de cada uma. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola, com a linha inteira abrindo a ficha. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', computers.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor tropeçou.' }, actions }} />

<!-- A pergunta antes de devolver ao inventário. -->
<Story name="Restoring" args={{ data: { ...data, restoring: computers[0] ?? null }, state: SETTLED_DATA_VIEW, actions }} />
