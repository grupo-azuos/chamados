import {
  ForbiddenException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type ComputerRow } from '../../../lib/db/schema/computers.schema';
import { type ComputersService } from '../../computers/service/computers.service';
import { type ManualDisposalRow, type PartDisposalRow } from '../mapper/disposals.mapper';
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

const COMPUTER_ROW = {
  id: 5,
  name: 'FIN-D05',
  displayName: 'Computador 05',
  responsibleId: null,
  departmentId: null,
  notes: null,
  kind: 'desktop',
  tokenHash: 'hash',
  isArchived: false,
  isBlocked: false,
  disposedAt: new Date('2026-10-10T10:00:00.000Z'),
  disposalType: 'scrap',
  disposalReason: 'Placa-mãe queimada',
  disposalTicketId: 12,
  createdAt: new Date('2026-01-01T10:00:00.000Z'),
  createdBy: 'ti@empresa.com.br',
  updatedAt: new Date('2026-10-10T10:00:00.000Z'),
  updatedBy: 'ti@empresa.com.br',
} as unknown as ComputerRow;

const PART_ROW: PartDisposalRow = {
  movement: {
    id: 21,
    partId: 7,
    type: 'disposal',
    disposalType: 'defect',
    reason: 'broken',
    quantity: 2,
    balanceAfter: 8,
    computerId: 5,
    ticketId: 15,
    handledBy: null,
    note: 'Tela com linha vertical',
    createdAt: new Date('2026-10-12T10:00:00.000Z'),
    createdBy: 'ti@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archivedAt: null,
    archivedBy: null,
  },
  part: { id: 7, name: 'Monitor 24P 75hz', category: 'monitor' },
  computer: { id: 5, name: 'FIN-D05', displayName: 'Computador 05', departmentId: null },
};

const MANUAL_ROW: ManualDisposalRow = {
  item: {
    id: 31,
    name: 'Fonte ATX 500W',
    category: 'other',
    quantity: 1,
    type: 'scrap',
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
  part: { id: 7, name: 'Monitor 24P 75hz', category: 'monitor' },
};

function setup(overrides: Partial<Record<keyof DisposalsRepository, unknown>> = {}) {
  const repository = {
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
    findManualDisposalById: vi.fn().mockResolvedValue(MANUAL_ROW),
    insertManualDisposal: vi.fn().mockResolvedValue(MANUAL_ROW.item.id),
    archiveManualDisposal: vi.fn().mockResolvedValue(undefined),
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
  it('lists computers, deposit parts and manual items together sorted from newest to oldest', async () => {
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
    });
    expect(entries[1]).toMatchObject({
      origin: 'part',
      quantity: 2,
      type: 'defect',
      ticketProtocol: 'CH-0015',
      canRevert: false,
    });
    expect(entries[2]).toMatchObject({
      origin: 'computer',
      name: 'Computador 05',
      ticketProtocol: 'CH-0012',
      canRevert: true,
    });
  });

  // feliz
  it('creates disposals from inventory computer, deposit part or manual item with optional links', async () => {
    const { service, repository, computers } = setup();

    const createdPc = await service.create(ADMIN, {
      origin: 'computer',
      computerId: 5,
      type: 'scrap',
      reason: 'Placa-mãe queimada',
      ticketId: 12,
    });
    expect(computers.dispose).toHaveBeenCalledWith(ADMIN, 5, {
      type: 'scrap',
      reason: 'Placa-mãe queimada',
    });
    expect(repository.setComputerDisposalTicket).toHaveBeenCalledWith(5, 12);
    expect(createdPc.key).toBe('computer:5');

    const createdPart = await service.create(ADMIN, {
      origin: 'part',
      partId: 7,
      quantity: 2,
      type: 'defect',
      reason: 'Tela com linha vertical',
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
      type: 'scrap',
      reason: 'Curto após queda de energia',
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

    await expect(
      service.create(READER, {
        origin: 'manual',
        name: 'Teclado',
        category: 'keyboard',
        quantity: 1,
        type: 'scrap',
        reason: 'Teclas mortas',
      }),
    ).rejects.toThrow(ForbiddenException);

    await expect(
      service.create(ADMIN, {
        origin: 'manual',
        name: 'Teclado',
        category: 'keyboard',
        quantity: 1,
        type: 'scrap',
        reason: 'Teclas mortas',
        ticketId: 999,
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(service.revert(ADMIN, 'part', 21)).rejects.toThrow(UnprocessableEntityException);
  });
});
