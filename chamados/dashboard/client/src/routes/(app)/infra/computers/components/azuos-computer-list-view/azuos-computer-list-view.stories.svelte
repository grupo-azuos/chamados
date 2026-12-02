<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import { type ComputerListItem } from '@template/shared/schemas/computer.schema';

  import { fn } from 'storybook/test';

  import ComputerListView from './azuos-computer-list-view.svelte';
  import {
    dataViewActionsOf,
    dataViewPagingOf,
    dataViewStateOf,
    SETTLED_DATA_VIEW,
  } from '$lib/utils/data-view.fixture.test-support';

  const GB = 1024 ** 3;

  function computer(over: Partial<ComputerListItem> = {}): ComputerListItem {
    return {
      id: 1,
      ticketsThisMonth: 0,
      preventiveStatus: 'ok',
      lastPreventiveAt: '2026-10-01T12:00:00.000Z',
      activeAlerts: 0,
      activeAlertMetrics: [],
      name: 'RECEPCAO-01',
      displayName: 'Recepção — balcão',
      responsibleId: 'person-bia-costa',
      responsibleName: 'Bia Costa',
      responsibleAvatarUrl: null,
      departmentId: null, departmentName: null,
      notes: null,
      kind: 'desktop',
      hardware: {
        os: 'Microsoft Windows 11 Pro',
        platform: 'windows',
        platformVersion: '10.0.26100',
        kernelVersion: '10.0.26100',
        arch: 'amd64',
        cpuModel: 'Intel Core i5-12400',
        logicalCpus: 12,
        physicalCpus: 6,
        totalMemoryBytes: 16 * GB,
        macAddress: '00:00:5E:00:53:01',
        localIp: '198.51.100.11',
        totalDiskBytes: 480 * GB,
        freeDiskBytes: 210 * GB,
        uptimeSeconds: 3 * 24 * 60 * 60,
        bootTime: '2026-09-20T09:00:00.000Z',
      },
      healthScore: 100,
      healthStatus: 'good',
      warnings: [],
      isOnline: true,
      lastSeenAt: new Date(Date.now() - 2 * 60 * 1000).toISOString(),
      agentVersion: '1.0.0',
      isArchived: false,
      isBlocked: false,
      blockReason: null,
      disposedAt: null,
      disposalType: null,
      disposalReason: null,
      createdAt: '2026-05-01T12:00:00.000Z',
      createdBy: 'suporte@azuos.local',
      updatedAt: null,
      updatedBy: null,
      ...over,
    };
  }

  const computers: ComputerListItem[] = [
    computer({
      id: 3,
      name: 'CONTABIL-03',
      displayName: 'Contábil — mesa do fechamento',
      responsibleId: 'person-daniela-prado',
      responsibleName: 'Daniela Prado',
      responsibleAvatarUrl: null,
      departmentId: 2, departmentName: 'Contábil',
      notes: null,
      healthScore: 63,
      healthStatus: 'critical',
      warnings: [{ severity: 'critical', message: 'Disco quase cheio: só 2,8% livre' }],
    }),
    computer({
      id: 2,
      name: 'FINANCEIRO-02',
      displayName: 'Financeiro — mesa 2',
      responsibleId: 'person-carlos-menezes',
      responsibleName: 'Carlos Menezes',
      responsibleAvatarUrl: null,
      departmentId: 4, departmentName: 'Financeiro',
      notes: null,
      healthScore: 88,
      healthStatus: 'attention',
      warnings: [{ severity: 'attention', message: 'Memória RAM abaixo de 8 GB: 4,0 GB' }],
    }),
    computer(),
    /* Cadastrada e agente nunca instalado: a lista precisa dizer "nunca", não "agora mesmo". */
    computer({
      id: 4,
      name: 'FISCAL-04',
      displayName: 'Fiscal — máquina nova, agente pendente',
      responsibleId: 'person-eduardo-lima',
      responsibleName: 'Eduardo Lima',
      responsibleAvatarUrl: null,
      departmentId: 5, departmentName: 'Fiscal',
      notes: null,
      isOnline: false,
      lastSeenAt: null,
      agentVersion: null,
    }),
    computer({
      id: 6,
      name: 'CS-06',
      displayName: 'CS — máquina de estágio',
      responsibleId: 'person-gustavo-alves',
      responsibleName: 'Gustavo Alves',
      responsibleAvatarUrl: null,
      departmentId: 3, departmentName: 'Experiência do Cliente',
      notes: null,
      isOnline: false,
      isBlocked: true,
      blockReason: 'Máquina devolvida ao fornecedor.',
    }),
  ];

  /* CASO LIMITE: nome comprido em tudo. A linha precisa quebrar, não empurrar o botão. */
  const longNamed = computer({
    id: 8,
    name: 'PARALEGAL-08-ESTACAO-COMPARTILHADA',
    displayName: 'Paralegal — estação compartilhada do corredor (usada por mais de uma pessoa)',
    responsibleId: 'person-isabela-marques-de-o',
    responsibleName: 'Isabela Marques de Oliveira e Souza Rodrigues',
    responsibleAvatarUrl: null,
    departmentId: 6, departmentName: 'Paralegal',
    notes: null,
  });

  const view = dataViewStateOf({
    paging: dataViewPagingOf('card', computers.length),
    cardCounts: { online: 2, critical: 1, attention: 1, alerts: 1 },
    indicatorCounts: { offline: 1, upgrade: 1, cpu: 1, memory: 0, 'never-seen': 0, preventive: 1 },
  });
  const data = {
    computers,
    visibleComputers: computers,
    total: computers.length,
    fetched: computers.length,
    neverSeen: 0,
    scheduledFor: {},
    departmentOptions: [],
    responsibleOptions: [],
    sort: { field: 'number' as const, direction: 'asc' as const },
    view,
  };
  const none = { ...data, computers: [], visibleComputers: [], total: 0, fetched: 0 };
  const actions = {
    ...dataViewActionsOf(fn),
    onSortChange: fn(),
    onRetry: fn(),
    onOpen: fn(),
    onRegister: fn(),
    onExportReport: fn(),
  };

  const { Story } = defineMeta({
    title: 'Features/Computers/AzuosComputerListView',
    component: ComputerListView,
  });
</script>

<!-- O padrão: os números do parque, os selos, a barra e as máquinas em cards. -->
<Story name="Default" args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<!-- A lista: a tabela que rola e ordena, com a linha inteira abrindo a ficha. -->
<Story name="Table" args={{ data: { ...data, view: { ...view, paging: dataViewPagingOf('table', computers.length) } }, state: SETTLED_DATA_VIEW, actions }} />

<!-- O card "Saúde crítica" escolhido e um selo marcado. -->
<Story
  name="Filtered"
  args={{ data: { ...data, view: { ...view, cardKey: 'critical', indicatorKeys: ['cpu'] } }, state: { ...SETTLED_DATA_VIEW, hasFilter: true }, actions }}
/>

<!-- Caso limite: o nome que não cabe no card. -->
<Story name="LongName" args={{ data: { ...data, computers: [longNamed], visibleComputers: [longNamed] }, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Celular" globals={{ viewport: { value: 'celular' } }} args={{ data, state: SETTLED_DATA_VIEW, actions }} />

<Story name="Loading" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isLoading: true }, actions }} />

<Story name="Empty" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isEmpty: true }, actions }} />

<Story name="FilteredOut" args={{ data: none, state: { ...SETTLED_DATA_VIEW, isFilteredOut: true, hasFilter: true }, actions }} />

<Story name="Error" args={{ data: none, state: { ...SETTLED_DATA_VIEW, error: 'O servidor tropeçou.' }, actions }} />

<!-- Caso limite: o parque passou do teto — a tela avisa. -->
<Story name="Truncated" args={{ data: { ...data, total: 340 }, state: { ...SETTLED_DATA_VIEW, isTruncated: true }, actions }} />
