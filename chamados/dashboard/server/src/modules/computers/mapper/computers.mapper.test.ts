import { type AgentSnapshot } from '@template/shared/schemas/agent-snapshot.schema';
import { describe, expect, it } from 'vitest';

import { afterEach } from 'vitest';

import { forgetReferenceNames, rememberDepartments, rememberPeople } from '../../../lib/db/reference-names.util';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type ComputerAlertRow } from '../../../lib/db/schema/computer-alerts.schema';
import {
  toComputer,
  toComputerAlert,
  toComputerInsert,
  toComputerUpdate,
  toSample,
  toSnapshotUpdate,
  toComputerLive,
  toComputerListItem,
} from './computers.mapper';

const GB = 1024 ** 3;
const NOW = new Date('2026-09-22T12:00:00.000Z');
const ANA = 'ana@azuos.com.br';

function computerRow(over: Partial<ComputerRow> = {}): ComputerRow {
  return {
    id: 1,
    name: 'RECEPCAO-01',
    displayName: null,
    responsibleId: null,
    departmentId: null,
    notes: null,
    kind: 'desktop',
    tokenHash: 'hash-secreto',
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
    lastSnapshot: null,
    healthScore: 100,
    healthStatus: 'good',
    warnings: [],
    lastSeenAt: null,
    agentVersion: null,
    isArchived: false,
    isBlocked: false,
    blockReason: null,
    disposedAt: null,
    disposalType: null,
    disposalReason: null,
    disposalTicketId: null,
    createdAt: new Date('2026-09-20T10:00:00.000Z'),
    createdBy: ANA,
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function snapshot(over: Partial<AgentSnapshot['host']> = {}): AgentSnapshot {
  return {
    timestamp: '2026-09-22T12:00:00.000Z',
    host: {
      hostname: 'RECEPCAO-01',
      os: 'windows',
      platform: 'Microsoft Windows 11 Pro',
      platformVersion: '10.0.22631',
      kernelVersion: '10.0.22631',
      arch: 'amd64',
      cpuModel: 'Intel Core i5-10400',
      logicalCpus: 12,
      physicalCpus: 6,
      totalMemoryBytes: 16 * GB,
      macAddress: '00:11:22:33:44:55',
      localIp: '192.168.0.31',
      totalDiskBytes: 500 * GB,
      freeDiskBytes: 250 * GB,
      uptimeSeconds: 3600,
      bootTime: '2026-09-22T11:00:00.000Z',
      ...over,
    },
    cpu: { percentTotal: 30, percentPerCore: [25, 35] },
    memory: {
      totalBytes: 16 * GB,
      usedBytes: 8 * GB,
      freeBytes: 8 * GB,
      usedPercent: 50,
      swapTotalBytes: 0,
      swapUsedBytes: 0,
      swapUsedPercent: 0,
    },
    disks: [],
    diskIo: { readBytesPerSec: 0, writeBytesPerSec: 0 },
    network: [
      { name: 'Ethernet', bytesSentPerSec: 100, bytesRecvPerSec: 400 },
      { name: 'Wi-Fi', bytesSentPerSec: 50, bytesRecvPerSec: 50 },
    ],
    processes: [],
  };
}

describe('toComputer', () => {
  // feliz
  it('publishes dates as ISO text, so every screen reads the same format', () => {
    const computer = toComputer(computerRow({ lastSeenAt: NOW }), true);

    expect(computer.lastSeenAt).toBe('2026-09-22T12:00:00.000Z');
    expect(computer.createdAt).toBe('2026-09-20T10:00:00.000Z');
  });

  /* Estar online é ter conexão aberta agora — o banco não tem como saber disso. */
  it('takes online from the live connection it was given, not from the row', () => {
    expect(toComputer(computerRow(), true).isOnline).toBe(true);
    expect(toComputer(computerRow(), false).isOnline).toBe(false);
  });

  it('reports a machine that never connected with empty hardware, not with zeros', () => {
    const computer = toComputer(computerRow(), false);

    expect(computer.hardware.cpuModel).toBeNull();
    expect(computer.hardware.hostname).toBeNull();
    expect(computer.hardware.totalMemoryBytes).toBeNull();
  });

  it('publishes the latest hostname from the agent snapshot', () => {
    const computer = toComputer(
      computerRow({ lastSnapshot: snapshot({ hostname: 'RECEPCAO-RENOMEADA' }) }),
      false,
    );

    expect(computer.hardware.hostname).toBe('RECEPCAO-RENOMEADA');
  });

  // triste
  /* O hash é a credencial da máquina: ele nunca pode sair do servidor. */
  it('never publishes the token hash', () => {
    const computer = toComputer(computerRow(), false);

    expect(JSON.stringify(computer)).not.toContain('hash-secreto');
  });

  /* `warnings` é jsonb: uma linha antiga pode trazer qualquer coisa ali. */
  it('survives a warnings column that is not a list', () => {
    const computer = toComputer(computerRow({ warnings: 'estragado' }), false);

    expect(computer.warnings).toEqual([]);
  });
});

describe('toComputerInsert', () => {
  // feliz
  it('registers the machine with the hash it was given', () => {
    const values = toComputerInsert({ name: '  PC-1  ', kind: 'desktop' }, 'hash-abc', ANA);

    expect(values.name).toBe('PC-1');
    expect(values.tokenHash).toBe('hash-abc');
    expect(values.createdBy).toBe(ANA);
  });

  it('keeps the kind chosen at registration', () => {
    expect(toComputerInsert({ name: 'NOTE-1', kind: 'notebook' }, 'hash-abc', ANA).kind).toBe('notebook');
  });

  // triste
  /* Hardware chega medido, na primeira conexão — nunca digitado no cadastro. */
  it('sets no hardware at registration', () => {
    const values = toComputerInsert({ name: 'PC-1', kind: 'desktop' }, 'hash-abc', ANA);

    expect(values).not.toHaveProperty('cpuModel');
    expect(values).not.toHaveProperty('totalMemoryBytes');
  });
});

describe('toComputerUpdate kind', () => {
  // feliz
  it('changes the kind when the IT team corrects it', () => {
    expect(toComputerUpdate({ kind: 'notebook' }, ANA, NOW).kind).toBe('notebook');
  });

  // triste
  it('leaves the kind alone when the change does not mention it', () => {
    expect(toComputerUpdate({ responsibleId: 'person-1' }, ANA, NOW)).not.toHaveProperty('kind');
  });
});

describe('toComputerUpdate', () => {
  // feliz
  it('always stamps who touched it and when', () => {
    const update = toComputerUpdate({ responsibleId: 'person-1' }, ANA, NOW);

    expect(update.updatedBy).toBe(ANA);
    expect(update.updatedAt).toBe(NOW);
  });

  it('clears an emptied nickname, so the field can actually be wiped', () => {
    expect(toComputerUpdate({ displayName: '  ' }, ANA, NOW).displayName).toBeNull();
  });

  // triste
  /* Motivo de bloqueio sobrando acusaria um bloqueio que não existe mais. */
  it('clears the block reason when the machine is unblocked', () => {
    const update = toComputerUpdate({ isBlocked: false }, ANA, NOW);

    expect(update.blockReason).toBeNull();
  });

  it('keeps the reason when the machine is being blocked', () => {
    const update = toComputerUpdate({ isBlocked: true, blockReason: 'Não autorizada' }, ANA, NOW);

    expect(update.blockReason).toBe('Não autorizada');
  });

  it('touches nothing but the stamps when the change is empty', () => {
    expect(toComputerUpdate({}, ANA, NOW)).toEqual({ updatedAt: NOW, updatedBy: ANA });
  });
});

describe('toSnapshotUpdate', () => {
  // feliz
  it('copies the measured hardware onto the record', () => {
    const update = toSnapshotUpdate(snapshot(), '1.0.0', NOW);

    expect(update.cpuModel).toBe('Intel Core i5-10400');
    expect(update.totalMemoryBytes).toBe(16 * GB);
    expect(update.agentVersion).toBe('1.0.0');
    expect(update.lastSeenAt).toBe(NOW);
  });

  /* A régua é decisão do servidor: foi o que permitiu tirá-la do script de cada máquina. */
  it('recalculates the health on every reading, instead of trusting the agent', () => {
    const update = toSnapshotUpdate(snapshot(), '1.0.0', NOW);

    expect(update.healthScore).toBe(100);
    expect(update.healthStatus).toBe('good');
  });

  it('lowers the health when the machine reports a nearly full disk', () => {
    const update = toSnapshotUpdate(snapshot({ freeDiskBytes: 5 * GB }), '1.0.0', NOW);

    expect(update.healthStatus).toBe('critical');
    expect(update.warnings).toHaveLength(1);
  });

  it('keeps the whole reading for the detail screen', () => {
    expect(toSnapshotUpdate(snapshot(), '1.0.0', NOW).lastSnapshot).toBeTruthy();
  });

  // triste
  /* O token mantém a identidade; o nome acompanha o hostname informado pelo agente. */
  it('updates the technical name from the reported hostname', () => {
    expect(toSnapshotUpdate(snapshot({ hostname: 'RECEPCAO-NOVA' }), '1.0.0', NOW).name).toBe(
      'RECEPCAO-NOVA',
    );
  });

  it('never changes the identification the IT team typed', () => {
    const update = toSnapshotUpdate(snapshot(), '1.0.0', NOW);

    expect(update).not.toHaveProperty('displayName');
    expect(update).not.toHaveProperty('responsibleId');
    expect(update).not.toHaveProperty('departmentId');
    expect(update).not.toHaveProperty('notes');
  });
});

describe('toSample', () => {
  // feliz
  it('keeps the four numbers the chart needs, and the instant', () => {
    const sample = toSample(7, snapshot());

    expect(sample.computerId).toBe(7);
    expect(sample.cpuPercent).toBe(30);
    expect(sample.memoryPercent).toBe(50);
    expect(sample.diskPercent).toBe(50);
  });

  /* Numa máquina com cabo e Wi-Fi interessa quanto tráfego houve, não por onde. */
  it('sums every interface into one network number', () => {
    expect(toSample(7, snapshot()).networkBytesPerSec).toBe(600);
  });

  // triste
  /* Dividir por zero daria NaN, e NaN no banco quebra o gráfico inteiro. */
  it('reports zero disk usage instead of dividing by a disk of size zero', () => {
    const sample = toSample(7, snapshot({ totalDiskBytes: 0, freeDiskBytes: 0 }));

    expect(sample.diskPercent).toBe(0);
  });

  it('reports no network traffic as zero, not as missing', () => {
    const quiet = { ...snapshot(), network: [] };

    expect(toSample(7, quiet).networkBytesPerSec).toBe(0);
  });
});

describe('toComputerAlert', () => {
  function alertRow(over: Partial<ComputerAlertRow> = {}): ComputerAlertRow {
    return {
      id: 3,
      computerId: 7,
      metric: 'disk',
      peakValue: 97.4,
      threshold: 90,
      status: 'recovered',
      startedAt: new Date('2026-09-22T11:00:00.000Z'),
      recoveredAt: new Date('2026-09-22T11:35:00.000Z'),
      causeProcess: 'OneDrive.exe',
      createdAt: NOW,
      ...over,
    };
  }

  // feliz
  it('hands the screen dates it can read', () => {
    const alert = toComputerAlert(alertRow());

    expect(alert.startedAt).toBe('2026-09-22T11:00:00.000Z');
    expect(alert.recoveredAt).toBe('2026-09-22T11:35:00.000Z');
  });

  // triste
  /* Sem data de recuperação o episódio está ACONTECENDO. Virar string vazia ou a data de
     hoje faria a ficha anunciar um problema resolvido que ninguém resolveu. */
  it('keeps an unfinished episode without a recovery time', () => {
    const alert = toComputerAlert(alertRow({ status: 'active', recoveredAt: null }));

    expect(alert.recoveredAt).toBeNull();
    expect(alert.status).toBe('active');
  });
});

describe('toComputerLive', () => {
  const heavy = {
    name: 'chrome.exe',
    instanceCount: 14,
    cpuPercent: 42,
    memPercent: 18,
    memBytes: 2 * GB,
    instances: [],
  };
  const light = {
    name: 'explorer.exe',
    instanceCount: 1,
    cpuPercent: 3,
    memPercent: 2,
    memBytes: 200 * 1024 * 1024,
    instances: [],
  };

  const rowWithSnapshot = (over: Partial<AgentSnapshot> = {}) =>
    computerRow({ lastSnapshot: { ...snapshot(), ...over }, lastSeenAt: NOW });

  // feliz
  it('brings everything the agent measured about the machine', () => {
    const live = toComputerLive(rowWithSnapshot(), true);

    expect(live?.cpu.percentPerCore).toEqual([25, 35]);
    expect(live?.memory.usedPercent).toBe(50);
    expect(live?.network).toHaveLength(2);
    expect(live?.isOnline).toBe(true);
  });

  /* Quem abre a lista quer saber o que está pesando: a ordem é do servidor para as telas não
     discordarem entre si. */
  it('sorts the applications by processor use, heaviest first', () => {
    const live = toComputerLive(rowWithSnapshot({ processes: [light, heavy] }), true);

    expect(live?.processes.map((process) => process.name)).toEqual(['chrome.exe', 'explorer.exe']);
  });

  /* O relógio de quem mediu e o de quem recebeu são coisas diferentes, e máquina com a hora
     errada é comum — a tela precisa dos dois para não mentir sozinha. */
  it('keeps when it was measured apart from when it arrived', () => {
    const live = toComputerLive(
      computerRow({
        lastSnapshot: { ...snapshot(), timestamp: '2026-09-22T09:00:00.000Z' },
        lastSeenAt: NOW,
      }),
      false,
    );

    expect(live?.measuredAt).toBe('2026-09-22T09:00:00.000Z');
    expect(live?.receivedAt).toBe(NOW.toISOString());
  });

  // triste
  /* "Nunca enviou" não é "ligada e ociosa": um objeto zerado faria a tela dizer que a máquina
     está de boa quando na verdade o agente nem foi instalado nela. */
  it('answers nothing for a machine that never reported', () => {
    expect(toComputerLive(computerRow(), false)).toBeNull();
  });

  /* Uma versão antiga do agente pode ter gravado uma forma que não existe mais. A coluna é
     jsonb e aceita qualquer coisa — quem recusa é isto aqui, perto do banco. */
  it('answers nothing for a stored reading that no longer fits the contract', () => {
    expect(toComputerLive(computerRow({ lastSnapshot: { cpu: 'muito' } }), false)).toBeNull();
    expect(toComputerLive(computerRow({ lastSnapshot: 'nem json de objeto' }), false)).toBeNull();
  });
});

describe('toComputerListItem', () => {
  // feliz
  /* O número existe só na LISTA: é ele que responde "esta máquina dá trabalho?" de relance,
     sem abrir a ficha de cada uma. */
  it('carries how many tickets the machine gave this month', () => {
    const item = toComputerListItem({ ...computerRow(), lastPreventiveAt: null, activeAlerts: 2, activeAlertMetrics: ['cpu', 'memory'], ticketsThisMonth: 4 }, true);

    expect(item.activeAlertMetrics).toEqual(['cpu', 'memory']);

    expect(item.ticketsThisMonth).toBe(4);
    expect(item.isOnline).toBe(true);
  });

  // triste
  it('keeps zero as zero, and not as absence', () => {
    expect(
      toComputerListItem({ ...computerRow(), lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [], ticketsThisMonth: 0 }, false).ticketsThisMonth,
    ).toBe(0);
  });
});


describe('toComputerListItem maintenance signals', () => {
  // feliz
  it('exposes a due preventive and current alerts without changing the resource score', () => {
    const item = toComputerListItem({ ...computerRow(), ticketsThisMonth: 0,
      lastPreventiveAt: new Date('2020-01-01T12:00:00.000Z'), activeAlerts: 2, activeAlertMetrics: [] }, true);
    expect(item.preventiveStatus).toBe('due');
    expect(item.lastPreventiveAt).toBe('2020-01-01T12:00:00.000Z');
    expect(item.activeAlerts).toBe(2);
    expect(item.healthScore).toBe(computerRow().healthScore);
  });

  it('clears a preventive need once maintenance is recorded', () => {
    const item = toComputerListItem({ ...computerRow(), ticketsThisMonth: 0,
      lastPreventiveAt: new Date(), activeAlerts: 0, activeAlertMetrics: [] }, true);
    expect(item.preventiveStatus).toBe('ok');
    expect(item.activeAlerts).toBe(0);
  });

  // triste
  it('distinguishes no maintenance history from an up-to-date preventive', () => {
    const item = toComputerListItem({ ...computerRow(), ticketsThisMonth: 0,
      lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [] }, false);
    expect(item.preventiveStatus).toBe('never');
    expect(item.lastPreventiveAt).toBeNull();
  });

  it('does not demand preventive work on archived devices', () => {
    const item = toComputerListItem({ ...computerRow(), isArchived: true, ticketsThisMonth: 0,
      lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [] }, false);
    expect(item.preventiveStatus).toBeNull();
  });
});

describe('toComputer references', () => {
  afterEach(() => forgetReferenceNames());

  // feliz
  it('writes the name and photo of the responsible and the HR department name, from the ids', () => {
    rememberPeople([{ id: 'person-1', name: 'Ana Exemplo', email: 'ana@exemplo.invalid', image: '/ana.png' }]);
    rememberDepartments([{ id: 12, name: 'Fiscal' }]);

    const computer = toComputer(
      computerRow({ responsibleId: 'person-1', departmentId: 12, notes: 'Mesa 3\nLocal anterior: RECEPÇÃO' }),
      false,
    );

    expect(computer).toMatchObject({
      responsibleId: 'person-1',
      responsibleName: 'Ana Exemplo',
      responsibleAvatarUrl: '/ana.png',
      departmentId: 12,
      departmentName: 'Fiscal',
      notes: 'Mesa 3\nLocal anterior: RECEPÇÃO',
    });
    expect(computer).not.toHaveProperty('location');
  });

  // triste
  it('leaves the names empty, never the raw id, when the person or department is unknown', () => {
    const computer = toComputer(computerRow({ responsibleId: 'gone', departmentId: 99 }), false);

    expect(computer.responsibleName).toBeNull();
    expect(computer.responsibleAvatarUrl).toBeNull();
    expect(computer.departmentName).toBeNull();
  });
});

describe('toComputerInsert references', () => {
  // feliz
  it('stores the ids and the trimmed notes, and never a location', () => {
    const insert = toComputerInsert(
      { name: ' PC-1 ', kind: 'desktop', responsibleId: ' person-1 ', departmentId: 12, notes: ' Mesa ' },
      'hash',
      ANA,
    );

    expect(insert).toMatchObject({ responsibleId: 'person-1', departmentId: 12, notes: 'Mesa' });
    expect(insert).not.toHaveProperty('location');
  });

  // triste
  it('stores nulls for an empty responsible and blank notes', () => {
    const insert = toComputerInsert({ name: 'PC-1', kind: 'desktop', responsibleId: null, notes: '   ' }, 'hash', ANA);

    expect(insert).toMatchObject({ responsibleId: null, departmentId: null, notes: null });
  });
});
