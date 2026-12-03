import { ForbiddenException, UnprocessableEntityException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type Database } from '../../../lib/db/db.type';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type TaskWithRelations, type TasksRepository } from '../repository/tasks.repository';
import { type TaskStagesRepository } from '../repository/task-stages.repository';
import { TasksService, updateChangeOf } from './tasks.service';

const ADMIN_USER: RequestUser = {
  id: 'u-admin',
  email: 'admin@example.com',
  name: 'Admin Teste',
  role: 'admin',
  roles: { infra: 'admin', sistema: 'admin' },
};

const VIEWER_USER: RequestUser = {
  id: 'u-viewer',
  email: 'viewer@example.com',
  name: 'Leitor Teste',
  role: 'user',
  roles: { infra: 'user', sistema: 'user' },
};

function makeRow(overrides: Partial<TaskWithRelations> = {}): TaskWithRelations {
  const now = new Date('2026-12-02T12:00:00.000Z');

  return {
    id: 10,
    area: 'sistema',
    title: 'Ajustar relatório',
    description: null,
    status: 'open',
    stageId: null,
    stage: null,
    origin: 'manual',
    ticketId: null,
    computerId: null,
    ownerId: 'u-admin',
    startDate: '2026-12-02',
    dueDate: '2026-12-10',
    dueTime: '14:30:00',
    finishedAt: null,
    createdBy: 'u-admin',
    updatedBy: 'u-admin',
    createdAt: now,
    updatedAt: now,
    archivedAt: null,
    archivedBy: null,
    steps: [],
    links: [],
    people: [],
    ...overrides,
  };
}

function makeService(row: TaskWithRelations) {
  const update = vi.fn().mockResolvedValue(undefined);
  const addLinks = vi.fn().mockResolvedValue(undefined);
  const existingTargets = vi
    .fn()
    .mockImplementation((_kind: string, ids: readonly number[]) => Promise.resolve(new Set(ids)));
  const repository = {
    findById: vi.fn().mockResolvedValue(row),
    update,
    addLinks,
    existingTargets,
    replacePeople: vi.fn().mockResolvedValue(undefined),
  } as unknown as TasksRepository;
  const stages = {} as TaskStagesRepository;
  const db = {
    transaction: vi.fn((fn: (tx: unknown) => Promise<unknown>) => fn({})),
  } as unknown as Database;

  return { service: new TasksService(repository, stages, db), update, addLinks, existingTargets };
}

describe('updateChangeOf', () => {
  // feliz
  it('clears dueTime automatically when dueDate is cleared', () => {
    expect(updateChangeOf({ dueDate: null }, undefined, 'u-admin')).toEqual({
      updatedBy: 'u-admin',
      dueDate: null,
      dueTime: null,
    });
  });

  // feliz
  it('updates only dueDate when a new date is chosen without changing dueTime', () => {
    expect(updateChangeOf({ dueDate: '2026-12-15' }, undefined, 'u-admin')).toEqual({
      updatedBy: 'u-admin',
      dueDate: '2026-12-15',
    });
  });

  // feliz
  it('preserves explicit dueTime when provided alongside dueDate', () => {
    expect(updateChangeOf({ dueDate: '2026-12-15', dueTime: '09:00' }, undefined, 'u-admin')).toEqual(
      {
        updatedBy: 'u-admin',
        dueDate: '2026-12-15',
        dueTime: '09:00',
      },
    );
  });
});

describe('TasksService.update deadline rules', () => {
  // feliz
  it('updates dueDate and clears dueTime when removing the task deadline', async () => {
    const row = makeRow();
    const { service, update } = makeService(row);

    await service.update(ADMIN_USER, row.id, { dueDate: null });

    expect(update).toHaveBeenCalledWith(
      row.id,
      { updatedBy: 'u-admin', dueDate: null, dueTime: null },
      expect.anything(),
    );
  });

  // triste
  it('rejects a deadline earlier than the task startDate', async () => {
    const row = makeRow({ startDate: '2026-12-10', dueDate: null, dueTime: null });
    const { service, update } = makeService(row);

    await expect(
      service.update(ADMIN_USER, row.id, { dueDate: '2026-12-05' }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(update).not.toHaveBeenCalled();
  });

  // triste
  it('forbids a read-only viewer from changing a task deadline', async () => {
    const row = makeRow();
    const { service, update } = makeService(row);

    await expect(
      service.update(VIEWER_USER, row.id, { dueDate: '2026-12-15' }),
    ).rejects.toThrow(ForbiddenException);
    expect(update).not.toHaveBeenCalled();
  });
});

describe('TasksService.addLinks module link rules', () => {
  // feliz
  it('links schedule_event, project and project_deliverable to a system module task', async () => {
    const row = makeRow({ area: 'sistema' });
    const { service, addLinks, existingTargets } = makeService(row);

    await service.addLinks(ADMIN_USER, row.id, {
      links: [
        { kind: 'schedule_event', targetId: 12 },
        { kind: 'project', targetId: 3 },
        { kind: 'project_deliverable', targetId: 8 },
      ],
    });

    expect(existingTargets).toHaveBeenCalledWith('schedule_event', [12]);
    expect(existingTargets).toHaveBeenCalledWith('project', [3]);
    expect(existingTargets).toHaveBeenCalledWith('project_deliverable', [8]);
    expect(addLinks).toHaveBeenCalledWith(
      row.id,
      [
        { kind: 'schedule_event', targetId: 12 },
        { kind: 'project', targetId: 3 },
        { kind: 'project_deliverable', targetId: 8 },
      ],
      'u-admin',
    );
  });

  // triste
  it('rejects infra link kinds on a system task and system link kinds on an infra task', async () => {
    const sistemaRow = makeRow({ area: 'sistema' });
    const sistema = makeService(sistemaRow);

    await expect(
      sistema.service.addLinks(ADMIN_USER, sistemaRow.id, {
        links: [{ kind: 'computer', targetId: 1 }],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(sistema.addLinks).not.toHaveBeenCalled();

    const infraRow = makeRow({ area: 'infra' });
    const infra = makeService(infraRow);

    await expect(
      infra.service.addLinks(ADMIN_USER, infraRow.id, {
        links: [{ kind: 'schedule_event', targetId: 12 }],
      }),
    ).rejects.toThrow(UnprocessableEntityException);
    expect(infra.addLinks).not.toHaveBeenCalled();
  });

  // triste
  it('forbids read-only users from adding links to a system task', async () => {
    const row = makeRow({ area: 'sistema' });
    const { service, addLinks } = makeService(row);

    await expect(
      service.addLinks(VIEWER_USER, row.id, {
        links: [{ kind: 'schedule_event', targetId: 12 }],
      }),
    ).rejects.toThrow(ForbiddenException);
    expect(addLinks).not.toHaveBeenCalled();
  });
});
