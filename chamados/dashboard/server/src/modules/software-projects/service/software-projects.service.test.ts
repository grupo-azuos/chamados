import { ForbiddenException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { softwareProjectListQuerySchema } from '@template/shared/schemas/software-project.schema';
import { describe, expect, it, vi } from 'vitest';

import { sql } from 'drizzle-orm';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type BoardDrillResolver } from '../../dashboard-boards/board-drill.token';
import { type SoftwareProjectDeliverableRow } from '../../../lib/db/schema/software-project-deliverables.schema';
import { type SoftwareProjectRow } from '../../../lib/db/schema/software-projects.schema';
import { type TicketAssigneesService } from '../../tickets/service/ticket-assignees.service';
import { type SoftwareGitRepository } from '../repository/software-git.repository';
import { type SoftwareProjectDeliverablesRepository } from '../repository/software-project-deliverables.repository';
import { type SoftwareProjectsRepository } from '../repository/software-projects.repository';
import { type SoftwareTimelineRepository } from '../repository/software-timeline.repository';
import { type FetchedPr, type GithubService } from './github.service';
import { coAuthorNames, SoftwareProjectsService } from './software-projects.service';
import { type GithubConnectionsRepository } from '../../github-integration/repository/github-connections.repository';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';

const admin: RequestUser = {
  id: '1',
  email: 'gestor@empresa.com.br',
  name: 'Gestor Sistema',
  role: 'admin',
  roles: { infra: 'user', sistema: 'admin', manutencao: 'user' },
};

const superAdmin: RequestUser = {
  id: '9',
  email: 'super@empresa.com.br',
  name: 'Super Admin',
  role: 'superadmin',
};

const user: RequestUser = {
  id: '2',
  email: 'dev@empresa.com.br',
  name: 'Dev User',
  role: 'user',
};

function projectRow(overrides: Partial<SoftwareProjectRow> = {}): SoftwareProjectRow {
  return {
    id: 1,
    name: 'Azuos Ticket',
    description: 'Sistema de chamados',
    repositoryUrl: 'vinicius-gpl/acerola-ticket',
    githubRepoOwner: 'vinicius-gpl',
    githubRepoName: 'azuos-ticket',
    responsibleId: null,
    responsibleName: null,
    targetDate: null,
    currentFocus: null,
    status: 'active',
    color: 'blue',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    createdBy: 'gestor@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archivedAt: null,
    archivedBy: null,
    ...overrides,
  };
}

function deliverableRow(
  overrides: Partial<SoftwareProjectDeliverableRow> = {},
): SoftwareProjectDeliverableRow {
  return {
    id: 10,
    projectId: 1,
    title: 'Entrega inicial',
    description: 'Detalhes da entrega',
    status: 'in_progress',
    dueDate: '2026-12-12',
    ownerId: 'u-ana',
    ownerName: 'Ana Exemplo',
    position: 0,
    createdAt: new Date('2026-12-01T00:00:00.000Z'),
    createdBy: 'gestor@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
    archivedAt: null,
    archivedBy: null,
    ...overrides,
  };
}

function makeService(
  repoOverrides: Partial<SoftwareProjectsRepository> = {},
  timelineOverrides: Partial<SoftwareTimelineRepository> = {},
  githubOverrides: Partial<GithubService> = {},
  drills?: BoardDrillResolver,
  deliverableOverrides: Partial<SoftwareProjectDeliverablesRepository> = {},
  gitOverrides: Partial<SoftwareGitRepository> = {},
  directoryOverrides?: Partial<UserDirectoryProvider>,
) {
  const repository = {
    listStatusNames: vi.fn().mockResolvedValue(['active', 'maintenance', 'deprecated']),
    insertStatus: vi.fn().mockResolvedValue(undefined),
    list: vi.fn().mockResolvedValue({ rows: [projectRow()], total: 1 }),
    findById: vi.fn().mockResolvedValue(projectRow()),
    insert: vi.fn().mockResolvedValue(projectRow()),
    update: vi.fn().mockResolvedValue(projectRow()),
    setArchived: vi.fn().mockResolvedValue(undefined),
    countOpenTicketsByProject: vi.fn().mockResolvedValue({ 1: 3 }),
    countPullRequestsByProject: vi.fn().mockResolvedValue({ 1: 5 }),
    mapFacts: vi.fn().mockResolvedValue({
      projects: [projectRow()],
      events: [],
      tickets: [],
      tasks: [],
      schedule: [],
    }),
    ...repoOverrides,
  } as unknown as SoftwareProjectsRepository;

  const timelineRepository = {
    upsertMany: vi.fn().mockResolvedValue(0),
    ...timelineOverrides,
  } as unknown as SoftwareTimelineRepository;

  const githubService = {
    fetchPullRequests: vi.fn().mockResolvedValue([]),
    fetchIssues: vi.fn().mockResolvedValue([]),
    fetchLocalMerges: vi.fn().mockResolvedValue([]),
    createIssue: vi.fn().mockResolvedValue(null),
    syncTicketToIssueInBackground: vi.fn(),
    ...githubOverrides,
  } as unknown as GithubService;

  /* Quem atende Sistema: só a Ana. O nome sai daqui, nunca do corpo. */
  const assignees = {
    resolve: vi.fn(async (_area: string, id: string) =>
      id === 'u-ana' ? { id: 'u-ana', name: 'Ana Lima' } : null,
    ),
  } as unknown as TicketAssigneesService;

  /* Quem pede o sync tem o GitHub vinculado — a regra para disparar. */
  const connections = {
    find: vi.fn().mockResolvedValue({ userId: 'linked', login: 'octocat' }),
    listLogins: vi.fn().mockResolvedValue([]),
  } as unknown as GithubConnectionsRepository;

  const directory = directoryOverrides
    ? ({
        listUsers: vi.fn().mockResolvedValue([]),
        getUserById: vi.fn().mockResolvedValue(null),
        ...directoryOverrides,
      } as unknown as UserDirectoryProvider)
    : undefined;

  const git = {
    graphOf: vi.fn(),
    upsertCommits: vi.fn(),
    syncBranches: vi.fn(),
    syncTags: vi.fn(),
    ...gitOverrides,
  } as unknown as SoftwareGitRepository;

  const deliverables = {
    listByProject: vi.fn().mockResolvedValue([deliverableRow()]),
    listForMap: vi.fn().mockResolvedValue([deliverableRow()]),
    searchActive: vi.fn().mockResolvedValue({
      items: [
        {
          id: 10,
          projectId: 1,
          projectName: 'Azuos Ticket',
          title: 'Entrega inicial',
          status: 'in_progress',
          dueDate: '2026-12-12',
        },
      ],
      hasMore: false,
    }),
    findById: vi.fn().mockResolvedValue(deliverableRow()),
    nextPosition: vi.fn().mockResolvedValue(1),
    insert: vi.fn().mockResolvedValue(deliverableRow()),
    update: vi.fn().mockResolvedValue(deliverableRow({ status: 'done' })),
    setArchived: vi.fn().mockResolvedValue(undefined),
    ...deliverableOverrides,
  } as unknown as SoftwareProjectDeliverablesRepository;

  return {
    service: new SoftwareProjectsService(
      repository,
      timelineRepository,
      githubService,
      assignees,
      connections,
      directory,
      drills,
      git,
      deliverables,
    ),
    repository,
    timelineRepository,
    githubService,
    assignees,
    git,
    deliverables,
  };
}

describe('SoftwareProjectsService', () => {
  // feliz
  it('registers a custom status with the author and reuses names without case differences', async () => {
    const listStatusNames = vi.fn().mockResolvedValueOnce(['active']).mockResolvedValueOnce(['active', 'Em homologação']);
    const { service, repository } = makeService({ listStatusNames });
    expect(await service.registerStatus(admin, '  Em   homologação  ')).toEqual({ value: 'Em homologação', label: 'Em homologação' });
    expect(repository.insertStatus).toHaveBeenCalledWith('Em homologação', admin.email);
    listStatusNames.mockResolvedValue(['Em homologação']);
    expect(await service.registerStatus(admin, 'em homologação')).toEqual({ value: 'Em homologação', label: 'Em homologação' });
    expect(repository.insertStatus).toHaveBeenCalledOnce();
  });

  // triste
  it('refuses status creation before writing when the person cannot edit systems', async () => {
    const { service, repository } = makeService();
    await expect(service.registerStatus({ ...admin, roles: { sistema: 'user' }, role: 'user' }, 'Em teste')).rejects.toThrow();
    expect(repository.insertStatus).not.toHaveBeenCalled();
    expect(repository.listStatusNames).not.toHaveBeenCalled();
  });

  // feliz
  it('keeps labels of existing systems without offering any built-in catalog', async () => {
    const { service, repository } = makeService({ listStatusNames: vi.fn().mockResolvedValue(['active']) });
    expect(await service.statusOptions(admin)).toEqual([{ value: 'active', label: 'Ativo' }]);
    expect(await service.registerStatus(admin, 'ATIVO')).toEqual({ value: 'active', label: 'Ativo' });
    expect(repository.insertStatus).not.toHaveBeenCalled();
  });
  it('rejects internal managers before writing a project even with an external admin role', async () => {
    const { service, repository } = makeService();
    const manager: RequestUser = {
      ...admin,
      roles: { infra: 'admin', sistema: 'manager', manutencao: 'admin' },
    };
    await expect(service.update(manager, 1, { name: 'Forbidden' })).rejects.toThrow(
      'Somente administradores',
    );
    expect(repository.update).not.toHaveBeenCalled();
  });
  describe('list', () => {
    it('returns projects mapped with counts of open tickets and PRs', async () => {
      const { service } = makeService();

      const result = await service.list(user, { page: 1, pageSize: 10, archived: 'hide' });

      expect(result.total).toBe(1);
      expect(result.items[0]).toMatchObject({
        id: 1,
        name: 'Azuos Ticket',
        openTicketsCount: 3,
        pullRequestsCount: 5,
      });
    });

    // feliz
    it('narrows the systems to the board block that was clicked', async () => {
      const cut = sql`true`;
      const drillCondition = vi.fn().mockResolvedValue(cut);
      const { service, repository } = makeService({}, {}, {}, { drillCondition });
      const drill = softwareProjectListQuerySchema.shape.drill.parse(
        JSON.stringify({
          source: 'softwareProjects',
          groupBy: 'status',
          filterId: null,
          key: 'active',
        }),
      );

      await service.list(user, { page: 1, pageSize: 10, archived: 'hide', drill });

      expect(drillCondition).toHaveBeenCalledWith(
        user,
        expect.objectContaining({ key: 'active' }),
        ['softwareProjects'],
      );
      expect(repository.list).toHaveBeenCalledWith(expect.anything(), cut);
    });

    // triste
    it('lists without a cut when no block was clicked', async () => {
      const drillCondition = vi.fn();
      const { service, repository } = makeService({}, {}, {}, { drillCondition });

      await service.list(user, { page: 1, pageSize: 10, archived: 'hide' });

      expect(drillCondition).not.toHaveBeenCalled();
      expect(repository.list).toHaveBeenCalledWith(expect.anything(), undefined);
    });
  });

  describe('findById', () => {
    it('returns project with metrics when found', async () => {
      const { service } = makeService();

      const project = await service.findById(user, 1);

      expect(project.id).toBe(1);
      expect(project.openTicketsCount).toBe(3);
      expect(project.pullRequestsCount).toBe(5);
    });

    it('throws NotFoundException when project does not exist', async () => {
      const { service } = makeService({ findById: vi.fn().mockResolvedValue(null) });

      await expect(service.findById(user, 99)).rejects.toThrow(NotFoundException);
    });
  });

  describe('create', () => {
    it('inserts and returns new project', async () => {
      const { service, repository } = makeService();

      const project = await service.create(admin, {
        name: 'Novo Sistema',
        repositoryUrl: 'owner/repo',
        status: 'active',
        color: 'green',
      });

      expect(repository.insert).toHaveBeenCalled();
      expect(project.id).toBe(1);
    });

    // feliz
    it('syncs pull requests and issues right after the project is created', async () => {
      const issue = {
        externalId: '#7',
        title: 'Corrige login',
        url: 'https://github.com/owner/repo/issues/7',
        author: 'ana',
        authorName: 'Ana Lima',
        status: 'closed' as const,
        eventDate: new Date('2026-10-10T12:00:00Z'),
      };
      const { service, timelineRepository, githubService } = makeService(
        {},
        {},
        { fetchIssues: vi.fn().mockResolvedValue([issue]) },
      );

      await service.create(admin, {
        name: 'Novo Sistema',
        repositoryUrl: 'owner/repo',
        status: 'active',
        color: 'green',
      });

      await vi.waitFor(() => expect(timelineRepository.upsertMany).toHaveBeenCalledTimes(3));
      expect(githubService.fetchIssues).toHaveBeenCalledWith(
        'vinicius-gpl',
        'acerola-ticket',
        admin.id,
        undefined,
      );
      expect(timelineRepository.upsertMany).toHaveBeenNthCalledWith(2, [
        expect.objectContaining({
          projectId: 1,
          type: 'issue',
          externalId: '#7',
          status: 'closed',
        }),
      ]);
    });

    // triste
    it('still creates the project when the initial GitHub sync fails', async () => {
      const { service, timelineRepository } = makeService(
        {},
        {},
        { fetchPullRequests: vi.fn().mockRejectedValue(new Error('GitHub fora do ar')) },
      );

      const project = await service.create(admin, {
        name: 'Novo Sistema',
        repositoryUrl: 'owner/repo',
        status: 'active',
        color: 'green',
      });

      expect(project.id).toBe(1);
      expect(timelineRepository.upsertMany).not.toHaveBeenCalled();
    });
  });

  describe('syncAllGithub', () => {
    // feliz
    it('syncs every project and tells which ones failed', async () => {
      const { service, githubService } = makeService(
        {
          listAll: vi.fn().mockResolvedValue([
            projectRow({ id: 1, name: 'Chamados', githubRepoOwner: 'org', githubRepoName: 'ok' }),
            projectRow({
              id: 2,
              name: 'Paralegal',
              githubRepoOwner: 'org',
              githubRepoName: 'fora',
            }),
          ]),
        },
        {},
        {
          fetchPullRequests: vi.fn(async (_owner: string, repo: string) => {
            if (repo === 'fora') throw new Error('sem acesso');
            return [];
          }),
        },
      );

      const started = await service.syncAllGithub(superAdmin);
      expect(started).toMatchObject({ isRunning: true, result: null });

      await vi.waitFor(() => expect(service.syncAllGithubStatus(superAdmin).isRunning).toBe(false));
      const { result, error } = service.syncAllGithubStatus(superAdmin);
      expect(error).toBeNull();
      expect(result?.projects).toBe(1);
      expect(result?.failed).toEqual(['Paralegal']);
      expect(result?.message).toContain('Não foi possível sincronizar: Paralegal');
      expect(githubService.fetchIssues).toHaveBeenCalledWith('org', 'ok', superAdmin.id, undefined);
    });

    // feliz
    /* A rodada leva minutos: o segundo clique só acompanha a que já está andando. */
    it('does not open a second run while one is going', async () => {
      let release!: (rows: SoftwareProjectRow[]) => void;
      const listAll = vi.fn(() => new Promise<SoftwareProjectRow[]>((resolve) => (release = resolve)));
      const { service } = makeService({ listAll });

      await service.syncAllGithub(superAdmin);
      const again = await service.syncAllGithub(superAdmin);

      expect(again.isRunning).toBe(true);
      await vi.waitFor(() => expect(listAll).toHaveBeenCalledTimes(1));
      release([]);
      await vi.waitFor(() => expect(service.syncAllGithubStatus(superAdmin).isRunning).toBe(false));
      expect(service.syncAllGithubStatus(superAdmin).result?.projects).toBe(0);
    });

    // triste
    it('keeps the error of a run that failed as a whole', async () => {
      const { service } = makeService({
        listAll: vi.fn().mockRejectedValue(new Error('banco fora')),
      });

      await service.syncAllGithub(superAdmin);

      await vi.waitFor(() => expect(service.syncAllGithubStatus(superAdmin).isRunning).toBe(false));
      expect(service.syncAllGithubStatus(superAdmin)).toMatchObject({
        result: null,
        error: 'Não foi possível sincronizar com o GitHub. Tente novamente.',
      });
    });

    // feliz
    /* Quem só consulta Sistema, com o GitHub vinculado, também dispara o sync. */
    it('lets anyone of the module with a linked GitHub account sync everything', async () => {
      const { service, repository } = makeService({ listAll: vi.fn().mockResolvedValue([]) });

      await service.syncAllGithub({ ...admin, role: 'user' });

      await vi.waitFor(() => expect(repository.listAll).toHaveBeenCalled());
    });

    // triste
    it('refuses anyone without a linked GitHub account, even a super administrator', async () => {
      const repository = {
        listAll: vi.fn().mockResolvedValue([]),
      } as unknown as SoftwareProjectsRepository;
      const connections = {
        find: vi.fn().mockResolvedValue(null),
      } as unknown as GithubConnectionsRepository;
      const service = new SoftwareProjectsService(
        repository,
        {} as SoftwareTimelineRepository,
        {} as GithubService,
        undefined,
        connections,
      );

      await expect(service.syncAllGithub(superAdmin)).rejects.toThrow(
        'Vincule sua conta do GitHub',
      );
      await expect(service.syncGithubPrs(superAdmin, 1)).rejects.toThrow(
        'Vincule sua conta do GitHub',
      );
      expect(repository.listAll).not.toHaveBeenCalled();
    });
  });

  describe('author names', () => {
    function withDirectory(listUsers: () => Promise<unknown>) {
      const repository = {
        findById: vi
          .fn()
          .mockResolvedValue(projectRow({ githubRepoOwner: 'org', githubRepoName: 'repo' })),
        countOpenTicketsByProject: vi.fn().mockResolvedValue({}),
        countPullRequestsByProject: vi.fn().mockResolvedValue({}),
      } as unknown as SoftwareProjectsRepository;
      const timelineRepository = {
        upsertMany: vi.fn().mockResolvedValue(0),
      } as unknown as SoftwareTimelineRepository;
      const githubService = {
        fetchPullRequests: vi.fn().mockResolvedValue([
          {
            externalId: '#1',
            title: 'PR',
            url: 'u',
            author: 'Vinicius-GPL',
            authorName: 'vinicius-gpl',
            status: 'merged',
            eventDate: new Date(),
          },
          {
            externalId: '#2',
            title: 'PR',
            url: 'u',
            author: 'externa',
            authorName: 'Pessoa de Fora',
            status: 'open',
            eventDate: new Date(),
          },
        ]),
        fetchIssues: vi.fn().mockResolvedValue([]),
        fetchLocalMerges: vi.fn().mockResolvedValue([]),
      } as unknown as GithubService;
      const connections = {
        find: vi.fn().mockResolvedValue({ userId: 'u-vini', login: 'vinicius-gpl' }),
        listLogins: vi.fn().mockResolvedValue([{ userId: 'u-vini', login: 'vinicius-gpl' }]),
      } as unknown as GithubConnectionsRepository;
      const directory = { listUsers: vi.fn(listUsers) } as unknown as UserDirectoryProvider;
      const service = new SoftwareProjectsService(
        repository,
        timelineRepository,
        githubService,
        undefined,
        connections,
        directory,
      );
      return { service, timelineRepository };
    }

    // feliz
    /* Quem vinculou o GitHub aparece com o nome do admin-console — o mesmo do resto do sistema. */
    it('shows linked people by their admin-console name, and others by their GitHub name', async () => {
      const { service, timelineRepository } = withDirectory(async () => [
        { id: 'u-vini', name: 'Vinicius Gabriel', email: 'v@empresa.com.br' },
      ]);

      await service.syncGithubPrs(admin, 1);

      const rows = vi.mocked(timelineRepository.upsertMany).mock.calls[0]?.[0] ?? [];
      expect(rows.map((row) => row.authorName)).toEqual(['Vinicius Gabriel', 'Pessoa de Fora']);
    });

    // triste
    it('keeps the GitHub names when the admin-console is down, without failing the sync', async () => {
      const { service, timelineRepository } = withDirectory(async () => {
        throw new Error('admin-console fora do ar');
      });

      const result = await service.syncGithubPrs(admin, 1);

      expect(result.synced).toBe(2);
      const rows = vi.mocked(timelineRepository.upsertMany).mock.calls[0]?.[0] ?? [];
      expect(rows.map((row) => row.authorName)).toEqual(['vinicius-gpl', 'Pessoa de Fora']);
    });
  });

  describe('syncAllGithubSince', () => {
    // feliz
    it('asks GitHub only for what changed since the given date, as the system', async () => {
      const since = new Date('2026-10-16T03:00:00Z');
      const { service, githubService } = makeService({
        listAll: vi
          .fn()
          .mockResolvedValue([projectRow({ githubRepoOwner: 'org', githubRepoName: 'repo' })]),
      });

      await service.syncAllGithubSince(since);

      expect(githubService.fetchPullRequests).toHaveBeenCalledWith('org', 'repo', undefined, since);
      expect(githubService.fetchIssues).toHaveBeenCalledWith('org', 'repo', undefined, since);
    });

    // triste
    it('skips projects whose repository address cannot be read', async () => {
      const { service, githubService } = makeService({
        listAll: vi
          .fn()
          .mockResolvedValue([
            projectRow({ githubRepoOwner: null, githubRepoName: null, repositoryUrl: 'sem-repo' }),
          ]),
      });

      const result = await service.syncAllGithubSince(new Date());

      expect(result.projects).toBe(0);
      expect(githubService.fetchPullRequests).not.toHaveBeenCalled();
    });
  });

  describe('update', () => {
    it('updates existing project and returns updated version', async () => {
      const { service, repository } = makeService();

      const updated = await service.update(admin, 1, {
        name: 'Nome Atualizado',
      });

      expect(repository.update).toHaveBeenCalled();
      expect(updated.id).toBe(1);
    });
  });

  describe('responsible', () => {
    // feliz
    /* O NOME vem do cadastro de quem atende Sistema: só o id é aceito de fora. */
    it('stamps the name of the responsible from who attends Sistema', async () => {
      const { service, repository } = makeService();

      await service.create(admin, {
        name: 'Novo Sistema',
        repositoryUrl: 'owner/repo',
        status: 'active',
        color: 'green',
        responsibleId: 'u-ana',
      });

      expect(vi.mocked(repository.insert).mock.calls[0]?.[0]).toMatchObject({
        responsibleId: 'u-ana',
        responsibleName: 'Ana Lima',
      });
    });

    it('takes the responsible off when the body says null, and keeps it when silent', async () => {
      const { service, repository, assignees } = makeService();

      await service.update(admin, 1, { responsibleId: null });
      await service.update(admin, 1, { name: 'Outro nome' });

      expect(vi.mocked(repository.update).mock.calls[0]?.[1]).toMatchObject({
        responsibleId: null,
        responsibleName: null,
      });
      expect(vi.mocked(repository.update).mock.calls[1]?.[1]).not.toHaveProperty('responsibleId');
      expect(assignees.resolve).not.toHaveBeenCalled();
    });

    // triste
    it('refuses a responsible who does not attend Sistema', async () => {
      const { service, repository } = makeService();

      await expect(service.update(admin, 1, { responsibleId: 'u-caio' })).rejects.toThrow(
        UnprocessableEntityException,
      );
      expect(repository.update).not.toHaveBeenCalled();
    });
  });

  describe('remove', () => {
    // feliz
    it('archives the project when caller has permission, stamping who did it', async () => {
      const { service, repository } = makeService();

      await service.remove(admin, 1);

      expect(repository.setArchived).toHaveBeenCalledWith(1, true, admin.id);
    });

    // triste
    it('refuses a plain user, without archiving', async () => {
      const { service, repository } = makeService();

      await expect(service.remove(user, 1)).rejects.toThrow();
      expect(repository.setArchived).not.toHaveBeenCalled();
    });
  });

  describe('restore', () => {
    // feliz
    it('brings the archived project back', async () => {
      const { service, repository } = makeService();

      const restored = await service.restore(admin, 1);

      expect(repository.setArchived).toHaveBeenCalledWith(1, false, null);
      expect(restored.archive).toBeNull();
    });

    // triste
    it('refuses a plain user, without restoring', async () => {
      const { service, repository } = makeService();

      await expect(service.restore(user, 1)).rejects.toThrow();
      expect(repository.setArchived).not.toHaveBeenCalled();
    });
  });

  describe('coAuthorNames', () => {
    const nameOf = (login: string, fallback: string) =>
      login === 'gui-siqueira659' ? 'Guilherme Siqueira' : fallback;

    // feliz
    it('names each co-author once, by the name the rest of the system knows', () => {
      expect(
        coAuthorNames(
          [
            { login: 'gui-siqueira659', name: 'gui-siqueira659' },
            { login: null, name: 'Guilherme Siqueira' },
            { login: null, name: 'Ana Lima' },
          ],
          'Vinícius Gabriel',
          nameOf,
        ),
      ).toEqual(['Guilherme Siqueira', 'Ana Lima']);
    });

    // triste
    it('leaves the main author out of their own co-authors', () => {
      expect(
        coAuthorNames([{ login: null, name: 'Vinicius Gabriel' }], 'Vinícius Gabriel', nameOf),
      ).toEqual([]);
    });
  });

  describe('syncGithubPrs', () => {
    it('fetches PRs and upserts into timeline repository', async () => {
      const { service, timelineRepository } = makeService(
        {},
        {},
        {
          fetchPullRequests: vi.fn().mockResolvedValue([
            {
              externalId: '#12',
              title: 'PR teste',
              url: 'https://github.com/pr/12',
              author: 'octocat',
              /* O nome que o GitHub dá: o serviço real sempre preenche (o login quando falta o
                 nome). Sem ele o PR falso não era um PR que o GitHub devolve. */
              authorName: 'The Octocat',
              coAuthors: [],
              status: 'merged',
              eventDate: new Date('2026-10-01T00:00:00.000Z'),
            } satisfies FetchedPr,
          ]),
        },
      );

      const result = await service.syncGithubPrs(admin, 1);

      expect(result.synced).toBe(1);
      /* Um lote para cada tipo de atividade — nunca uma gravação por item. */
      expect(timelineRepository.upsertMany).toHaveBeenCalledTimes(3);
      expect(vi.mocked(timelineRepository.upsertMany).mock.calls[0]?.[0]).toHaveLength(1);
    });
  });

  describe('map', () => {
    // feliz
    it('loads deliverables and skips heavy git commit history for fast map rendering', async () => {
      const { service, deliverables, git } = makeService();

      const result = await service.map(user, {});

      expect(deliverables.listForMap).toHaveBeenCalledWith([1], {
        from: undefined,
        to: undefined,
        personId: undefined,
        personLogin: null,
      });
      expect(git.graphOf).not.toHaveBeenCalled();
      expect(result.entries[0]?.deliverables).toHaveLength(1);
      expect(result.entries[0]?.commits).toEqual([]);
    });

    // triste
    it('throws NotFoundException on supportMap when the requested system does not exist', async () => {
      const { service } = makeService({
        mapFacts: vi.fn().mockResolvedValue({
          projects: [],
          events: [],
          tickets: [],
          tasks: [],
          schedule: [],
        }),
      });

      await expect(service.supportMap(999, {})).rejects.toThrow(NotFoundException);
    });
  });

  describe('deliverables', () => {
    // feliz
    it('lists, creates, updates and archives project deliverables with verified Sistema owners', async () => {
      const { service, deliverables } = makeService();

      const list = await service.listDeliverables(user, 1);
      expect(list).toHaveLength(1);

      const created = await service.createDeliverable(admin, 1, {
        title: 'Visão em Clusters',
        status: 'in_progress',
        dueDate: '2026-12-15',
        ownerId: 'u-ana',
      });
      expect(created.id).toBe(10);
      expect(deliverables.insert).toHaveBeenCalledWith(
        expect.objectContaining({
          projectId: 1,
          title: 'Visão em Clusters',
          ownerId: 'u-ana',
          ownerName: 'Ana Lima',
          position: 1,
        }),
      );

      const updated = await service.updateDeliverable(admin, 1, 10, { status: 'done' });
      expect(updated.status).toBe('done');

      await service.removeDeliverable(admin, 1, 10);
      expect(deliverables.setArchived).toHaveBeenCalledWith(10, true, admin.id);
    });

    // triste
    it('refuses plain users before writing or deleting any deliverable', async () => {
      const { service, deliverables } = makeService();

      await expect(
        service.createDeliverable(user, 1, { title: 'Bloqueada', status: 'planned' }),
      ).rejects.toThrow('Somente administradores');
      await expect(service.updateDeliverable(user, 1, 10, { status: 'done' })).rejects.toThrow(
        'Somente administradores',
      );
      await expect(service.removeDeliverable(user, 1, 10)).rejects.toThrow(
        'Somente administradores',
      );
      expect(deliverables.insert).not.toHaveBeenCalled();
      expect(deliverables.update).not.toHaveBeenCalled();
      expect(deliverables.setArchived).not.toHaveBeenCalled();
    });

    // triste
    it('rejects unknown deliverable owners and missing deliverables cleanly', async () => {
      const { service } = makeService(
        {},
        {},
        {},
        undefined,
        { findById: vi.fn().mockResolvedValue(null) },
        {},
        { getUserById: vi.fn().mockResolvedValue(null) },
      );

      await expect(
        service.createDeliverable(admin, 1, {
          title: 'Sem dono válido',
          status: 'planned',
          ownerId: 'u-inexistente',
        }),
      ).rejects.toThrow(UnprocessableEntityException);
      await expect(service.updateDeliverable(admin, 1, 999, { status: 'done' })).rejects.toThrow(
        NotFoundException,
      );
    });

    // feliz
    it('searches active deliverables across projects returning explicit truncation metadata', async () => {
      const searchActive = vi.fn().mockResolvedValue({
        items: [
          {
            id: 10,
            projectId: 1,
            projectName: 'Azuos Ticket',
            title: 'Painel de prazos',
            status: 'review',
            dueDate: '2026-12-12',
          },
        ],
        hasMore: true,
      });
      const { service } = makeService({}, {}, {}, undefined, { searchActive });

      const result = await service.searchDeliverables(user, { search: 'prazos', projectId: 1 });

      expect(searchActive).toHaveBeenCalledWith({ search: 'prazos', projectId: 1 });
      expect(result).toEqual({
        items: [expect.objectContaining({ id: 10, projectName: 'Azuos Ticket' })],
        hasMore: true,
      });
    });

    // triste
    it('refuses unauthorized roles before querying deliverable search options', async () => {
      const searchActive = vi.fn();
      const { service } = makeService({}, {}, {}, undefined, { searchActive });
      const unauthorized = { ...user, role: 'guest' as unknown as RequestUser['role'] };

      await expect(service.searchDeliverables(unauthorized, { search: 'x' })).rejects.toThrow(
        ForbiddenException,
      );
      expect(searchActive).not.toHaveBeenCalled();
    });
  });
});
