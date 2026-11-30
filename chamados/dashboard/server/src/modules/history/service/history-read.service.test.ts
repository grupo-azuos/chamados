import { ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { type HistoryRow } from '../../../lib/db/schema/history.schema';
import { kindPattern, type HistoryRepository } from '../repository/history.repository';
import { historyValueText, HistoryReadService, toHistoryEntry } from './history-read.service';

/** Ana é usuária da Infraestrutura e de mais nada. */
const ana: RequestUser = {
  id: 'u-ana',
  email: 'ana@empresa.com.br',
  name: 'Ana',
  role: 'user',
  roles: { infra: 'user' },
};

function row(overrides: Partial<HistoryRow> = {}): HistoryRow {
  return {
    id: 7,
    action: 'maintenances.update',
    actorId: 'u-caio',
    actorEmail: 'caio@empresa.com.br',
    targetType: 'maintenances',
    targetId: '12',
    targetLabel: null,
    ip: null,
    userAgent: null,
    changes: [{ field: 'performedByIds', from: null, to: ['u-caio', 'u-bia'] }],
    occurredAt: new Date('2026-11-20T13:00:00.000Z'),
    ...overrides,
  };
}

function serviceWith(rows: HistoryRow[], directory?: Partial<UserDirectoryProvider>) {
  const list = vi.fn().mockResolvedValue({ rows, total: rows.length });
  const service = new HistoryReadService(
    {
      list,
      computerNames: vi.fn().mockResolvedValue(new Map([[93, 'Computador da recepção']])),
    } as unknown as HistoryRepository,
    directory as UserDirectoryProvider | undefined,
  );

  return { service, list };
}

const QUERY = { module: 'infra' as const, page: 1, pageSize: 50 };

describe('HistoryReadService', () => {
  // triste
  it('keeps real configuration changes even when both summaries have the same size', async () => {
    const { service } = serviceWith([row({ changes: [
      { field: 'widgets', from: [{ kind: 'list' }], to: [{ kind: 'chart' }] },
      { field: 'layout', from: { x: 1 }, to: { x: 1 } },
    ] })]);
    const page = await service.list(ana, QUERY);
    expect(page.items[0]?.changes).toEqual([{ field: 'widgets', from: null, to: 'Detalhes atualizados' }]);
  });
  // feliz
  it('resolves the machine name, maintenance type, computer kind, omits no-op changes and formats service date', async () => {
    const { service } = serviceWith([
      row({
        changes: [
          { field: 'computerId', from: null, to: 93 },
          { field: 'otherMachine', from: null, to: null },
          { field: 'type', from: null, to: 'preventive' },
          { field: 'kind', from: null, to: 'desktop' },
          { field: 'performedAt', from: null, to: '2026-11-20T13:00:00.000Z' },
        ],
      }),
    ]);
    const page = await service.list(ana, QUERY);
    expect(page.items[0]?.changes).toEqual([
      { field: 'computerId', from: null, to: 'Computador da recepção' },
      { field: 'type', from: null, to: 'Preventiva' },
      { field: 'kind', from: null, to: 'Desktop' },
      { field: 'performedAt', from: null, to: '20/11/2026, 10:00:00' },
    ]);
  });

  // triste
  it('keeps missing references readable without exposing their ids', async () => {
    const { service } = serviceWith([
      row({ changes: [{ field: 'computerId', from: 404, to: null }] }),
    ]);
    const page = await service.list(ana, QUERY);
    expect(page.items[0]?.changes[0]?.from).toBe('Máquina indisponível');
  });

  // feliz
  it('lists the module history with the name of today of who did it and the values in text', async () => {
    const { service, list } = serviceWith([row()], {
      listUsers: vi
        .fn()
        .mockResolvedValue([{ id: 'u-caio', name: 'Caio Reis', email: 'caio@empresa.com.br' }]),
    });

    const page = await service.list(ana, QUERY);

    expect(list).toHaveBeenCalledWith(QUERY, null);
    expect(page.total).toBe(1);
    expect(page.items[0]).toMatchObject({
      id: '7',
      kind: 'updated',
      actor: { id: 'u-caio', name: 'Caio Reis' },
      changes: [
        {
          field: 'performedByIds',
          from: null,
          to: 'Caio Reis, Pessoa indisponível',
          fromPeople: [],
          toPeople: [
            { id: 'u-caio', name: 'Caio Reis' },
            { id: 'u-bia', name: 'Pessoa indisponível' },
          ],
        },
      ],
      occurredAt: '2026-11-20T13:00:00.000Z',
    });
  });

  // feliz
  it('narrows to what the person did when she asks for "mine"', async () => {
    const { service, list } = serviceWith([]);

    await service.list(ana, { ...QUERY, actor: 'me' });

    expect(list).toHaveBeenCalledWith({ ...QUERY, actor: 'me' }, 'u-ana');
  });

  // triste
  it('refuses the history of a module the person does not have', async () => {
    const { service, list } = serviceWith([]);

    await expect(service.list(ana, { ...QUERY, module: 'manutencao' })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(list).not.toHaveBeenCalled();
  });

  // triste
  it('keeps the e-mail when the directory is down, and calls the machine nobody', async () => {
    const { service } = serviceWith([row(), row({ id: 8, actorId: null, actorEmail: null })], {
      listUsers: vi.fn().mockRejectedValue(new Error('admin-console fora do ar')),
    });

    const page = await service.list(ana, QUERY);

    expect(page.items.map((item) => item.actor.name)).toEqual(['caio@empresa.com.br', null]);
  });
});

describe('historyValueText', () => {
  // feliz
  it('turns lists, numbers and objects into text', () => {
    expect(historyValueText(['a', 'b'])).toBe('a, b');
    expect(historyValueText(3)).toBe('3');
    expect(historyValueText({ id: 1 })).toBe('Detalhes atualizados');
    expect(historyValueText({ name: 'Painel da equipe', nested: { token: 'hidden' } })).toBe('Painel da equipe');
    expect(historyValueText('x'.repeat(5000))).toHaveLength(500);
  });

  // triste
  it('says blank for nothing, an empty text and an empty list', () => {
    expect(historyValueText(null)).toBeNull();
    expect(historyValueText('')).toBeNull();
    expect(historyValueText([])).toBeNull();
  });
});

describe('legacy GitHub history', () => {
  // triste
  it('summarizes already stored webhooks without rewriting or exposing their raw objects', () => {
    const legacy = row({
      action: 'github.receive', targetType: 'github',
      changes: [
        { field: 'action', from: null, to: 'synchronize' },
        { field: 'repository', from: null, to: { full_name: 'example/app', raw: 'hidden' } },
        { field: 'pull_request', from: null, to: { title: 'Corrige o cadastro', state: 'open', raw: 'hidden' } },
      ],
    });
    const entry = toHistoryEntry(legacy, new Map());
    expect(entry.changes).toContainEqual({ field: 'githubAction', from: null, to: 'Atualizou os commits' });
    expect(entry.changes).toContainEqual({ field: 'repositoryName', from: null, to: 'example/app' });
    expect(JSON.stringify(entry)).not.toContain('hidden');
    expect(legacy.changes[1]?.to).toHaveProperty('raw', 'hidden');
  });
});

describe('kindPattern', () => {
  // feliz
  it('matches the verbs of each kind at the start of the handler', () => {
    expect(new RegExp(kindPattern('created').pattern).test('createByRequester')).toBe(true);
    expect(kindPattern('created').isNegated).toBe(false);
  });

  // triste
  it('makes "updated" everything that is none of the other three', () => {
    const { pattern, isNegated } = kindPattern('updated');

    expect(isNegated).toBe(true);
    expect(new RegExp(pattern).test('restoreSchedule')).toBe(true);
    expect(new RegExp(pattern).test('update')).toBe(false);
  });
});
