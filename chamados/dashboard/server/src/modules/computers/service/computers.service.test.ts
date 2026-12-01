import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { type AgentSnapshot } from '@template/shared/schemas/agent-snapshot.schema';
import { computerListQuerySchema } from '@template/shared/schemas/computer.schema';
import { sql } from 'drizzle-orm';
import ExcelJS from 'exceljs';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { forgetReferenceNames } from '../../../lib/db/reference-names.util';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type DepartmentsService } from '../../departments/service/departments.service';
import { type BoardDrillResolver } from '../../dashboard-boards/board-drill.token';
import { REPORT_FETCH_LIMIT, REPORT_MAX_ROWS } from '../../../lib/report/report-limit.util';
import { AgentPresenceService } from '../presence/agent-presence.service';
import { LiveWatchService } from '../presence/live-watch.service';
import { type ComputersRepository } from '../repository/computers.repository';
import { hashComputerToken } from '../token/computer-token.util';
import {
  ComputersService,
  SAMPLE_MIN_INTERVAL_MS,
  SAMPLE_RETENTION_DAYS,
} from './computers.service';

const GB = 1024 ** 3;

const ana: RequestUser = { id: '1', email: 'ana@azuos.com.br', name: 'Ana', role: 'admin' };

/** Ninguém identificado: é o que o guard bloquearia antes, e o que a policy recusa aqui. */
const noRole = { ...ana, role: undefined } as unknown as RequestUser;

function computerRow(over: Partial<ComputerRow> = {}): ComputerRow {
  return {
    id: 7,
    name: 'RECEPCAO-01',
    displayName: null,
    responsibleId: null,
    departmentId: null,
    notes: null,
    kind: 'desktop',
    tokenHash: hashComputerToken('token-de-verdade'),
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
    createdBy: ana.email,
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function snapshot(
  over: { cpu?: number; memory?: number; freeDiskBytes?: number; hostname?: string } = {},
): AgentSnapshot {
  return {
    timestamp: '2026-09-22T12:00:00.000Z',
    host: {
      hostname: over.hostname ?? 'RECEPCAO-01',
      os: 'windows',
      platform: 'Windows 11',
      platformVersion: '10.0',
      kernelVersion: '10.0',
      arch: 'amd64',
      cpuModel: 'Intel Core i5',
      logicalCpus: 12,
      physicalCpus: 6,
      totalMemoryBytes: 16 * GB,
      macAddress: '00:11:22:33:44:55',
      localIp: '192.168.0.31',
      totalDiskBytes: 500 * GB,
      freeDiskBytes: over.freeDiskBytes ?? 250 * GB,
      uptimeSeconds: 3600,
      bootTime: '2026-09-22T11:00:00.000Z',
    },
    cpu: { percentTotal: over.cpu ?? 30, percentPerCore: [] },
    memory: {
      totalBytes: 16 * GB,
      usedBytes: 8 * GB,
      freeBytes: 8 * GB,
      usedPercent: over.memory ?? 50,
      swapTotalBytes: 0,
      swapUsedBytes: 0,
      swapUsedPercent: 0,
    },
    disks: [],
    diskIo: { readBytesPerSec: 0, writeBytesPerSec: 0 },
    network: [],
    processes: [
      {
        name: 'chrome',
        instanceCount: 9,
        cpuPercent: 180,
        memPercent: 12,
        memBytes: 2 * GB,
        instances: [],
      },
      {
        name: 'explorer',
        instanceCount: 1,
        cpuPercent: 1,
        memPercent: 1,
        memBytes: GB,
        instances: [],
      },
    ],
  };
}

function makeService(
  repository: Partial<ComputersRepository>,
  presence = new AgentPresenceService(),
  watch = new LiveWatchService(),
  drills?: BoardDrillResolver,
  directory?: UserDirectoryProvider,
) {
  return {
    service: new ComputersService(repository as ComputersRepository, presence, watch, drills, directory),
    presence,
    watch,
  };
}

const query = (overrides: Record<string, unknown> = {}) => computerListQuerySchema.parse(overrides);

/** O diretório do admin-console, fingido: só a lista do escritório inteiro importa aqui. */
function directoryWith(listAllUsers: () => Promise<unknown>): UserDirectoryProvider {
  return { listAllUsers: vi.fn(listAllUsers) } as unknown as UserDirectoryProvider;
}

const listRow = (over: Partial<ComputerRow> = {}) => ({
  ...computerRow(over),
  lastPreventiveAt: null,
  activeAlerts: 0,
  activeAlertMetrics: [],
  ticketsThisMonth: 0,
});

describe('ComputersService.list — responsible', () => {
  const people = [
    { id: 'person-ana', name: 'Ana Exemplo', email: 'ana@exemplo.invalid', image: '/avatars/ana.png', banned: false },
  ];

  afterEach(() => forgetReferenceNames());

  // feliz
  it('brings the directory name and photo of each responsible, by the stored id', async () => {
    const list = vi.fn().mockResolvedValue({
      rows: [listRow({ id: 1, responsibleId: 'person-ana' }), listRow({ id: 2, responsibleId: 'person-gone' })],
      total: 2,
    });
    const { service } = makeService({ list }, undefined, undefined, undefined, directoryWith(() => Promise.resolve(people)));

    const page = await service.list(ana, query());

    expect(page.items.map(({ responsibleId, responsibleName, responsibleAvatarUrl }) => ({ responsibleId, responsibleName, responsibleAvatarUrl }))).toEqual([
      { responsibleId: 'person-ana', responsibleName: 'Ana Exemplo', responsibleAvatarUrl: '/avatars/ana.png' },
      { responsibleId: 'person-gone', responsibleName: null, responsibleAvatarUrl: null },
    ]);
  });

  // feliz
  it('filters by the chosen person id, without asking the directory to translate it', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list }, undefined, undefined, undefined, directoryWith(() => Promise.reject(new Error('fora'))));

    await service.list(ana, query({ responsibleId: 'person-ana' }));

    expect(list).toHaveBeenCalledWith(expect.anything(), undefined, undefined, { kind: 'person', id: 'person-ana' }, []);
  });

  // feliz
  it('asks for machines without responsible', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list }, undefined, undefined, undefined, directoryWith(() => Promise.resolve(people)));

    await service.list(ana, query({ responsibleId: 'none' }));

    expect(list).toHaveBeenCalledWith(expect.anything(), undefined, undefined, { kind: 'none' }, []);
  });

  // feliz
  it('finds machines by the responsible name in the free search, through the person ids', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list }, undefined, undefined, undefined, directoryWith(() => Promise.resolve(people)));

    await service.list(ana, query({ search: 'ana ex' }));

    expect(list).toHaveBeenCalledWith(expect.anything(), undefined, undefined, undefined, ['person-ana']);
  });

  // triste
  it('keeps the inventory up, showing no name, when the directory fails', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [listRow({ responsibleId: 'person-ana' })], total: 1 });
    const { service } = makeService({ list }, undefined, undefined, undefined, directoryWith(() => Promise.reject(new Error('fora'))));

    const page = await service.list(ana, query());

    expect(page.items[0]).toMatchObject({ responsibleId: 'person-ana', responsibleName: null, responsibleAvatarUrl: null });
  });

  // feliz
  it('applies the same responsible filter to the report and names the person in it', async () => {
    const listAll = vi.fn().mockResolvedValue([computerRow({ responsibleId: 'person-ana' })]);
    const { service } = makeService({ listAll }, undefined, undefined, undefined, directoryWith(() => Promise.resolve(people)));

    await service.exportList(ana, { format: 'xlsx', responsibleId: 'person-ana' });

    expect(listAll).toHaveBeenCalledWith(expect.anything(), undefined, undefined, { kind: 'person', id: 'person-ana' }, []);
  });
});

describe('ComputersService — responsible and department checks on save', () => {
  const people = [
    { id: 'person-ana', name: 'Ana Exemplo', email: 'ana@exemplo.invalid', image: null, banned: false },
    { id: 'person-old', name: 'Conta Antiga', email: 'antiga@exemplo.invalid', image: null, banned: true },
  ];
  const departments = (assertOfficial = vi.fn().mockResolvedValue(undefined)) =>
    ({ assertOfficial, catalog: vi.fn().mockResolvedValue(null) }) as unknown as DepartmentsService;

  function setup(directory?: UserDirectoryProvider, hr?: DepartmentsService, current = computerRow()) {
    const repository = {
      insert: vi.fn().mockImplementation((values: Partial<ComputerRow>) => Promise.resolve(computerRow(values))),
      update: vi.fn().mockImplementation((_id: number, values: Partial<ComputerRow>) => Promise.resolve(computerRow(values))),
      findById: vi.fn().mockResolvedValue(current),
    };
    const service = new ComputersService(
      repository as unknown as ComputersRepository,
      new AgentPresenceService(),
      new LiveWatchService(),
      undefined,
      directory,
      hr,
    );

    return { service, repository };
  }

  // feliz
  it('saves a responsible who is an active person of the directory, by id', async () => {
    const { service, repository } = setup(directoryWith(() => Promise.resolve(people)), departments());

    await service.create(ana, { name: 'PC-1', kind: 'desktop', responsibleId: 'person-ana', departmentId: 12 });

    expect(repository.insert).toHaveBeenCalledWith(expect.objectContaining({ responsibleId: 'person-ana', departmentId: 12 }));
  });

  // triste
  it('refuses with 400 an id that is not an active person of the directory', async () => {
    const { service, repository } = setup(directoryWith(() => Promise.resolve(people)), departments());

    await expect(service.create(ana, { name: 'PC-1', kind: 'desktop', responsibleId: 'person-x' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.update(ana, 7, { responsibleId: 'person-old' })).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.insert).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  // triste
  it('refuses with 503, instead of accepting blindly, when the directory is down', async () => {
    const { service, repository } = setup(directoryWith(() => Promise.reject(new Error('fora'))), departments());

    await expect(service.update(ana, 7, { responsibleId: 'person-ana' })).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  // triste
  it('refuses a department that HR does not have, before writing', async () => {
    const hr = departments(vi.fn().mockRejectedValue(new BadRequestException('fora da lista')));
    const { service, repository } = setup(directoryWith(() => Promise.resolve(people)), hr);

    await expect(service.update(ana, 7, { departmentId: 99 })).rejects.toBeInstanceOf(BadRequestException);
    expect(repository.update).not.toHaveBeenCalled();
  });

  // triste
  it('refuses with 503 a department when the HR list is not wired at all', async () => {
    const { service } = setup(directoryWith(() => Promise.resolve(people)));

    await expect(service.update(ana, 7, { departmentId: 12 })).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  // feliz
  it('does not re-check what did not change, so a machine of someone who left stays editable', async () => {
    const listAllUsers = vi.fn().mockResolvedValue(people);
    const hr = departments();
    const { service, repository } = setup(
      { listAllUsers } as unknown as UserDirectoryProvider,
      hr,
      computerRow({ responsibleId: 'person-old', departmentId: 40 }),
    );

    await service.update(ana, 7, { responsibleId: 'person-old', departmentId: 40, displayName: 'Mesa 2' });

    expect(listAllUsers).not.toHaveBeenCalled();
    expect(hr.assertOfficial).not.toHaveBeenCalled();
    expect(repository.update).toHaveBeenCalled();
  });
});


describe('ComputersService — "Não informado" department', () => {
  function serviceWith(list: ReturnType<typeof vi.fn>, hr?: DepartmentsService) {
    return new ComputersService(
      { list } as unknown as ComputersRepository,
      new AgentPresenceService(),
      new LiveWatchService(),
      undefined,
      undefined,
      hr,
    );
  }

  // feliz
  /* Sem departamento E no "Não informado" do RH: para a equipe, os dois dizem a mesma coisa. */
  it('asks for the machines without a department and the ones in the HR "Não informado"', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const hr = {
      catalog: vi.fn().mockResolvedValue(null),
      officialOptions: vi.fn().mockResolvedValue([
        { id: 3, name: 'Fiscal' },
        { id: 9, name: 'Não informado' },
      ]),
    } as unknown as DepartmentsService;

    await serviceWith(list, hr).list(ana, query({ departmentId: 'none' }));

    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 'none', noDepartmentIds: [9] }),
      undefined,
      undefined,
      undefined,
      [],
    );
  });

  // triste
  it('still asks for the machines without a department when HR does not answer', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });

    await serviceWith(list).list(ana, query({ departmentId: 'none' }));

    expect(list).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 'none', noDepartmentIds: [] }),
      undefined,
      undefined,
      undefined,
      [],
    );
  });
});

describe('ComputersService — upgrade filter', () => {
  // feliz
  it('hands the upgrade filter to the list and to the report', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const listAll = vi.fn().mockResolvedValue([]);
    const { service } = makeService({ list, listAll });

    await service.list(ana, query({ upgrade: 'cpu' }));
    await service.exportList(ana, { format: 'xlsx', upgrade: 'any' });

    expect(list).toHaveBeenCalledWith(expect.objectContaining({ upgrade: 'cpu' }), undefined, undefined, undefined, []);
    expect(listAll).toHaveBeenCalledWith(expect.objectContaining({ upgrade: 'any' }), undefined, undefined, undefined, []);
  });

  // triste
  it('sends no upgrade filter while it is off', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list });

    await service.list(ana, query());

    expect(list.mock.calls[0]?.[0].upgrade).toBeUndefined();
  });
});

describe('ComputersService.list', () => {
  // feliz
  it('narrows the inventory to the board block that was clicked', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const cut = sql`true`;
    const drillCondition = vi.fn().mockResolvedValue(cut);
    const { service } = makeService({ list }, undefined, undefined, { drillCondition });
    const drill = JSON.stringify({ source: 'computers', groupBy: 'kind', filterId: null, key: 'notebook' });

    await service.list(ana, query({ drill }));

    expect(drillCondition).toHaveBeenCalledWith(ana, expect.objectContaining({ key: 'notebook' }), [
      'computers',
    ]);
    expect(list).toHaveBeenCalledWith(expect.anything(), undefined, cut, undefined, []);
  });

  // triste
  it('lists without a cut when no block was clicked', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const drillCondition = vi.fn();
    const { service } = makeService({ list }, undefined, undefined, { drillCondition });

    await service.list(ana, query());

    expect(drillCondition).not.toHaveBeenCalled();
    expect(list).toHaveBeenCalledWith(expect.anything(), undefined, undefined, undefined, []);
  });

  // triste
  it('refuses a cut from another source instead of filtering the wrong table', async () => {
    const list = vi.fn();
    const drillCondition = vi.fn().mockRejectedValue(new Error('outra fonte'));
    const { service } = makeService({ list }, undefined, undefined, { drillCondition });
    const drill = JSON.stringify({ source: 'maintenances', groupBy: 'type', filterId: null, key: 'preventive' });

    await expect(service.list(ana, query({ drill }))).rejects.toThrow('outra fonte');
    expect(list).not.toHaveBeenCalled();
  });

  it('filters by live connections before repository pagination and counting', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [{ ...computerRow(), lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [], ticketsThisMonth: 0 }], total: 1 });
    const presence = new AgentPresenceService();
    presence.connect(7, 'RECEPCAO-01');
    const { service } = makeService({ list }, presence);
    const onlyOnline = query({ onlyOnline: true, page: 2, pageSize: 1 });

    await service.list(ana, onlyOnline);

    expect(list).toHaveBeenCalledWith(onlyOnline, { onlineIds: [7], wantOnline: true }, undefined, undefined, []);
  });

  // triste
  it('passes an empty set to the repository when no agent is connected', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list });
    const onlyOnline = query({ onlyOnline: true });

    const page = await service.list(ana, onlyOnline);

    expect(list).toHaveBeenCalledWith(onlyOnline, { onlineIds: [], wantOnline: true }, undefined, undefined, []);
    expect(page.total).toBe(0);
  });

  // feliz
  it('asks the repository for the machines OUTSIDE the live connections when offline is wanted', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const presence = new AgentPresenceService();
    presence.connect(7, 'RECEPCAO-01');
    const { service } = makeService({ list }, presence);
    const onlyOffline = query({ onlyOffline: true });

    await service.list(ana, onlyOffline);

    expect(list).toHaveBeenCalledWith(onlyOffline, { onlineIds: [7], wantOnline: false }, undefined, undefined, []);
  });

  // triste
  it('sends no connection filter when the screen did not ask for one', async () => {
    const list = vi.fn().mockResolvedValue({ rows: [], total: 0 });
    const { service } = makeService({ list });
    const all = query();

    await service.list(ana, all);

    expect(list).toHaveBeenCalledWith(all, undefined, undefined, undefined, []);
  });
  // feliz
  it('returns the page translated into the contract', async () => {
    const { service } = makeService({
      list: vi.fn().mockResolvedValue({ rows: [{ ...computerRow(), lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [], ticketsThisMonth: 0 }], total: 1 }),
    });

    const page = await service.list(ana, query());

    expect(page.items[0]?.name).toBe('RECEPCAO-01');
    expect(page.total).toBe(1);
  });

  /* Estar online é ter conexão aberta agora — o banco não sabe disso. */
  it('marks as online only the machines with a live connection', async () => {
    const presence = new AgentPresenceService();
    presence.connect(7, 'RECEPCAO-01');
    const { service } = makeService(
      {
        list: vi
          .fn()
          .mockResolvedValue({ rows: [7, 8].map((id) => ({ ...computerRow({ id }), lastPreventiveAt: null, activeAlerts: 0, activeAlertMetrics: [], ticketsThisMonth: 0 })), total: 2 }),
      },
      presence,
    );

    const page = await service.list(ana, query());

    expect(page.items[0]?.isOnline).toBe(true);
    expect(page.items[1]?.isOnline).toBe(false);
  });

  // triste
  it('refuses an unidentified request without touching the repository', async () => {
    const list = vi.fn();
    const { service } = makeService({ list });

    await expect(service.list(noRole, query())).rejects.toThrow(ForbiddenException);
    expect(list).not.toHaveBeenCalled();
  });
});

describe('ComputersService.exportList', () => {
  it('applies the live connection filter to exports too', async () => {
    const listAll = vi.fn().mockResolvedValue([computerRow()]);
    const presence = new AgentPresenceService();
    presence.connect(7, 'RECEPCAO-01');
    const { service } = makeService({ listAll }, presence);

    await service.exportList(ana, { format: 'pdf', onlyOnline: true });

    expect(listAll).toHaveBeenCalledWith({ format: 'pdf', onlyOnline: true }, { onlineIds: [7], wantOnline: true }, undefined, undefined, []);
  });
  // feliz
  it('builds the file from every machine that matched, not only a page', async () => {
    const listAll = vi.fn().mockResolvedValue([computerRow(), computerRow({ id: 8 })]);
    const { service } = makeService({ listAll });

    const report = await service.exportList(ana, { format: 'pdf', departmentId: 3 });

    expect(listAll).toHaveBeenCalledWith({ format: 'pdf', departmentId: 3 }, undefined, undefined, undefined, []);
    expect(report.fileName).toBe('inventario.pdf');
    expect(report.buffer.length).toBeGreaterThan(0);
  });

  // triste
  /* O repositório devolve uma linha a mais que o teto quando há mais: o arquivo sai cortado no
     teto e o subtítulo avisa, para ninguém tomar o relatório por completo. */
  it('cuts the file at the ceiling and warns in the subtitle when there is more', async () => {
    const rows = Array.from({ length: REPORT_FETCH_LIMIT }, (_, index) =>
      computerRow({ id: index + 1 }),
    );
    const { service } = makeService({ listAll: vi.fn().mockResolvedValue(rows) });

    const report = await service.exportList(ana, { format: 'xlsx' });

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(report.buffer as unknown as ExcelJS.Buffer);
    const sheet = workbook.worksheets[0];
    /* O subtítulo fica na linha 3, a última da faixa azul do topo. */
    expect(String(sheet?.getRow(3).getCell(1).value)).toMatch(/^Só os primeiros 5\.000 computadores/);
    /* Faixa (3 linhas), fio amarelo, respiro e cabeçalho: os dados começam na linha 7. */
    expect(sheet?.rowCount).toBe(REPORT_MAX_ROWS + 6);
    /* Prazo próprio: montar e reler uma planilha de cinco mil linhas leva perto de um segundo
       sozinho, e estoura os cinco do padrão quando a máquina está rodando tudo junto. */
  }, 30_000);

  it('refuses an unidentified request without touching the repository', async () => {
    const listAll = vi.fn();
    const { service } = makeService({ listAll });

    await expect(service.exportList(noRole, { format: 'pdf' })).rejects.toThrow(ForbiddenException);
    expect(listAll).not.toHaveBeenCalled();
  });
});

describe('ComputersService.create', () => {
  // feliz
  it('returns the token once, and stores only its hash', async () => {
    const insert = vi.fn().mockResolvedValue(computerRow());
    const { service } = makeService({ insert });

    const created = await service.create(ana, { name: 'RECEPCAO-01', kind: 'desktop' });

    expect(created.token).toBeTruthy();
    const stored = insert.mock.calls[0]?.[0].tokenHash;
    expect(stored).toBe(hashComputerToken(created.token));
    expect(stored).not.toBe(created.token);
  });

  /* Máquina recém-cadastrada ainda não tem agente instalado. */
  it('reports a freshly registered machine as offline', async () => {
    const { service } = makeService({ insert: vi.fn().mockResolvedValue(computerRow()) });

    expect((await service.create(ana, { name: 'PC-1', kind: 'desktop' })).computer.isOnline).toBe(false);
  });

  // triste
  it('refuses an unidentified request without writing', async () => {
    const insert = vi.fn();
    const { service } = makeService({ insert });

    await expect(service.create(noRole, { name: 'PC-1', kind: 'desktop' })).rejects.toThrow(ForbiddenException);
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('ComputersService.regenerateToken', () => {
  // feliz
  it('gives a new token and stores its hash, invalidating the old one', async () => {
    const update = vi.fn().mockResolvedValue(computerRow());
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(computerRow()), update });

    const created = await service.regenerateToken(ana, 7);

    expect(update.mock.calls[0]?.[1].tokenHash).toBe(hashComputerToken(created.token));
  });

  // triste
  it('does not write when the machine does not exist', async () => {
    const update = vi.fn();
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(null), update });

    await expect(service.regenerateToken(ana, 99)).rejects.toThrow(NotFoundException);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('ComputersService.authenticateAgent', () => {
  // feliz
  it('accepts the agent whose token matches the stored hash', async () => {
    const { service } = makeService({
      findByTokenHash: vi.fn().mockResolvedValue(computerRow()),
    });

    const result = await service.authenticateAgent('token-de-verdade');

    expect(result.ok).toBe(true);
  });

  it('looks the machine up by the hash, never by the raw token', async () => {
    const findByTokenHash = vi.fn().mockResolvedValue(computerRow());
    const { service } = makeService({ findByTokenHash });

    await service.authenticateAgent('token-de-verdade');

    expect(findByTokenHash).toHaveBeenCalledWith(hashComputerToken('token-de-verdade'));
  });

  // triste
  it('refuses a token that matches nobody', async () => {
    const { service } = makeService({ findByTokenHash: vi.fn().mockResolvedValue(null) });

    const result = await service.authenticateAgent('token-inventado');

    expect(result).toEqual({ ok: false, reason: 'invalid-token' });
  });

  /* Bloquear é como o TI tira do ar um coletor que não devia enviar, sem caçar o token. */
  it('refuses a blocked machine even with a valid token', async () => {
    const { service } = makeService({
      findByTokenHash: vi.fn().mockResolvedValue(computerRow({ isBlocked: true })),
    });

    const result = await service.authenticateAgent('token-de-verdade');

    expect(result).toEqual({ ok: false, reason: 'blocked' });
  });
});

describe('ComputersService.ingest', () => {
  function ingestService(over: Partial<ComputersRepository> = {}) {
    const update = vi.fn().mockResolvedValue(computerRow());
    const insertSample = vi.fn().mockResolvedValue(undefined);
    const insertAlert = vi.fn().mockResolvedValue(computerRow());
    const updateAlert = vi.fn().mockResolvedValue(undefined);
    const findActiveAlert = vi.fn().mockResolvedValue(null);
    const { service } = makeService({
      update,
      findByName: vi.fn().mockResolvedValue(null),
      insertSample,
      insertAlert,
      updateAlert,
      findActiveAlert,
      ...over,
    });

    return { service, update, insertSample, insertAlert, updateAlert, findActiveAlert };
  }

  // feliz
  it('records the hardware and the usage sample', async () => {
    const { service, update, insertSample } = ingestService();

    await service.ingest(computerRow(), snapshot({ hostname: 'RECEPCAO-RENOMEADA' }), '1.0.0');

    expect(update.mock.calls[0]?.[1].cpuModel).toBe('Intel Core i5');
    expect(update.mock.calls[0]?.[1].name).toBe('RECEPCAO-RENOMEADA');
    expect(insertSample).toHaveBeenCalledOnce();
  });

  it('opens an alert when a metric crosses the line, blaming the heaviest process', async () => {
    const { service, insertAlert } = ingestService();

    await service.ingest(computerRow(), snapshot({ cpu: 99 }), '1.0.0');

    expect(insertAlert).toHaveBeenCalledOnce();
    expect(insertAlert.mock.calls[0]?.[0]).toMatchObject({ metric: 'cpu', causeProcess: 'chrome' });
  });

  it('closes the open alert once the metric came back down', async () => {
    const { service, updateAlert } = ingestService({
      findActiveAlert: vi
        .fn()
        .mockImplementation((_id: number, metric: string) =>
          metric === 'cpu' ? { id: 55, peakValue: 99 } : null,
        ),
    });

    await service.ingest(computerRow(), snapshot({ cpu: 20 }), '1.0.0');

    expect(updateAlert).toHaveBeenCalledWith(55, expect.objectContaining({ status: 'recovered' }));
  });

  it('raises the peak of an open alert when the reading got worse', async () => {
    const { service, updateAlert } = ingestService({
      findActiveAlert: vi
        .fn()
        .mockImplementation((_id: number, metric: string) =>
          metric === 'cpu' ? { id: 55, peakValue: 98 } : null,
        ),
    });

    await service.ingest(computerRow(), snapshot({ cpu: 100 }), '1.0.0');

    expect(updateAlert).toHaveBeenCalledWith(55, { peakValue: 100 });
  });

  // triste
  it('opens nothing on a calm machine', async () => {
    const { service, insertAlert, updateAlert } = ingestService();

    await service.ingest(computerRow(), snapshot(), '1.0.0');

    expect(insertAlert).not.toHaveBeenCalled();
    expect(updateAlert).not.toHaveBeenCalled();
  });

  /* Escrever a cada leitura alta transformaria um problema de dez minutos em vinte linhas. */
  it('does not write again when an open alert did not get worse', async () => {
    const { service, insertAlert, updateAlert } = ingestService({
      findActiveAlert: vi
        .fn()
        .mockImplementation((_id: number, metric: string) =>
          metric === 'cpu' ? { id: 55, peakValue: 100 } : null,
        ),
    });

    await service.ingest(computerRow(), snapshot({ cpu: 99 }), '1.0.0');

    expect(insertAlert).not.toHaveBeenCalled();
    expect(updateAlert).not.toHaveBeenCalled();
  });

  it('does not open a second alert for a metric that already has one', async () => {
    const { service, insertAlert } = ingestService({
      findActiveAlert: vi
        .fn()
        .mockImplementation((_id: number, metric: string) =>
          metric === 'cpu' ? { id: 55, peakValue: 99 } : null,
        ),
    });

    await service.ingest(computerRow(), snapshot({ cpu: 99 }), '1.0.0');

    expect(insertAlert).not.toHaveBeenCalled();
  });
});

describe('ComputersService history pace', () => {
  // feliz
  /* Ficha aberta: o agente manda a cada segundo, mas o histórico guarda no ritmo normal. */
  it('records at most one sample per machine inside the minimum interval', async () => {
    const insertSample = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      update: vi.fn().mockResolvedValue(computerRow()),
      findByName: vi.fn().mockResolvedValue(null),
      insertSample,
      findActiveAlert: vi.fn().mockResolvedValue(null),
    });
    vi.useFakeTimers({ now: new Date('2026-10-17T12:00:00Z') });

    try {
      await service.ingest(computerRow(), snapshot(), '1.0.0');
      vi.advanceTimersByTime(1_000);
      await service.ingest(computerRow(), snapshot(), '1.0.0');
      vi.advanceTimersByTime(SAMPLE_MIN_INTERVAL_MS);
      await service.ingest(computerRow(), snapshot(), '1.0.0');
    } finally {
      vi.useRealTimers();
    }

    expect(insertSample).toHaveBeenCalledTimes(2);
  });

  // triste
  /* O ritmo é por máquina: uma ocupada não pode calar a outra. */
  it('does not let one machine hold back the samples of another', async () => {
    const insertSample = vi.fn().mockResolvedValue(undefined);
    const { service } = makeService({
      update: vi.fn().mockResolvedValue(computerRow()),
      findByName: vi.fn().mockResolvedValue(null),
      insertSample,
      findActiveAlert: vi.fn().mockResolvedValue(null),
    });

    await service.ingest(computerRow({ id: 1 }), snapshot(), '1.0.0');
    await service.ingest(computerRow({ id: 2 }), snapshot(), '1.0.0');

    expect(insertSample).toHaveBeenCalledTimes(2);
  });
});

describe('ComputersService.deleteOldSamples', () => {
  // feliz
  it('deletes the samples older than the retention window', async () => {
    const deleteSamplesOlderThan = vi.fn().mockResolvedValue(42);
    const { service } = makeService({ deleteSamplesOlderThan });

    const deleted = await service.deleteOldSamples(new Date('2026-10-17T06:00:00Z'));

    expect(deleted).toBe(42);
    expect(deleteSamplesOlderThan).toHaveBeenCalledWith(
      new Date(`2026-10-${17 - SAMPLE_RETENTION_DAYS}T06:00:00Z`),
    );
  });

  // triste
  it('lets the database refusal reach the caller', async () => {
    const { service } = makeService({
      deleteSamplesOlderThan: vi.fn().mockRejectedValue(new Error('banco fora do ar')),
    });

    await expect(service.deleteOldSamples()).rejects.toThrow('banco fora do ar');
  });
});

describe('ComputersService.samples', () => {
  // feliz
  it('brings the usage series translated into the contract', async () => {
    const { service } = makeService({
      findById: vi.fn().mockResolvedValue(computerRow()),
      listSamplesSince: vi.fn().mockResolvedValue([
        {
          sampledAt: new Date('2026-09-22T12:00:00.000Z'),
          cpuPercent: 30,
          memoryPercent: 50,
          diskPercent: 40,
          networkBytesPerSec: 100,
        },
      ]),
    });

    const samples = await service.samples(ana, 7);

    expect(samples[0]?.sampledAt).toBe('2026-09-22T12:00:00.000Z');
  });

  // triste
  it('says the machine was not found instead of returning an empty chart', async () => {
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(null) });

    await expect(service.samples(ana, 99)).rejects.toThrow(NotFoundException);
  });

  it('refuses an unidentified request', async () => {
    const { service } = makeService({ findById: vi.fn() });

    await expect(service.samples(noRole, 7)).rejects.toThrow(ForbiddenException);
  });
});

describe('ComputersService.live', () => {
  // feliz
  it('brings the last full reading, saying whether the machine is connected now', async () => {
    const presence = new AgentPresenceService();
    presence.connect(7, 'RECEPCAO-01');

    const { service } = makeService(
      {
        findById: vi
          .fn()
          .mockResolvedValue(
            computerRow({ id: 7, lastSnapshot: snapshot(), lastSeenAt: new Date() }),
          ),
      },
      presence,
    );

    const live = await service.live(ana, 7);

    expect(live?.isOnline).toBe(true);
    expect(live?.cpu.percentTotal).toBe(30);
    expect(live?.memory.usedPercent).toBe(50);
  });

  // triste
  /* Cadastrada e sem agente instalado: a tela precisa dizer isso, e não mostrar zeros. */
  it('answers nothing for a machine that never reported', async () => {
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(computerRow()) });

    expect(await service.live(ana, 7)).toBeNull();
  });

  it('says the machine was not found', async () => {
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(null) });

    await expect(service.live(ana, 99)).rejects.toThrow(NotFoundException);
  });

  it('refuses an unidentified request', async () => {
    const { service } = makeService({ findById: vi.fn() });

    await expect(service.live(noRole, 7)).rejects.toThrow(ForbiddenException);
  });
});

describe('ComputersService.dispose', () => {
  // feliz
  it('stamps the day the machine left, with the type and the reason', async () => {
    const update = vi.fn().mockResolvedValue(computerRow({ disposedAt: new Date() }));
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(computerRow()), update });

    await service.dispose(ana, 7, { type: 'defect', reason: '  Placa-mãe queimada  ' });

    expect(update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ disposalType: 'defect', disposalReason: 'Placa-mãe queimada' }),
    );
    expect(vi.mocked(update).mock.calls[0]?.[1].disposedAt).toBeInstanceOf(Date);
  });

  /* Mudar de "defeito" para "lixo" não é uma saída nova: a máquina saiu quando saiu. */
  it('keeps the original date when the type changes later', async () => {
    const left = new Date('2026-06-01T12:00:00.000Z');
    const update = vi.fn().mockResolvedValue(computerRow({ disposedAt: left }));
    const { service } = makeService({
      findById: vi
        .fn()
        .mockResolvedValue(
          computerRow({ disposedAt: left, disposalType: 'defect', disposalReason: 'x' }),
        ),
      update,
    });

    await service.dispose(ana, 7, { type: 'scrap', reason: 'Não liga mais' });

    expect(vi.mocked(update).mock.calls[0]?.[1].disposedAt).toBe(left);
  });

  // triste
  it('refuses an unidentified request without writing', async () => {
    const update = vi.fn();
    const { service } = makeService({ update });

    await expect(service.dispose(noRole, 7, { type: 'scrap', reason: 'x' })).rejects.toThrow(
      ForbiddenException,
    );
    expect(update).not.toHaveBeenCalled();
  });

  it('answers not found, without writing, when the machine is gone', async () => {
    const update = vi.fn();
    const { service } = makeService({ findById: vi.fn().mockResolvedValue(null), update });

    await expect(service.dispose(ana, 99, { type: 'scrap', reason: 'x' })).rejects.toThrow(
      NotFoundException,
    );
    expect(update).not.toHaveBeenCalled();
  });
});

describe('ComputersService.restore', () => {
  // feliz
  /* Voltar ao inventário limpa o descarte INTEIRO: um motivo pendurado numa máquina em uso
     faria a ficha contar uma história que já não é verdade. */
  it('clears the whole disposal when the machine comes back', async () => {
    const update = vi.fn().mockResolvedValue(computerRow());
    const { service } = makeService({
      findById: vi
        .fn()
        .mockResolvedValue(
          computerRow({ disposedAt: new Date(), disposalType: 'defect', disposalReason: 'x' }),
        ),
      update,
    });

    await service.restore(ana, 7);

    expect(update).toHaveBeenCalledWith(
      7,
      expect.objectContaining({ disposedAt: null, disposalType: null, disposalReason: null }),
    );
  });

  // triste
  it('refuses an unidentified request without writing', async () => {
    const update = vi.fn();
    const { service } = makeService({ update });

    await expect(service.restore(noRole, 7)).rejects.toThrow(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('ComputersService.alerts', () => {
  const alertRow = (id: number) => ({
    id,
    computerId: 7,
    metric: 'disk' as const,
    peakValue: 97,
    threshold: 90,
    status: 'active' as const,
    startedAt: new Date('2026-09-22T16:00:00.000Z'),
    recoveredAt: null,
    causeProcess: 'OneDrive.exe',
    createdAt: new Date('2026-09-22T16:00:00.000Z'),
  });

  // feliz
  /**
   * A PÁGINA vem do banco, e o TOTAL vem junto.
   *
   * Sem o total, a tela não sabe quantas páginas existem — e a lista voltaria a ser cortada
   * em silêncio, que é o que a trava do CONTRIBUTING §15 proíbe. Uma máquina que dá trabalho
   * acumula centenas de episódios.
   */
  it('answers one page of alerts with the total of the whole list', async () => {
    const listAlerts = vi.fn().mockResolvedValue([alertRow(1), alertRow(2)]);
    const { service } = makeService({
      findById: vi.fn().mockResolvedValue(computerRow()),
      listAlerts,
      countAlerts: vi.fn().mockResolvedValue(312),
    });

    const page = await service.alerts(ana, 7, { page: 3, pageSize: 25 });

    expect(page).toMatchObject({ total: 312, page: 3, pageSize: 25 });
    expect(page.items).toHaveLength(2);
    /* O recorte é do BANCO: o service não corta nada depois de receber. */
    expect(listAlerts).toHaveBeenCalledWith(7, { page: 3, pageSize: 25 });
  });

  // triste
  /* Máquina sem episódio nenhum: página vazia com total zero, e não um erro. */
  it('answers an empty page for a machine that never alerted', async () => {
    const { service } = makeService({
      findById: vi.fn().mockResolvedValue(computerRow()),
      listAlerts: vi.fn().mockResolvedValue([]),
      countAlerts: vi.fn().mockResolvedValue(0),
    });

    const page = await service.alerts(ana, 7, { page: 1, pageSize: 25 });

    expect(page).toEqual({ items: [], total: 0, page: 1, pageSize: 25 });
  });

  it('refuses an unidentified request without touching the database', async () => {
    const listAlerts = vi.fn();
    const { service } = makeService({ listAlerts, countAlerts: vi.fn() });

    await expect(service.alerts(noRole, 7, { page: 1, pageSize: 25 })).rejects.toThrow(
      ForbiddenException,
    );
    expect(listAlerts).not.toHaveBeenCalled();
  });

  /* Máquina que não existe: 404, e não uma lista vazia que parece "nunca deu problema". */
  it('says the machine does not exist instead of answering an empty list', async () => {
    const { service } = makeService({
      findById: vi.fn().mockResolvedValue(undefined),
      listAlerts: vi.fn(),
      countAlerts: vi.fn(),
    });

    await expect(service.alerts(ana, 999, { page: 1, pageSize: 25 })).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('ComputersService.ingest: the name of the machine', () => {
  function ingestWith(over: Partial<ComputersRepository> = {}) {
    const update = vi.fn().mockResolvedValue(computerRow());
    const { service } = makeService({
      update,
      findByName: vi.fn().mockResolvedValue(null),
      insertSample: vi.fn().mockResolvedValue(undefined),
      insertAlert: vi.fn().mockResolvedValue(computerRow()),
      updateAlert: vi.fn().mockResolvedValue(undefined),
      findActiveAlert: vi.fn().mockResolvedValue(null),
      ...over,
    });

    return { service, update };
  }

  // feliz
  it('keeps the new hostname when the same machine already owns it', async () => {
    const { service, update } = ingestWith({
      findByName: vi.fn().mockResolvedValue(computerRow({ name: 'RECEPCAO-RENOMEADA' })),
    });

    await service.ingest(computerRow(), snapshot({ hostname: 'RECEPCAO-RENOMEADA' }), '1.0.0');

    expect(update.mock.calls[0]?.[1].name).toBe('RECEPCAO-RENOMEADA');
  });

  // triste
  it('does not steal the hostname of another machine', async () => {
    const { service, update } = ingestWith({
      findByName: vi.fn().mockResolvedValue(computerRow({ id: 99, name: 'RECEPCAO-RENOMEADA' })),
    });

    await service.ingest(computerRow(), snapshot({ hostname: 'RECEPCAO-RENOMEADA' }), '1.0.0');

    expect(update.mock.calls[0]?.[1]).not.toHaveProperty('name');
  });

  it('opens an alert without a culprit when the agent sent no processes', async () => {
    const insertAlert = vi.fn().mockResolvedValue(computerRow());
    const { service } = ingestWith({ insertAlert });

    await service.ingest(computerRow(), { ...snapshot({ cpu: 99 }), processes: [] }, '1.0.0');

    expect(insertAlert.mock.calls[0]?.[0]).toMatchObject({ metric: 'cpu', causeProcess: null });
  });
});
