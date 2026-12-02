import { ForbiddenException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { type TraceabilityRepository } from '../repository/traceability.repository';
import { TraceabilityService } from './traceability.service';

const ADMIN = {
  id: 'u-admin',
  email: 'ti@empresa.com.br',
  name: 'TI',
  role: 'admin',
  roles: { infra: 'admin' },
} as unknown as RequestUser;

const OUTSIDER = {
  id: 'u-outsider',
  email: 'sem-infra@empresa.com.br',
  name: 'Sem Infra',
  role: 'user',
  roles: {},
} as unknown as RequestUser;

/* Bruna responde pelo PC, mas não usa o Chamados: só está no diretório inteiro do escritório. */
const BRUNA = {
  id: 'u-bruna',
  name: 'Bruna Duarte',
  email: 'bruna@empresa.com.br',
  image: null,
  role: null,
  banned: false,
  createdAt: null,
};

function setup(
  allUsers: unknown[],
  options: {
    accessUsers?: unknown[];
    counts?: Map<string, number>;
    listAllUsersError?: Error;
    computerIdsOfPerson?: number[];
    facts?: Record<string, unknown>;
  } = {},
) {
  const repository = {
    computerIdsOfPerson: vi.fn().mockResolvedValue(options.computerIdsOfPerson ?? [7]),
    computerIdsOfDepartment: vi.fn().mockResolvedValue([7]),
    computersByResponsible: vi.fn().mockResolvedValue(options.counts ?? new Map()),
    facts: vi.fn().mockResolvedValue(
      options.facts ?? {
        computers: [{ id: 7, label: 'wud90wer', sublabel: null, departmentId: null }],
        responsibles: [{ computerId: 7, personId: BRUNA.id, isCurrent: true }],
        tickets: [],
        parts: [],
        inventoryItems: [],
        disposals: [],
        tasks: [],
      },
    ),
  } as unknown as TraceabilityRepository;
  const directory = {
    listUsers: vi.fn().mockResolvedValue(options.accessUsers ?? []),
    listAllUsers: options.listAllUsersError
      ? vi.fn().mockRejectedValue(options.listAllUsersError)
      : vi.fn().mockResolvedValue(allUsers),
  } as unknown as UserDirectoryProvider;

  return { service: new TraceabilityService(repository, undefined, directory), repository };
}

describe('TraceabilityService.graph', () => {
  // feliz
  it('names the PC responsible from the whole office, even without access to Chamados', async () => {
    const { service } = setup([BRUNA]);
    const graph = await service.graph(ADMIN, { focus: 'person', id: BRUNA.id });

    expect(graph.nodes.find((node) => node.id === `person:${BRUNA.id}`)?.label).toBe(
      'Bruna Duarte',
    );
  });

  // feliz
  it('requests all tickets, stock, inventory and disposals for a person, even with zero machines', async () => {
    const { service, repository } = setup([BRUNA], {
      computerIdsOfPerson: [],
      facts: {
        computers: [],
        responsibles: [],
        tickets: [
          {
            id: 42,
            computerId: null,
            personId: BRUNA.id,
            relation: 'requester',
            protocol: 'CH-0042',
            title: 'Solicitação de mouse',
            isOpen: false,
          },
        ],
        parts: [
          { partId: 5, computerId: null, personId: BRUNA.id, name: 'Mouse USB', quantity: 1 },
        ],
        inventoryItems: [
          { id: 11, name: 'Cadeira', sublabel: 'PAT-11', personId: BRUNA.id },
        ],
        disposals: [
          {
            key: 'part:9',
            label: 'Mouse antigo',
            sublabel: 'Com defeito',
            computerId: null,
            personId: BRUNA.id,
          },
        ],
        tasks: [],
      },
    });

    const graph = await service.graph(ADMIN, { focus: 'person', id: BRUNA.id });

    expect(repository.facts).toHaveBeenCalledWith({
      computerIds: [],
      responsibles: { personId: BRUNA.id },
      tickets: 'all',
      withParts: true,
      withInventory: true,
      withDisposals: true,
      person: { id: BRUNA.id, name: 'Bruna Duarte' },
    });
    expect(graph.nodes.map((node) => node.kind).sort()).toEqual([
      'disposal',
      'inventory',
      'part',
      'person',
      'ticket',
    ]);
  });

  // triste
  it('says "Fora do diretório" only when the person is not in the office at all, and rejects invalid computer ids', async () => {
    const { service } = setup([]);
    const graph = await service.graph(ADMIN, { focus: 'person', id: 'u-ninguem-sabe' });

    expect(graph.nodes.find((node) => node.kind === 'person')?.label).toBe('Fora do diretório');
    await expect(service.graph(ADMIN, { focus: 'computer', id: 'abc' })).rejects.toThrow(
      NotFoundException,
    );
  });
});

describe('TraceabilityService.people', () => {
  // feliz
  it('lists all active admin-console users with PC responsibles first and merges access avatars', async () => {
    const carlos = {
      id: 'u-carlos',
      name: 'Carlos Silva',
      email: 'carlos@empresa.com.br',
      image: null,
      role: null,
      banned: false,
      createdAt: null,
    };
    const ana = {
      id: 'u-ana',
      name: 'Ana Paula',
      email: 'ana@empresa.com.br',
      image: null,
      role: null,
      banned: false,
      createdAt: null,
    };
    const banned = {
      id: 'u-banned',
      name: 'Ex Colaborador',
      email: 'ex@empresa.com.br',
      image: null,
      role: null,
      banned: true,
      createdAt: null,
    };
    const { service } = setup([carlos, ana, BRUNA, banned], {
      accessUsers: [{ ...BRUNA, image: 'https://cdn.example.com/bruna.png' }],
      counts: new Map([[carlos.id, 2]]),
    });

    const result = await service.people(ADMIN);

    expect(result).toEqual([
      { id: carlos.id, name: 'Carlos Silva', avatarUrl: null, computers: 2 },
      { id: ana.id, name: 'Ana Paula', avatarUrl: null, computers: 0 },
      {
        id: BRUNA.id,
        name: 'Bruna Duarte',
        avatarUrl: 'https://cdn.example.com/bruna.png',
        computers: 0,
      },
    ]);
  });

  // triste
  it('refuses users without infra access and surfaces directory failures instead of truncating', async () => {
    await expect(setup([BRUNA]).service.people(OUTSIDER)).rejects.toThrow(ForbiddenException);

    const { service: unavailable } = setup([], {
      listAllUsersError: new ServiceUnavailableException('Diretório fora do ar'),
    });
    await expect(unavailable.people(ADMIN)).rejects.toThrow(ServiceUnavailableException);
  });
});
