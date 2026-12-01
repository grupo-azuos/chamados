import {
  type Computer,
  type ComputerAlert,
  type ComputerSample,
} from '@template/shared/schemas/computer.schema';
import { type Maintenance } from '@template/shared/schemas/maintenance.schema';
import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ComputerDetailView, {
  type AzuosComputerDetailViewProps,
  alertDurationLabel,
  coreCountOf,
  hardwareFacts,
  nowReadingOf,
  totalDiskPercentOf,
  transferRouteOf,
} from './azuos-computer-detail-view.svelte';

const transfer = {
  id: 1,
  computerId: 3,
  fromDepartment: 'recepcao' as const,
  toDepartment: 'contabil' as const,
  responsible: 'Coordenação contábil',
  note: 'A recepção recebeu a máquina nova.',
  peripheralsLeftBehind: 2,
  createdAt: '2026-06-01T12:00:00.000Z',
  createdBy: 'suporte@azuos.local',
};

const GB = 1024 ** 3;

function computer(over: Partial<Computer> = {}): Computer {
  return {
    id: 3,
    name: 'CONTABIL-03',
    displayName: 'Contábil — mesa do fechamento',
    responsibleId: 'person-daniela-prado',
    responsibleName: 'Daniela Prado',
    responsibleAvatarUrl: null,
    departmentId: 2,
    departmentName: 'Contábil',
    notes: null,
    kind: 'desktop',
    hardware: {
      os: 'Microsoft Windows 11 Pro',
      platform: 'windows',
      platformVersion: '10.0.26100',
      kernelVersion: '10.0.26100',
      arch: 'amd64',
      cpuModel: 'AMD Ryzen 5 5600G',
      logicalCpus: 12,
      physicalCpus: 6,
      totalMemoryBytes: 8 * GB,
      macAddress: '00:00:5E:00:53:03',
      localIp: '198.51.100.13',
      totalDiskBytes: 500 * GB,
      freeDiskBytes: 14 * GB,
      uptimeSeconds: 47 * 24 * 60 * 60,
      bootTime: '2026-08-07T09:00:00.000Z',
    },
    healthScore: 63,
    healthStatus: 'critical',
    warnings: [{ severity: 'critical', message: 'Disco quase cheio: só 2,8% livre' }],
    isOnline: true,
    lastSeenAt: '2026-09-23T11:59:00.000Z',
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

/** Máquina cadastrada cujo agente nunca conectou: hardware inteiro em branco. */
function neverSeen(): Computer {
  return computer({
    id: 4,
    name: 'FISCAL-04',
    displayName: null,
    warnings: [],
    healthScore: 100,
    healthStatus: 'good',
    isOnline: false,
    lastSeenAt: null,
    agentVersion: null,
    hardware: {
      os: null,
      platform: null,
      platformVersion: null,
      kernelVersion: null,
      arch: null,
      cpuModel: null,
      logicalCpus: null,
      physicalCpus: null,
      totalMemoryBytes: null,
      macAddress: null,
      localIp: null,
      totalDiskBytes: null,
      freeDiskBytes: null,
      uptimeSeconds: null,
      bootTime: null,
    },
  });
}

function alert(over: Partial<ComputerAlert> = {}): ComputerAlert {
  return {
    id: 1,
    computerId: 3,
    metric: 'disk',
    peakValue: 97.2,
    threshold: 90,
    status: 'active',
    startedAt: '2026-09-22T16:00:00.000Z',
    recoveredAt: null,
    causeProcess: 'OneDrive.exe',
    ...over,
  };
}

const samples: ComputerSample[] = [
  {
    sampledAt: '2026-09-23T11:55:00.000Z',
    cpuPercent: 35,
    memoryPercent: 71,
    diskPercent: 97,
    networkBytesPerSec: 120000,
  },
];

const actions = {
  onEdit: vi.fn(),
  onRegisterMaintenance: vi.fn(),
  onScheduleMaintenance: vi.fn(),
  onCancelSchedule: vi.fn(),
  onArchivedChange: vi.fn(),
  onBlockedChange: vi.fn(),
  onRegenerateToken: vi.fn(),
  onDownloadInstaller: vi.fn(),
  onDispose: vi.fn(),
  onRestore: vi.fn(),
  onBack: vi.fn(),
  onTransfer: vi.fn(),
  onAlertPageChange: vi.fn(),
  onTicketPageChange: vi.fn(),
};

/** As duas listas paginadas: uma página de 25, e o total que o servidor devolveu. */
const paging = { page: 1, pageSize: 25, total: 1 };

function renderDetail(over: Partial<Computer> = {}, maintenances: Maintenance[] = []) {
  return render(ComputerDetailView, {
    props: {
      data: {
        computer: computer(over),
        samples,
        live: null,
        tickets: [],
        alerts: [alert()],
        alertPaging: paging,
        ticketPaging: { ...paging, total: 0 },
        maintenances,
        partMovements: [],
        transfers: [],
      },
      actions,
    },
  });
}

const DAY = 24 * 60 * 60 * 1000;

function maintenance(over: Partial<Maintenance> = {}): Maintenance {
  return {
    id: 1,
    computerId: 7,
    computerName: 'TESTE-01',
    computerDisplayName: null,
    computerDepartment: null,
    otherMachine: null,
    type: 'preventive',
    description: 'Limpeza e pasta térmica.',
    performedBy: null,
    performedAt: new Date(Date.now() - 10 * DAY).toISOString(),
    createdAt: new Date(Date.now() - 10 * DAY).toISOString(),
    createdBy: 'suporte@teste.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

describe('transferRouteOf', () => {
  // feliz
  it('reads the move in one line', () => {
    expect(transferRouteOf(transfer)).toBe('RECEPÇÃO → Contábil');
  });

  // triste
  /* "Saiu do nada para o fiscal" não é frase que alguém entenda: a prateleira tem nome. */
  it('gives the shelf a name on both sides', () => {
    expect(transferRouteOf({ ...transfer, fromDepartment: null })).toBe(
      'Sem departamento → Contábil',
    );
    expect(transferRouteOf({ ...transfer, toDepartment: null })).toBe(
      'RECEPÇÃO → Sem departamento',
    );
  });
});

describe('the transfer history', () => {
  // feliz
  it('shows where the machine came from and what stayed behind', () => {
    render(ComputerDetailView, {
      props: {
        data: {
          computer: computer(),
          samples: [],
          live: null,
          tickets: [],
          alerts: [],
          alertPaging: { ...paging, total: 0 },
          ticketPaging: { ...paging, total: 0 },
          maintenances: [],
          partMovements: [],
          transfers: [transfer],
        },
        actions,
      },
    });

    expect(screen.getByText('RECEPÇÃO → Contábil')).toBeInTheDocument();
    expect(screen.getByText('2 peça(s) ficaram')).toBeInTheDocument();
  });

  // triste
  /* Sem histórico a tela diz por onde começar, em vez de ficar em branco. */
  it('tells where the history comes from when there is none', () => {
    renderDetail();

    expect(screen.getByText(/Nenhuma transferência registrada/)).toBeInTheDocument();
  });
});

describe('hardwareFacts', () => {
  // feliz
  it('reads the disk as free space out of the total', () => {
    const facts = hardwareFacts(computer());

    expect(facts.find((fact) => fact.label === 'Disco')?.value).toBe('14,0 GB livres de 500,0 GB');
  });

  /* Os dois números de núcleo aparecem na ficha, e não só o lógico. */
  it('shows the physical cores next to the logical ones', () => {
    const facts = hardwareFacts(computer());

    expect(facts.find((fact) => fact.label === 'Núcleos')?.value).toMatch(/lógicos/);
  });

  // triste
  /* Nulo é "o agente ainda não mediu". Virar "0 B" diria que a máquina tem disco de tamanho
     zero, que é outra coisa — e leva a decisão de compra diferente. */
  it('says it does not know yet instead of reporting zeros', () => {
    const facts = hardwareFacts(neverSeen());

    expect(facts.find((fact) => fact.label === 'Disco')?.value).toBe('—');
    expect(facts.find((fact) => fact.label === 'Memória')?.value).toBe('—');
    expect(facts.find((fact) => fact.label === 'Núcleos')?.value).toBe('—');
    expect(facts.find((fact) => fact.label === 'Versão do agente')?.value).toBe('—');
  });
});

describe('coreCountOf', () => {
  // feliz
  /**
   * Só o lógico ENGANA, e o engano tem consequência: um i5 de 6 núcleos com hyper-threading
   * aparece como 12, e quem lê "12 núcleos" acha que a máquina é o dobro do que é — na hora
   * de comprar, e na hora de culpar a máquina pela lentidão.
   */
  it('says the physical cores and the logical ones, both', () => {
    expect(coreCountOf(6, 12)).toBe('6 físicos · 12 lógicos');
  });

  // triste
  /* Agente antigo, ou máquina virtual que esconde o físico: a tela diz o que sabe em vez de
     inventar o que falta. */
  it('says only what it knows when one of the two is missing', () => {
    expect(coreCountOf(null, 12)).toBe('12 lógicos');
    expect(coreCountOf(6, null)).toBe('6 físicos');
  });

  it('says it does not know when neither was reported (edge case)', () => {
    expect(coreCountOf(null, null)).toBe('—');
    expect(coreCountOf(0, 0)).toBe('—');
  });
});

describe('totalDiskPercentOf', () => {
  // feliz
  /* Somar os volumes é a MESMA conta que o servidor usa para a amostra guardada: duas contas
     diferentes fariam o cartão pular ao agente cair, sem nada ter mudado na máquina. */
  it('adds the volumes up instead of picking the worst one', () => {
    const disks = [
      {
        mountpoint: 'C:',
        fstype: 'NTFS',
        totalBytes: 100,
        usedBytes: 90,
        freeBytes: 10,
        usedPercent: 90,
      },
      {
        mountpoint: 'D:',
        fstype: 'NTFS',
        totalBytes: 100,
        usedBytes: 10,
        freeBytes: 90,
        usedPercent: 10,
      },
    ];

    expect(totalDiskPercentOf(disks)).toBe(50);
  });

  // triste
  /* Sem volume não há proporção: dividir por zero daria `NaN` no cartão. */
  it('answers nothing when the reading brought no volume (edge case)', () => {
    expect(totalDiskPercentOf([])).toBeNull();
  });
});

describe('nowReadingOf', () => {
  const live = {
    computerId: 11,
    measuredAt: '2026-09-29T14:11:00.000-03:00',
    receivedAt: '2026-09-29T17:11:00.000Z',
    isOnline: true,
    cpu: { percentTotal: 37, percentPerCore: [] },
    memory: {
      totalBytes: 16,
      usedBytes: 13,
      freeBytes: 3,
      usedPercent: 85,
      swapTotalBytes: 0,
      swapUsedBytes: 0,
      swapUsedPercent: 0,
    },
    disks: [
      {
        mountpoint: 'C:',
        fstype: 'NTFS',
        totalBytes: 100,
        usedBytes: 70,
        freeBytes: 30,
        usedPercent: 70,
      },
    ],
    diskIo: { readBytesPerSec: 0, writeBytesPerSec: 0 },
    network: [],
    processes: [],
  };

  const stale: ComputerSample = {
    sampledAt: '2026-09-29T13:40:00.000Z',
    cpuPercent: 100,
    memoryPercent: 90,
    diskPercent: 70,
    networkBytesPerSec: 0,
  };

  // feliz
  /**
   * O DEFEITO QUE ESTE TESTE TRANCA.
   *
   * Os cartões liam a última AMOSTRA gravada — um resumo de minutos atrás — e escreviam
   * "agora" em cima dela. O painel ao vivo, um centímetro abaixo, mostrava outro número. A
   * leitura do segundo manda sempre que existe.
   */
  it('prefers the live reading over the sample that was stored minutes ago', () => {
    const reading = nowReadingOf(live, stale);

    expect(reading.cpuPercent).toBe(37);
    expect(reading.memoryPercent).toBe(85);
    expect(reading.isLive).toBe(true);
  });

  // triste
  /* Agente fora do ar: sobra o retrato guardado — e quem chama precisa saber que é retrato,
     para parar de escrever "agora" em cima dele. */
  it('falls back to the stored sample and says it is not live', () => {
    const reading = nowReadingOf(null, stale);

    expect(reading.cpuPercent).toBe(100);
    expect(reading.isLive).toBe(false);
  });

  /* Máquina recém-cadastrada: nada ao vivo e nada guardado. Vazio, e não zero — zero diria
     que a máquina está ligada e ociosa. */
  it('answers nothing when there is neither a live reading nor a sample (edge case)', () => {
    const reading = nowReadingOf(null, null);

    expect(reading).toEqual({
      cpuPercent: null,
      memoryPercent: null,
      diskPercent: null,
      isLive: false,
    });
  });
});

describe('alertDurationLabel', () => {
  // feliz
  it('says how long a finished episode lasted', () => {
    expect(
      alertDurationLabel(alert({ recoveredAt: '2026-09-22T16:35:00.000Z', status: 'recovered' })),
    ).toBe('35 min');
  });

  // triste
  /* Episódio sem fim é problema ACONTECENDO. Mostrar "0 min" diria que já passou. */
  it('says an unfinished episode is happening now', () => {
    expect(alertDurationLabel(alert())).toBe('Acontecendo agora');
  });
});

describe('AzuosComputerDetailView', () => {
  // feliz
  it('puts what needs attention before everything else', () => {
    renderDetail();

    expect(screen.getByText('Disco quase cheio: só 2,8% livre')).toBeInTheDocument();
  });

  it('asks before archiving, and only then archives', async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    await user.click(screen.getByRole('menuitem', { name: 'Arquivar' }));
    expect(actions.onArchivedChange).not.toHaveBeenCalled();

    /* O botão da pergunta, e não o da barra de ações: os dois dizem o mesmo verbo de
       propósito, para quem lê só o botão saber o que vai acontecer. */
    const confirmation = screen.getByRole('dialog');
    await user.click(within(confirmation).getByRole('button', { name: 'Arquivar' }));

    expect(actions.onArchivedChange).toHaveBeenCalledWith(true);
  });

  // feliz
  it('downloads the installer straight from the menu, without asking', async () => {
    const user = userEvent.setup();
    renderDetail();

    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    await user.click(screen.getByRole('menuitem', { name: 'Baixar instalador (.zip)' }));

    expect(actions.onDownloadInstaller).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // triste
  it('says when the installer could not be built', () => {
    render(ComputerDetailView, {
      props: {
        data: {
          computer: computer(),
          samples,
          live: null,
          tickets: [],
          alerts: [],
          alertPaging: paging,
          ticketPaging: { ...paging, total: 0 },
          maintenances: [],
          partMovements: [],
          transfers: [],
        },
        state: { installerError: 'Nenhuma versão do agente foi publicada ainda.' },
        actions,
      },
    });

    expect(screen.getByText('Não consegui montar o instalador')).toBeInTheDocument();
  });

  it('offers to take the machine out of the archive once it is archived', async () => {
    const user = userEvent.setup();
    renderDetail({ isArchived: true });

    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    expect(screen.getByRole('menuitem', { name: 'Tirar do arquivo' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Arquivar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Descartar' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Transferir' })).not.toBeInTheDocument();
  });

  it('says when the next preventive is due and how many days are left', () => {
    renderDetail({}, [maintenance()]);

    expect(screen.getByRole('heading', { name: 'Próxima preventiva' })).toBeInTheDocument();
    expect(screen.getByText(/faltam 82 dias/)).toBeInTheDocument();
  });

  it('keeps a disposed machine read-only until it is restored', () => {
    renderDetail({
      disposedAt: '2026-10-01T12:00:00.000Z',
      disposalType: 'scrap',
      disposalReason: 'Equipamento substituído.',
    });

    expect(screen.queryByRole('button', { name: 'Mais ações' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar identificação' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Transferir' })).not.toBeInTheDocument();
  });

  // triste
  /* Troca de peça não abre a máquina para limpar: não pode zerar o relógio da preventiva. */
  it('does not count a part replacement as a preventive', () => {
    renderDetail({}, [maintenance({ type: 'part_replacement' })]);

    expect(screen.getByText(/Nenhuma preventiva registrada/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Próxima preventiva' })).not.toBeInTheDocument();
  });

  it('shows the delay once the preventive has expired', () => {
    renderDetail({}, [
      maintenance({ performedAt: new Date(Date.now() - 100 * DAY).toISOString() }),
    ]);

    expect(screen.getByText(/venceu há 8 dias/)).toBeInTheDocument();
  });

  /* Máquina sem medida nenhuma não pode mostrar "0%" como se estivesse parada. */
  it('shows a dash for the current usage of a machine that never reported', () => {
    render(ComputerDetailView, {
      props: {
        data: {
          computer: neverSeen(),
          samples: [],
          live: null,
          tickets: [],
          alerts: [],
          alertPaging: { ...paging, total: 0 },
          ticketPaging: { ...paging, total: 0 },
          maintenances: [],
          partMovements: [],
          transfers: [],
        },
        actions,
      },
    });

    expect(screen.getByText('Esta máquina ainda não enviou nenhuma leitura.')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
  });

  /* Gravação que falha calada vira "o sistema não salva" (CONTRIBUTING §15). */
  it('keeps the failure of an action on screen, with the reason', () => {
    render(ComputerDetailView, {
      props: {
        data: {
          computer: computer(),
          samples,
          live: null,
          tickets: [],
          alerts: [],
          alertPaging: { ...paging, total: 0 },
          ticketPaging: { ...paging, total: 0 },
          maintenances: [],
          partMovements: [],
          transfers: [],
        },
        state: { actionError: 'Você não tem permissão para alterar o cadastro.' },
        actions,
      },
    });

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Você não tem permissão para alterar o cadastro.',
    );
  });

  it('shows why a machine was blocked, not only that it was', () => {
    renderDetail({ isBlocked: true, blockReason: 'Máquina devolvida ao fornecedor.' });

    expect(screen.getByText('Máquina devolvida ao fornecedor.')).toBeInTheDocument();
  });
});

/** As listas de baixo da ficha: chamados, andanças, peças e manutenções, cheias ou carregando. */
function renderWithHistory(
  over: Partial<AzuosComputerDetailViewProps['data']> = {},
  state: AzuosComputerDetailViewProps['state'] = {},
) {
  return render(ComputerDetailView, {
    props: {
      data: {
        computer: computer(),
        samples,
        live: null,
        tickets: [],
        alerts: [alert()],
        alertPaging: paging,
        ticketPaging: { ...paging, total: 0 },
        maintenances: [],
        partMovements: [],
        transfers: [],
        ...over,
      },
      state,
      actions,
    },
  });
}

describe('AzuosComputerDetailView: the histories of the machine', () => {
  // feliz
  it('lists the tickets, the transfers and the parts of the machine', () => {
    renderWithHistory({
      tickets: [
        {
          id: 7,
          protocol: 'CH-0007',
          status: 'open',
          problemType: 'printer',
          requesterName: 'Marta',
          createdAt: '2026-09-20T12:00:00.000Z',
        } as never,
      ],
      ticketPaging: { page: 1, pageSize: 25, total: 1 },
      transfers: [
        transfer,
        { ...transfer, id: 2, responsible: null, note: null, peripheralsLeftBehind: 0 },
      ],
      partMovements: [
        {
          id: 1,
          partName: 'SSD 240 GB',
          type: 'out',
          quantity: 1,
          handledBy: 'Caio',
          note: 'Troca do disco.',
          createdAt: '2026-09-21T12:00:00.000Z',
        } as never,
        {
          id: 2,
          partName: 'Mouse USB',
          type: 'in',
          quantity: 1,
          handledBy: null,
          note: null,
          createdAt: '2026-09-22T12:00:00.000Z',
        } as never,
      ],
      maintenances: [
        {
          id: 1,
          computerId: 3,
          computerName: 'CONTABIL-03',
          type: 'cleaning',
          description: null,
          performedBy: 'Técnico',
          performedAt: '2026-09-10T12:00:00.000Z',
          createdAt: '2026-09-10T12:00:00.000Z',
          createdBy: 'ana@empresa.com.br',
          updatedAt: null,
          updatedBy: null,
          archive: null,
        } as never,
      ],
    });

    expect(screen.getByText('CH-0007')).toBeInTheDocument();
    expect(screen.getByText(/Marta/)).toBeInTheDocument();
    expect(screen.getByText('2 peça(s) ficaram')).toBeInTheDocument();
    expect(screen.getByText(/Coordenação contábil/)).toBeInTheDocument();
    expect(screen.getByText('SSD 240 GB')).toBeInTheDocument();
    expect(screen.getByText(/Troca do disco/)).toBeInTheDocument();
    expect(screen.getByText('Saída · 1')).toBeInTheDocument();
    expect(screen.getByText('Entrada · 1')).toBeInTheDocument();
    expect(screen.getByText(/Técnico/)).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  // triste
  it('says it is loading each history while the server answers', () => {
    renderWithHistory(
      {},
      {
        isTicketsLoading: true,
        isTransfersLoading: true,
        isPartsLoading: true,
        isMaintenancesLoading: true,
      },
    );

    expect(screen.getByRole('status', { name: 'Carregando os chamados…' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Carregando as manutenções…' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Carregando as transferências…' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Carregando as peças…' })).toBeInTheDocument();
  });

  it('explains each empty history', () => {
    renderWithHistory();

    expect(screen.getByText(/Nenhum chamado aponta para esta máquina/)).toBeInTheDocument();
    expect(screen.getByText(/Nenhuma transferência registrada/)).toBeInTheDocument();
    expect(screen.getByText(/Nenhuma peça do estoque/)).toBeInTheDocument();
  });
});

const liveReading = {
  computerId: 3,
  measuredAt: '2026-09-29T14:11:00.000-03:00',
  receivedAt: new Date().toISOString(),
  isOnline: true,
  cpu: { percentTotal: 37, percentPerCore: [] },
  memory: {
    totalBytes: 16 * GB,
    usedBytes: 13 * GB,
    freeBytes: 3 * GB,
    usedPercent: 85,
    swapTotalBytes: 0,
    swapUsedBytes: 0,
    swapUsedPercent: 0,
  },
  disks: [
    {
      mountpoint: 'C:',
      fstype: 'NTFS',
      totalBytes: 100,
      usedBytes: 70,
      freeBytes: 30,
      usedPercent: 70,
    },
  ],
  diskIo: { readBytesPerSec: 0, writeBytesPerSec: 0 },
  network: [],
  processes: [],
};

describe('AzuosComputerDetailView: the questions behind each action', () => {
  const openMenu = async (user: ReturnType<typeof userEvent.setup>, item: string) => {
    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    await user.click(screen.getByRole('menuitem', { name: item }));
    return screen.getByRole('dialog');
  };

  // feliz
  it('goes back to the inventory', async () => {
    renderDetail();
    await userEvent.click(screen.getByRole('button', { name: /Voltar para Máquinas/ }));
    expect(actions.onBack).toHaveBeenCalled();
  });

  // feliz
  it('takes the machine out of the archive after confirming', async () => {
    const user = userEvent.setup();
    renderDetail({ isArchived: true });
    const dialog = await openMenu(user, 'Tirar do arquivo');
    await user.click(within(dialog).getByRole('button', { name: 'Tirar do arquivo' }));
    expect(actions.onArchivedChange).toHaveBeenCalledWith(false);
  });

  // triste
  it('does nothing when the question is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onArchivedChange).mockClear();
    renderDetail({ isArchived: true });
    const dialog = await openMenu(user, 'Tirar do arquivo');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(actions.onArchivedChange).not.toHaveBeenCalled();
  });

  // feliz
  it('unblocks a blocked machine after confirming', async () => {
    const user = userEvent.setup();
    renderDetail({ isBlocked: true, blockReason: 'Máquina emprestada.' });
    const dialog = await openMenu(user, 'Desbloquear');
    await user.click(within(dialog).getByRole('button', { name: 'Desbloquear' }));
    expect(actions.onBlockedChange).toHaveBeenCalledWith(false);
  });

  // feliz
  it('asks the reason before blocking', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onBlockedChange).mockClear();
    renderDetail();
    const dialog = await openMenu(user, 'Bloquear');
    await user.type(within(dialog).getByRole('textbox', { name: 'Motivo' }), 'Saiu da empresa');
    await user.click(within(dialog).getByRole('button', { name: 'Bloquear' }));
    expect(actions.onBlockedChange).toHaveBeenCalledWith(true, 'Saiu da empresa');
  });

  // triste
  it('keeps the machine unblocked when the reason dialog is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onBlockedChange).mockClear();
    renderDetail();
    const dialog = await openMenu(user, 'Bloquear');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(actions.onBlockedChange).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  // feliz
  it('generates a new token after confirming, and cancels when asked to', async () => {
    /* A pergunta fechada ainda trava o ponteiro na página até acabar a animação. */
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderDetail();
    let dialog = await openMenu(user, 'Gerar token novo');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(actions.onRegenerateToken).not.toHaveBeenCalled();
    dialog = await openMenu(user, 'Gerar token novo');
    await user.click(within(dialog).getByRole('button', { name: 'Gerar token novo' }));
    expect(actions.onRegenerateToken).toHaveBeenCalledTimes(1);
  });

  // feliz
  it('disposes of the machine with a dynamic motivo and optional observacao', async () => {
    const user = userEvent.setup();
    renderDetail();
    const dialog = await openMenu(user, 'Descartar');
    await user.click(within(dialog).getByRole('combobox', { name: 'Motivo do descarte' }));
    await user.type(screen.getByPlaceholderText('Buscar ou cadastrar motivo…'), 'Placa-mãe queimada');
    await user.click(await screen.findByText(/Cadastrar “Placa-mãe queimada”/));
    await user.type(within(dialog).getByLabelText('Observação (opcional)'), 'Sem vídeo');
    await user.click(within(dialog).getByRole('button', { name: 'Descartar máquina' }));
    expect(actions.onDispose).toHaveBeenCalledWith({
      type: 'Placa-mãe queimada',
      reason: 'Sem vídeo',
    });
  });

  // triste
  it('keeps the machine when the disposal is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onDispose).mockClear();
    renderDetail();
    const dialog = await openMenu(user, 'Descartar');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(actions.onDispose).not.toHaveBeenCalled();
  });

  // feliz
  it('restores a disposed machine after confirming', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderDetail({
      disposedAt: '2026-10-01T12:00:00.000Z',
      disposalType: 'defect',
      disposalReason: 'Sem conserto.',
    });
    expect(screen.getByText(/Fora de uso \(Com defeito\)/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Devolver para Máquinas' }));
    let dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    expect(actions.onRestore).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Devolver para Máquinas' }));
    dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Devolver para Máquinas' }));
    expect(actions.onRestore).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Registrar manutenção' })).not.toBeInTheDocument();
  });

  // triste
  it('does not download twice while the installer is being built', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onDownloadInstaller).mockClear();
    renderWithHistory({}, { isDownloadingInstaller: true });
    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    await user.click(screen.getByRole('menuitem', { name: 'Montando o instalador…' }));
    expect(actions.onDownloadInstaller).not.toHaveBeenCalled();
  });

  // triste
  it('does not offer the installer when nobody can build it', async () => {
    const user = userEvent.setup();
    render(ComputerDetailView, {
      props: {
        data: {
          computer: computer(),
          samples,
          live: null,
          tickets: [],
          alerts: [],
          alertPaging: paging,
          ticketPaging: { ...paging, total: 0 },
          maintenances: [],
          partMovements: [],
          transfers: [],
        },
        actions: { ...actions, onDownloadInstaller: undefined },
      },
    });
    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    expect(screen.queryByRole('menuitem', { name: /instalador/ })).not.toBeInTheDocument();
  });
});

describe('AzuosComputerDetailView: live reading, alerts and pages', () => {
  // feliz
  it('reads the live numbers and says when they were read', () => {
    renderWithHistory({ live: liveReading });
    expect(screen.getByText(/^Lido /)).toBeInTheDocument();
    expect(screen.getByText('Processador agora')).toBeInTheDocument();
    expect(screen.getAllByText('13,0 GB de 16,0 GB').length).toBeGreaterThan(0);
  });

  // feliz
  it('shows finished alerts with their duration, and lets the person page and switch the view', async () => {
    const user = userEvent.setup();
    renderWithHistory({
      alerts: [
        alert(),
        alert({
          id: 2,
          recoveredAt: '2026-09-22T17:30:00.000Z',
          causeProcess: null,
          status: 'recovered',
        }),
      ],
      alertPaging: { page: 1, pageSize: 1, total: 2 },
    });
    expect(screen.getAllByText('1 h').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Acontecendo agora').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(actions.onAlertPageChange).toHaveBeenCalledWith(2);
    await user.click(screen.getByRole('button', { name: 'Ver em cards' }));
    expect(document.querySelector('[data-slot="alert-table-desktop"]')).toHaveClass('hidden');
  });

  // feliz
  it('pages the tickets of the machine', async () => {
    const user = userEvent.setup();
    renderWithHistory({
      tickets: [
        {
          id: 7,
          protocol: 'CH-0007',
          status: 'open',
          problemType: 'printer',
          requesterName: 'Marta',
          createdAt: '2026-09-20T12:00:00.000Z',
        } as never,
      ],
      ticketPaging: { page: 1, pageSize: 1, total: 3 },
    });
    await user.click(screen.getByRole('button', { name: 'Próxima' }));
    expect(actions.onTicketPageChange).toHaveBeenCalledWith(2);
  });

  // triste
  it('says it is loading the alerts and the samples', () => {
    renderWithHistory(
      {},
      {
        isAlertsLoading: true,
        isSamplesLoading: true,
        isScheduleLoading: true,
        isLiveLoading: true,
      },
    );
    expect(screen.getByRole('status', { name: 'Carregando os alertas…' })).toBeInTheDocument();
  });

  // triste
  it('names a machine by its hostname when it has no display name, offline and never seen', () => {
    renderWithHistory({
      computer: computer({
        displayName: null,
        isOnline: false,
        lastSeenAt: null,
        responsibleId: null,
        responsibleName: null,
        responsibleAvatarUrl: null,
        departmentId: null,
        departmentName: null,
        notes: null,
        warnings: [{ severity: 'attention', message: 'Memória abaixo de 8 GB' }],
        hardware: { ...computer().hardware, hostname: 'contabil-03.local' } as never,
      }),
      alerts: [],
    });
    expect(screen.getByRole('heading', { name: 'contabil-03.local' })).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    expect(screen.getByText('Sem departamento')).toBeInTheDocument();
    expect(screen.getByText('(Sem responsável)')).toBeInTheDocument();
    expect(screen.getByText('Atenção')).toBeInTheDocument();
    expect(screen.getByText(/Nenhum alerta registrado/)).toBeInTheDocument();
    expect(screen.queryByText('Local')).not.toBeInTheDocument();
    expect(screen.queryByText('Observação')).not.toBeInTheDocument();
  });

  // feliz
  it('shows the official department and, in the note, the old responsible and location line by line', () => {
    renderWithHistory({
      computer: computer({
        departmentId: 5,
        departmentName: 'Fiscal',
        notes: 'Responsável anterior: Bia Costa\nLocal anterior: RECEPÇÃO',
      }),
    });
    expect(screen.getByText('Fiscal')).toBeInTheDocument();
    expect(screen.queryByText('Local')).not.toBeInTheDocument();
    expect(screen.getByText(/Responsável anterior: Bia Costa/)).toHaveClass('whitespace-pre-line');
    expect(screen.getByText(/Local anterior: RECEPÇÃO/)).toBeInTheDocument();
  });

  // triste
  it('says the department left the HR list instead of showing nothing', () => {
    renderWithHistory({ computer: computer({ departmentId: 99, departmentName: null }) });
    expect(screen.getByText('(Departamento fora da lista do RH)')).toBeInTheDocument();
  });
});

describe('AzuosComputerDetailView — cancelled questions', () => {
  async function askFromMenu(
    user: ReturnType<typeof userEvent.setup>,
    item: string,
  ): Promise<HTMLElement> {
    await user.click(screen.getByRole('button', { name: 'Mais ações' }));
    await user.click(screen.getByRole('menuitem', { name: item }));

    return screen.getByRole('dialog');
  }

  // triste
  it('does nothing when archiving is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onArchivedChange).mockClear();
    renderDetail();

    const dialog = await askFromMenu(user, 'Arquivar');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(actions.onArchivedChange).not.toHaveBeenCalled();
  });

  it('does nothing when unblocking is cancelled', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onBlockedChange).mockClear();
    renderDetail({ isBlocked: true, blockReason: 'Máquina emprestada.' });

    const dialog = await askFromMenu(user, 'Desbloquear');
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));

    expect(actions.onBlockedChange).not.toHaveBeenCalled();
  });
});
