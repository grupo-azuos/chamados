import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type ComputersService } from '../../computers/service/computers.service';
import {
  type DisposedComputerRow,
  type ManualDisposalRow,
  type PartDisposalRow,
  type TicketLinkRow,
} from '../mapper/disposals.mapper';
import { type DisposalsRepository } from '../repository/disposals.repository';
import { DisposalsService } from './disposals.service';

const ADMIN: RequestUser = {
  id: 'u-admin',
  email: 'ti@empresa.com.br',
  name: 'TI',
  role: 'admin',
  roles: { infra: 'admin' },
};

const READER: RequestUser = {
  id: 'u-reader',
  email: 'leitor@empresa.com.br',
  name: 'Leitor',
  role: 'user',
  roles: { infra: 'user' },
};

const TICKET_LINK: TicketLinkRow = {
  id: 12,
  status: 'resolved',
  priority: 'medium',
  problemType: 'hardware',
  requesterName: 'Ana Souza',
  assignee: 'Wellington Queiroz',
  department: 'Financeiro',
  description: 'Computador não liga após pico de energia',
  createdAt: new Date('2026-10-09T10:00:00.000Z'),
};

const COMPUTER_ROW: DisposedComputerRow = {
  computer: {
    id: 5,
    name: 'FIN-D05',
    displayName: 'Computador 05',
    responsibleId: null,
    departmentId: null,
    notes: 'Mesa 05',
    kind: 'desktop',
    os: 'Windows 11 Pro',
    platform: 'windows',
    cpuModel: 'Intel Core i5-10400',
    totalMemoryBytes: 16 * 1024 ** 3,
    totalDiskBytes: 512 * 1024 ** 3,
    localIp: '192.168.1.50',
    macAddress: 'AA:BB:CC:DD:EE:FF',
    agentVersion: '1.2.0',
    lastSeenAt: new Date('2026-10-09T18:00:00.000Z'),
    tokenHash: 'hash',
    isArchived: false,
    isBlocked: false,
    disposedAt: new Date('2026-10-10T10:00:00.000Z'),
    disposalType: 'Placa-mãe queimada',
    disposalReason: 'Sem conserto viável',
    disposalTicketId: 12,
    createdAt: new Date('2026-01-01T10:00:00.000Z'),
    createdBy: 'ti@empresa.com.br',
    updatedAt: new Date('2026-10-10T10:00:00.000Z'),
    updatedBy: 'ti@empresa.com.br',
  } as unknown as ComputerRow,
  ticket: TICKET_LINK,
};

const PART_ROW: PartDisposalRow = {
  movement: {
    id: 21,
    partId: 7,
    type: 'disposal',
    disposalType: 'Tela trincada',
    reason: 'broken',
    quantity: 2,
    balanceAfter: 8,
    computerId: 5,
    ticketId: 15,
    handledBy: 'Carlos',
    note: 'Tela com linha vertical',
    createdAt: new Date('2026-10-12T10:00:00.000Z'),
    createdBy: 'ti@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archivedAt: null,
    archivedBy: null,
  },
  part: { id: 7, name: 'Monitor 24P 75hz', category: 'monitor', condition: 'new', balance: 8 },
  computer: { id: 5, name: 'FIN-D05', displayName: 'Computador 05', departmentId: null },
  ticket: { ...TICKET_LINK, id: 15 },
};

const MANUAL_ROW: ManualDisposalRow = {
  item: {
    id: 31,
    name: 'Fonte ATX 500W',
    category: 'other',
    quantity: 1,
    type: 'Curto elétrico',
    reason: 'Curto após queda de energia',
    computerId: null,
    partId: 7,
    ticketId: 18,
    createdAt: new Date('2026-10-15T10:00:00.000Z'),
    createdBy: 'ti@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archivedAt: null,
    archivedBy: null,
  },
  computer: null,
  part: { id: 7, name: 'Monitor 24P 75hz', category: 'monitor', condition: 'new', balance: 8 },
  ticket: { ...TICKET_LINK, id: 18 },
};

function setup(overrides: Partial<Record<keyof DisposalsRepository, unknown>> = {}) {
  const repository = {
    listReasonNames: vi.fn().mockResolvedValue(['Placa-mãe queimada', 'Tela trincada']),
    insertReason: vi.fn().mockResolvedValue(undefined),
    listDisposedComputers: vi.fn().mockResolvedValue([COMPUTER_ROW]),
    listPartDisposals: vi.fn().mockResolvedValue([PART_ROW]),
    settledTicketPartKeys: vi.fn().mockResolvedValue(new Set<string>()),
    listManualDisposals: vi.fn().mockResolvedValue([MANUAL_ROW]),
    findDisposedComputerById: vi.fn().mockResolvedValue(COMPUTER_ROW),
    setComputerDisposalTicket: vi.fn().mockResolvedValue(undefined),
    findPartDisposalById: vi.fn().mockResolvedValue(PART_ROW),
    hasSettledTicketPart: vi.fn().mockResolvedValue(false),
    createPartDisposal: vi.fn().mockResolvedValue(PART_ROW.movement.id),
    revertPartDisposal: vi.fn().mockResolvedValue(undefined),
    unarchivePartDisposal: vi.fn().mockResolvedValue(undefined),
    findManualDisposalById: vi.fn().mockResolvedValue(MANUAL_ROW),
    insertManualDisposal: vi.fn().mockResolvedValue(MANUAL_ROW.item.id),
    updateManualDisposal: vi.fn().mockResolvedValue(undefined),
    archiveManualDisposal: vi.fn().mockResolvedValue(undefined),
    unarchiveManualDisposal: vi.fn().mockResolvedValue(undefined),
    existsComputer: vi.fn().mockResolvedValue(true),
    existsPart: vi.fn().mockResolvedValue(true),
    existsTicket: vi.fn().mockResolvedValue(true),
    ...overrides,
  } as unknown as DisposalsRepository;

  const computers = {
    dispose: vi.fn().mockResolvedValue({}),
    restore: vi.fn().mockResolvedValue({}),
  } as unknown as ComputersService;

  return { service: new DisposalsService(repository, computers), repository, computers };
}

describe('DisposalsService', () => {
  // feliz
  it('lists dynamic disposal reasons and registers new ones without duplicating', async () => {
    const { service, repository } = setup({
      listReasonNames: vi.fn().mockResolvedValue(['defect', 'Placa-mãe queimada', 'Com defeito']),
    });

    const reasons = await service.reasonOptions(ADMIN);
    expect(reasons).toEqual([
      { value: 'defect', label: 'Com defeito' },
      { value: 'Placa-mãe queimada', label: 'Placa-mãe queimada' },
    ]);

    const existing = await service.registerReason(ADMIN, 'com defeito');
    expect(existing).toEqual({ value: 'defect', label: 'Com defeito' });
    expect(repository.insertReason).not.toHaveBeenCalled();

    const created = await service.registerReason(ADMIN, '  Obsolescência  ');
    expect(created).toEqual({ value: 'Obsolescência', label: 'Obsolescência' });
    expect(repository.insertReason).toHaveBeenCalledWith('Obsolescência', ADMIN.email);
  });

  // feliz
  it('lists computers, stock parts and manual items with rich metadata sorted from newest to oldest', async () => {
    const { service } = setup({
      settledTicketPartKeys: vi.fn().mockResolvedValue(new Set(['15:7'])),
    });

    const entries = await service.list(ADMIN);

    expect(entries.map((entry) => entry.key)).toEqual(['manual:31', 'part:21', 'computer:5']);
    expect(entries[0]).toMatchObject({
      origin: 'manual',
      name: 'Fonte ATX 500W',
      partName: 'Monitor 24P 75hz',
      ticketProtocol: 'CH-0018',
      canRevert: true,
      partMeta: expect.objectContaining({ id: 7, condition: 'new', balance: 8 }),
      ticketMeta: expect.objectContaining({ protocol: 'CH-0018', requesterName: 'Ana Souza' }),
    });
    expect(entries[1]).toMatchObject({
      origin: 'part',
      quantity: 2,
      type: 'Tela trincada',
      ticketProtocol: 'CH-0015',
      canRevert: false,
      partMeta: expect.objectContaining({ balanceAfter: 8, handledBy: 'Carlos' }),
    });
    expect(entries[2]).toMatchObject({
      origin: 'computer',
      name: 'Computador 05',
      ticketProtocol: 'CH-0012',
      canRevert: true,
      computerMeta: expect.objectContaining({
        name: 'FIN-D05',
        os: 'Windows 11 Pro',
        cpuModel: 'Intel Core i5-10400',
        localIp: '192.168.1.50',
      }),
      ticketMeta: expect.objectContaining({ protocol: 'CH-0012', status: 'resolved' }),
    });
  });

  // feliz
  it('creates disposals with dynamic motivos and optional notes across all origins', async () => {
    const { service, repository, computers } = setup();

    const createdPc = await service.create(ADMIN, {
      origin: 'computer',
      computerId: 5,
      type: 'Obsolescência',
      reason: null,
      ticketId: 12,
    });
    expect(repository.insertReason).toHaveBeenCalledWith('Obsolescência', ADMIN.email);
    expect(computers.dispose).toHaveBeenCalledWith(ADMIN, 5, {
      type: 'Obsolescência',
      reason: null,
    });
    expect(repository.setComputerDisposalTicket).toHaveBeenCalledWith(5, 12);
    expect(createdPc.key).toBe('computer:5');

    const createdPart = await service.create(ADMIN, {
      origin: 'part',
      partId: 7,
      quantity: 2,
      type: 'Tela trincada',
      reason: 'Monitor com linha vertical',
      computerId: 5,
      ticketId: 15,
    });
    expect(repository.createPartDisposal).toHaveBeenCalledOnce();
    expect(createdPart.key).toBe('part:21');

    const createdManual = await service.create(ADMIN, {
      origin: 'manual',
      name: 'Fonte ATX 500W',
      category: 'other',
      quantity: 1,
      type: 'Curto elétrico',
      reason: null,
      partId: 7,
      ticketId: 18,
    });
    expect(repository.insertManualDisposal).toHaveBeenCalledOnce();
    expect(createdManual.key).toBe('manual:31');
  });

  // feliz
  it('reverts computer, direct part disposal and manual item', async () => {
    const { service, repository, computers } = setup();

    await service.revert(ADMIN, 'computer', 5);
    expect(computers.restore).toHaveBeenCalledWith(ADMIN, 5);

    await service.revert(ADMIN, 'part', 21);
    expect(repository.revertPartDisposal).toHaveBeenCalledWith(21, 7, ADMIN.id);

    await service.revert(ADMIN, 'manual', 31);
    expect(repository.archiveManualDisposal).toHaveBeenCalledWith(31, ADMIN.id);
  });

  // triste
  it('refuses write for read-only users, unknown linked tickets and ticket-settled part reverts', async () => {
    const { service } = setup({
      existsTicket: vi.fn().mockResolvedValue(false),
      hasSettledTicketPart: vi.fn().mockResolvedValue(true),
    });

    await expect(service.registerReason(READER, 'Queimado')).rejects.toThrow(ForbiddenException);

    await expect(
      service.create(READER, {
        origin: 'manual',
        name: 'Teclado',
        category: 'keyboard',
        quantity: 1,
        type: 'Sem conserto',
        reason: 'Teclas mortas',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.create(ADMIN, {
        origin: 'manual',
        name: 'Teclado',
        category: 'keyboard',
        quantity: 1,
        type: 'Sem conserto',
        reason: 'Teclas mortas',
        ticketId: 999,
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(service.revert(ADMIN, 'part', 21)).rejects.toThrow(UnprocessableEntityException);
  });

  // feliz
  it('filters entries by ticketId and lists archived part/manual disposals without computers', async () => {
    const archivedManual: ManualDisposalRow = {
      ...MANUAL_ROW,
      item: {
        ...MANUAL_ROW.item,
        archivedAt: new Date('2026-10-20T10:00:00.000Z'),
        archivedBy: ADMIN.id,
      },
    };
    const { service, repository } = setup({
      listManualDisposals: vi.fn().mockResolvedValue([archivedManual]),
      listPartDisposals: vi.fn().mockResolvedValue([]),
    });

    const byTicket = await service.list(ADMIN, { ticketId: 18 });
    expect(byTicket.map((entry) => entry.key)).toEqual(['manual:31']);

    const archivedOnly = await service.list(ADMIN, { archived: 'only' });
    expect(repository.listDisposedComputers).toHaveBeenCalledTimes(1);
    expect(repository.listPartDisposals).toHaveBeenLastCalledWith('only');
    expect(repository.listManualDisposals).toHaveBeenLastCalledWith('only');
    expect(archivedOnly).toHaveLength(1);
    expect(archivedOnly[0]?.archive?.archivedBy).toBe(ADMIN.id);
  });

  // feliz
  it('updates a manual disposal item and unarchives part or manual disposals', async () => {
    const { service, repository } = setup();

    const updated = await service.updateManual(ADMIN, 31, {
      name: 'Fonte ATX 600W',
      category: 'other',
      quantity: 2,
      type: 'defect',
      reason: 'Ventoinha travada',
      computerId: 5,
      partId: 7,
      ticketId: 18,
    });
    expect(repository.updateManualDisposal).toHaveBeenCalledWith(
      31,
      expect.objectContaining({
        name: 'Fonte ATX 600W',
        quantity: 2,
        type: 'defect',
        reason: 'Ventoinha travada',
        updatedBy: ADMIN.email,
      }),
    );
    expect(updated.key).toBe('manual:31');

    const restoredPart = await service.unarchive(ADMIN, 'part', 21);
    expect(repository.unarchivePartDisposal).toHaveBeenCalledWith(21, 7);
    expect(restoredPart.key).toBe('part:21');

    const restoredManual = await service.unarchive(ADMIN, 'manual', 31);
    expect(repository.unarchiveManualDisposal).toHaveBeenCalledWith(31);
    expect(restoredManual.key).toBe('manual:31');
  });

  // triste
  it('refuses manual edits for readers or missing items and blocks unarchiving computers', async () => {
    const { service: presentService } = setup();
    await expect(
      presentService.updateManual(READER, 31, {
        name: 'Fonte',
        category: 'other',
        quantity: 1,
        type: 'scrap',
        reason: 'Queimada',
      }),
    ).rejects.toThrow(ForbiddenException);

    const { service } = setup({
      findManualDisposalById: vi.fn().mockResolvedValue(null),
      findPartDisposalById: vi.fn().mockResolvedValue(null),
    });

    await expect(
      service.updateManual(ADMIN, 999, {
        name: 'Fonte',
        category: 'other',
        quantity: 1,
        type: 'scrap',
        reason: 'Queimada',
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(service.unarchive(ADMIN, 'computer', 5)).rejects.toThrow(BadRequestException);
    await expect(service.unarchive(ADMIN, 'part', 999)).rejects.toThrow(NotFoundException);
    await expect(service.unarchive(ADMIN, 'manual', 999)).rejects.toThrow(NotFoundException);
  });
});
