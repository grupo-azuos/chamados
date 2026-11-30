import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { type DirectoryUser } from '@template/shared/schemas/user.schema';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { type NotificationRow } from '../../../lib/db/schema/notifications.schema';
import { type NotificationsRepository } from '../repository/notifications.repository';
import { NotificationsService } from './notifications.service';

/* Pessoas inventadas: a Ana e a Bia têm acesso ao sistema; o Caio foi bloqueado. */
const ANA = 'ana-id';
const BIA = 'bia-id';
const CAIO = 'caio-id';
const STRANGER = 'fora-id';
const user: RequestUser = { id: ANA, email: 'ana@exemplo.test', name: 'Ana', role: 'manager' };
const admin: RequestUser = { ...user, role: 'admin' };

const person = (id: string, banned = false): DirectoryUser => ({
  id,
  name: id,
  email: `${id}@exemplo.test`,
  banned,
});

const ROW: NotificationRow = {
  id: '0196f3e8-0000-7000-8000-00000000a001',
  recipientId: ANA,
  topic: 'ticket.opened',
  severity: 'important',
  title: 'Chamado CH-0042 aberto',
  body: 'Impressora da recepção.',
  actionLabel: 'Abrir o chamado',
  actionTo: '/infra/tickets/42',
  dedupeKey: 'ticket:42:opened',
  createdAt: new Date('2026-11-07T12:00:00.000Z'),
  readAt: null,
};

type Mock = ReturnType<typeof vi.fn>;
let repository: Record<string, Mock>;
let directory: { listUsers: Mock };

function makeService() {
  return new NotificationsService(
    repository as unknown as NotificationsRepository,
    directory as unknown as UserDirectoryProvider,
  );
}

beforeEach(() => {
  repository = {
    insertMany: vi.fn().mockImplementation(async (values: unknown[]) => values),
    inbox: vi.fn().mockResolvedValue({ rows: [ROW], unread: 3 }),
    page: vi.fn().mockResolvedValue({ rows: [ROW], total: 1 }),
    markRead: vi.fn().mockResolvedValue({ ...ROW, readAt: new Date() }),
    markAllRead: vi.fn().mockResolvedValue(2),
    markManyRead: vi.fn().mockResolvedValue(2),
    settings: vi.fn().mockResolvedValue([]),
    saveSettings: vi.fn().mockResolvedValue(undefined),
  };
  directory = {
    listUsers: vi.fn().mockResolvedValue([person(ANA), person(BIA), person(CAIO, true)]),
  };
});

const INPUT = {
  topic: 'ticket.opened' as const,
  title: 'Chamado CH-0042 aberto',
  body: 'Impressora da recepção.',
  action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
  dedupeKey: 'ticket:42:opened',
};

describe('NotificationsService.notify', () => {
  // feliz
  it('writes once for each person with access, except whoever caused the fact', async () => {
    const created = await makeService().notify({
      ...INPUT,
      recipients: [ANA, BIA, BIA, null, ''],
      exceptId: ANA,
    });

    expect(created).toBe(1);
    expect(repository.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({
        recipientId: BIA,
        severity: 'important',
        actionTo: '/infra/tickets/42',
        dedupeKey: 'ticket:42:opened',
      }),
    ]);
  });

  // feliz
  it('sends to everyone with access when asked, leaving the blocked person out', async () => {
    await makeService().notify({ ...INPUT, recipients: 'everyone' });

    expect(repository.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ recipientId: ANA }),
      expect.objectContaining({ recipientId: BIA }),
    ]);
  });

  // feliz
  it('respects the administrator: the chosen level applies and a disabled subject is silent', async () => {
    repository.settings!.mockResolvedValue([
      { topic: 'ticket.opened', isEnabled: true, severity: 'urgent' },
    ]);
    const service = makeService();

    await service.notify({ ...INPUT, recipients: [BIA] });
    expect(repository.insertMany).toHaveBeenCalledWith([
      expect.objectContaining({ severity: 'urgent' }),
    ]);

    repository.settings!.mockResolvedValue([
      { topic: 'ticket.opened', isEnabled: false, severity: 'urgent' },
    ]);
    await service.saveSettings(admin, {
      settings: [{ topic: 'ticket.opened', isEnabled: false, severity: 'urgent' }],
    });
    await expect(service.notify({ ...INPUT, recipients: [BIA] })).resolves.toBe(0);
  });

  // triste
  it('never notifies someone who is not, or is no longer, on the access list', async () => {
    await expect(makeService().notify({ ...INPUT, recipients: [STRANGER, CAIO] })).resolves.toBe(0);
    expect(repository.insertMany).toHaveBeenCalledWith([]);
  });

  // triste
  it('does not break whoever notifies: a refusing database or directory yields 0, not an error', async () => {
    repository.insertMany!.mockRejectedValue(new Error('disk full'));
    await expect(makeService().notify({ ...INPUT, recipients: [BIA] })).resolves.toBe(0);

    directory.listUsers.mockRejectedValue(new Error('admin-console down'));
    await expect(makeService().notify({ ...INPUT, recipients: [BIA] })).resolves.toBe(0);
  });
});

describe('NotificationsService — the person reads their own', () => {
  // feliz
  it('delivers the bell, the page and marks read, always for the logged-in person', async () => {
    const service = makeService();

    await expect(service.inbox(user)).resolves.toMatchObject({ unread: 3 });
    await expect(service.markRead(user, ROW.id)).resolves.toMatchObject({ id: ROW.id });
    expect(repository.markRead).toHaveBeenCalledWith(ANA, ROW.id);
    await expect(service.markManyRead(user, ['a', 'b'])).resolves.toBe(2);
    expect(repository.markManyRead).toHaveBeenCalledWith(ANA, ['a', 'b']);
    await expect(service.markAllRead(user)).resolves.toBe(2);
    await expect(
      service.page(user, { page: 1, pageSize: 20, status: 'all' }),
    ).resolves.toMatchObject({ total: 1, items: [{ id: ROW.id }] });
  });

  // triste
  it('answers another person notification as missing', async () => {
    repository.markRead!.mockResolvedValue(null);

    await expect(makeService().markRead(user, ROW.id)).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('NotificationsService — what the system notifies', () => {
  // feliz
  it('shows the administrator every subject of the catalog with its default, and saves', async () => {
    const service = makeService();

    const settings = await service.settings(admin);
    expect(settings[0]).toEqual({ topic: 'ticket.opened', isEnabled: true, severity: 'important' });
    expect(settings.map((item) => item.topic)).toContain('maintenance.scheduled');

    await service.saveSettings(admin, {
      settings: [{ topic: 'system.release', isEnabled: false, severity: 'info' }],
    });
    expect(repository.saveSettings).toHaveBeenCalledWith(
      [{ topic: 'system.release', isEnabled: false, severity: 'info' }],
      ANA,
    );
  });

  // triste
  it('neither shows nor saves for whoever is not an administrator', async () => {
    const service = makeService();

    await expect(service.settings(user)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.saveSettings(user, {
        settings: [{ topic: 'system.release', isEnabled: false, severity: 'info' }],
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(repository.saveSettings).not.toHaveBeenCalled();
  });
});
