import {
  ForbiddenException,
  Inject,
  Logger,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { type DataSourceKey } from '@template/shared/schemas/dashboard-board.schema';
import { type SQL } from 'drizzle-orm';
import { parseGitHubRepo, softwareProjectStatusLabel } from '@template/shared/domain/software-project.util';
import {
  type CreateSoftwareProjectDeliverableInput,
  type CreateSoftwareProjectInput,
  type SoftwareDeliverableSearchQuery,
  type SoftwareProject,
  type SoftwareProjectDeliverable,
  type SoftwareProjectDeliverableOptionPage,
  type SoftwareProjectListQuery,
  type SoftwareProjectStatusOption,
  type UpdateSoftwareProjectDeliverableInput,
  type UpdateSoftwareProjectInput,
} from '@template/shared/schemas/software-project.schema';

import { BOARD_DRILL, type BoardDrillResolver } from '../../dashboard-boards/board-drill.token';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { GithubConnectionsRepository } from '../../github-integration/repository/github-connections.repository';
import { assertCanEditSystem, assertCanRead } from '../../../lib/policy/policy-assert.util';
import { TicketAssigneesService } from '../../tickets/service/ticket-assignees.service';
import {
  type ProjectResponsible,
  toSoftwareProject,
  toSoftwareProjectDeliverable,
  toSoftwareProjectDeliverableInsert,
  toSoftwareProjectDeliverableUpdate,
  toSoftwareProjectInsert,
  toSoftwareProjectUpdate,
} from '../mapper/software-projects.mapper';
import { SoftwareProjectDeliverablesRepository } from '../repository/software-project-deliverables.repository';
import {
  SoftwareProjectsRepository,
  type SoftwareProjectPage,
} from '../repository/software-projects.repository';
import { SoftwareGitRepository } from '../repository/software-git.repository';
import { SoftwareTimelineRepository } from '../repository/software-timeline.repository';
import { toProjectMap } from '../mapper/project-map.mapper';
import {
  type ProjectMap,
  type ProjectMapQuery,
  type SupportSystem,
} from '@template/shared/schemas/project-map.schema';
import { type FetchedCoAuthor, GithubService } from './github.service';

/** A fonte do painel que esta lista sabe recortar: a tabela dela, os sistemas. */
const PROJECT_DRILL_SOURCES: readonly DataSourceKey[] = ['softwareProjects'];

export const PROJECT_NOT_FOUND = 'Sistema não encontrado.';
export const DELIVERABLE_NOT_FOUND = 'Entrega não encontrada.';
export const DELIVERABLE_OWNER_NOT_FOUND =
  'O responsável escolhido não atende a área de Sistema. Escolha outro.';
/** Quem aparece como autor do que a rodada automática grava. */
export const SYSTEM_ACTOR = 'sistema@azuos.local';
export const GITHUB_SYNC_LINK_REQUIRED =
  'Vincule sua conta do GitHub (no seu perfil) para sincronizar com o GitHub.';

export type GithubSyncAllResult = {
  projects: number;
  prs: number;
  issues: number;
  merges: number;
  failed: string[];
  message: string;
};

/**
 * Onde está o "Sincronizar todos". A rodada leva minutos (todos os repositórios, histórico
 * inteiro) e a Cloudflare corta a requisição em 100 s: por isso o clique só dispara, e a tela
 * acompanha por aqui até `isRunning` voltar a falso.
 */
export type GithubSyncAllStatus = {
  isRunning: boolean;
  startedAt: string | null;
  finishedAt: string | null;
  result: GithubSyncAllResult | null;
  error: string | null;
};

const IDLE_SYNC_ALL: GithubSyncAllStatus = {
  isRunning: false,
  startedAt: null,
  finishedAt: null,
  result: null,
  error: null,
};
export const RESPONSIBLE_NOT_ATTENDANT =
  'O responsável escolhido não atende a área de Sistema. Escolha outro.';

const GRAPH_LOGGER = new Logger('SoftwareProjectsService');

@Injectable()
export class SoftwareProjectsService {
  private syncAll: GithubSyncAllStatus = IDLE_SYNC_ALL;

  constructor(
    private readonly repository: SoftwareProjectsRepository,
    private readonly timelineRepository: SoftwareTimelineRepository,
    private readonly githubService: GithubService,
    @Optional() private readonly assignees?: TicketAssigneesService,
    @Optional() private readonly connections?: GithubConnectionsRepository,
    @Optional()
    @Inject(USER_DIRECTORY_PROVIDER)
    private readonly directory?: UserDirectoryProvider,
    @Optional() @Inject(BOARD_DRILL) private readonly drills?: BoardDrillResolver,
    @Optional() private readonly git?: SoftwareGitRepository,
    @Optional() private readonly deliverables?: SoftwareProjectDeliverablesRepository,
  ) {}

  /**
   * Login do GitHub (minúsculo) → nome no admin-console, de quem vinculou a conta aqui. É o que
   * faz `vinicius-gpl` aparecer como a pessoa que o resto do sistema conhece.
   *
   * Admin-console fora do ar não derruba a sincronização: fica o nome que veio do GitHub.
   */
  private async linkedNames(): Promise<Map<string, string>> {
    if (!this.connections || !this.directory) return new Map();
    try {
      const [links, people] = await Promise.all([
        this.connections.listLogins(),
        this.directory.listUsers(),
      ]);
      const nameById = new Map(people.map((person) => [person.id, person.name]));
      return new Map(
        links.flatMap((link) => {
          const name = nameById.get(link.userId);
          return name ? [[link.login.toLowerCase(), name] as const] : [];
        }),
      );
    } catch {
      return new Map();
    }
  }

  /**
   * Quem responde pelo sistema, conferido: precisa atender a área de Sistema, e o nome vem do
   * cadastro dela — nunca do corpo. `undefined` (o corpo não falou) passa adiante sem consulta.
   */
  private async resolveResponsible(
    responsibleId: string | null | undefined,
  ): Promise<ProjectResponsible | null | undefined> {
    if (responsibleId === undefined || responsibleId === null) return responsibleId;

    const attendant = await this.assignees?.resolve('sistema', responsibleId);
    if (!attendant) throw new UnprocessableEntityException(RESPONSIBLE_NOT_ATTENDANT);

    return { id: attendant.id, name: attendant.name };
  }

  async listTicketOptions(): Promise<{ id: number; name: string }[]> {
    return this.repository.listTicketOptions();
  }

  async isTicketOption(id: number): Promise<boolean> {
    return this.repository.isTicketOption(id);
  }

  async list(
    user: RequestUser,
    query: SoftwareProjectListQuery,
  ): Promise<{ items: SoftwareProject[]; total: number; page: number; pageSize: number }> {
    assertCanRead(user.role, 'os sistemas');

    const page: SoftwareProjectPage = await this.repository.list(
      query,
      await this.drillOf(user, query),
    );
    const ids = page.rows.map((row) => row.id);

    const [openTicketsMap, prsMap] = await Promise.all([
      this.repository.countOpenTicketsByProject(ids),
      this.repository.countPullRequestsByProject(ids),
    ]);

    const items = page.rows.map((row) =>
      toSoftwareProject(row, openTicketsMap[row.id] ?? 0, prsMap[row.id] ?? 0),
    );

    return {
      items,
      total: page.total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** O recorte de um clique no painel em SQL — sem recorte (ou sem o painel), nada. */
  private async drillOf(
    user: RequestUser,
    query: Pick<SoftwareProjectListQuery, 'drill'>,
  ): Promise<SQL | undefined> {
    if (!query.drill || !this.drills) return undefined;

    return this.drills.drillCondition(user, query.drill, PROJECT_DRILL_SOURCES);
  }

  /** O mapa dos projetos: cada sistema com issues, PRs, merges, chamados e tarefas. */
  async map(user: RequestUser, query: ProjectMapQuery): Promise<ProjectMap> {
    assertCanRead(user.role, 'os sistemas');

    return this.mapOf(query);
  }

  /**
   * O MAPA DE UM SISTEMA NA CENTRAL — quem pede chamado vê o sistema inteiro (decisão de quem
   * administra: ver o que já está em andamento desencoraja o chamado repetido). Basta estar
   * identificado; o sistema arquivado (ou que não existe) é 404.
   */
  async supportMap(id: number, query: Omit<ProjectMapQuery, 'ids'>): Promise<ProjectMap> {
    const map = await this.mapOf({ ...query, ids: [id] });
    if (!map.entries.length) throw new NotFoundException('Sistema não encontrado.');

    return map;
  }

  /** O ANDAMENTO DE TODOS OS SISTEMAS na Central: basta estar identificado (como o mapa de um). */
  async supportList(): Promise<SupportSystem[]> {
    const { projects, activity } = await this.repository.supportList();
    const openTickets = await this.repository.countOpenTicketsByProject(
      projects.map((project) => project.id),
    );

    return projects.map((project) => {
      const facts = activity.find((row) => row.projectId === project.id);
      const lastAt = facts?.lastAt ? new Date(facts.lastAt) : null;

      return {
        id: project.id,
        name: project.name,
        description: project.description,
        status: project.status,
        openTickets: openTickets[project.id] ?? 0,
        openIssues: facts?.openIssues ?? 0,
        lastActivityAt: lastAt ? lastAt.toISOString() : null,
      };
    });
  }

  private async mapOf(query: ProjectMapQuery): Promise<ProjectMap> {
    const personLogin = query.personId
      ? ((await this.connections?.find(query.personId))?.login ?? null)
      : null;
    const filter = {
      from: query.from,
      to: query.to,
      personId: query.personId,
      personLogin,
    };
    const facts = await this.repository.mapFacts(query.ids ?? null, filter);
    const projectIds = facts.projects.map((project) => project.id);
    const [deliverables, ownerNames] = await Promise.all([
      this.deliverables ? this.deliverables.listForMap(projectIds, filter) : Promise.resolve([]),
      this.directoryNames(),
    ]);

    return {
      entries: toProjectMap({ ...facts, deliverables, ownerNames }),
      personLogin,
    };
  }

  private async directoryNames(): Promise<Map<string, string>> {
    if (!this.directory) return new Map();
    try {
      const users = this.directory.listAllUsers
        ? await this.directory.listAllUsers()
        : await this.directory.listUsers();

      return new Map(users.map((person) => [person.id, person.name]));
    } catch {
      return new Map();
    }
  }

  private async resolveDeliverableOwner(
    ownerId: string | null | undefined,
  ): Promise<ProjectResponsible | null | undefined> {
    if (ownerId === undefined || ownerId === null) return ownerId;

    const attendant = await this.assignees?.resolve('sistema', ownerId);
    if (!attendant) throw new UnprocessableEntityException(DELIVERABLE_OWNER_NOT_FOUND);

    return { id: attendant.id, name: attendant.name };
  }

  async searchDeliverables(
    user: RequestUser,
    query: SoftwareDeliverableSearchQuery,
  ): Promise<SoftwareProjectDeliverableOptionPage> {
    assertCanRead(user.role, 'as entregas dos sistemas');
    if (!this.deliverables) return { items: [], hasMore: false };

    return this.deliverables.searchActive(query);
  }

  async listDeliverables(
    user: RequestUser,
    projectId: number,
  ): Promise<SoftwareProjectDeliverable[]> {
    assertCanRead(user.role, 'as entregas dos sistemas');
    await this.findById(user, projectId);
    if (!this.deliverables) return [];

    return (await this.deliverables.listByProject(projectId)).map(toSoftwareProjectDeliverable);
  }

  async createDeliverable(
    user: RequestUser,
    projectId: number,
    input: CreateSoftwareProjectDeliverableInput,
  ): Promise<SoftwareProjectDeliverable> {
    assertCanEditSystem(user, 'cadastrar entrega do sistema');
    await this.findById(user, projectId);
    if (!this.deliverables) throw new NotFoundException(DELIVERABLE_NOT_FOUND);

    const [owner, position] = await Promise.all([
      this.resolveDeliverableOwner(input.ownerId),
      this.deliverables.nextPosition(projectId),
    ]);
    const row = await this.deliverables.insert(
      toSoftwareProjectDeliverableInsert(projectId, input, user.email, position, owner ?? null),
    );

    return toSoftwareProjectDeliverable(row);
  }

  async updateDeliverable(
    user: RequestUser,
    projectId: number,
    deliverableId: number,
    input: UpdateSoftwareProjectDeliverableInput,
  ): Promise<SoftwareProjectDeliverable> {
    assertCanEditSystem(user, 'alterar entrega do sistema');
    await this.findById(user, projectId);
    const current = await this.deliverables?.findById(projectId, deliverableId);
    if (!current || !this.deliverables) throw new NotFoundException(DELIVERABLE_NOT_FOUND);

    const owner = await this.resolveDeliverableOwner(input.ownerId);
    const row = await this.deliverables.update(
      deliverableId,
      toSoftwareProjectDeliverableUpdate(input, user.email, new Date(), owner),
    );

    return toSoftwareProjectDeliverable(row);
  }

  async removeDeliverable(
    user: RequestUser,
    projectId: number,
    deliverableId: number,
  ): Promise<void> {
    assertCanEditSystem(user, 'excluir entrega do sistema');
    await this.findById(user, projectId);
    const current = await this.deliverables?.findById(projectId, deliverableId);
    if (!current || !this.deliverables) throw new NotFoundException(DELIVERABLE_NOT_FOUND);

    await this.deliverables.setArchived(deliverableId, true, user.id);
  }

  async findById(user: RequestUser, id: number): Promise<SoftwareProject> {
    assertCanRead(user.role, 'os sistemas');

    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException(PROJECT_NOT_FOUND);

    const [openTicketsMap, prsMap] = await Promise.all([
      this.repository.countOpenTicketsByProject([id]),
      this.repository.countPullRequestsByProject([id]),
    ]);

    return toSoftwareProject(row, openTicketsMap[id] ?? 0, prsMap[id] ?? 0);
  }

  async create(user: RequestUser, input: CreateSoftwareProjectInput): Promise<SoftwareProject> {
    assertCanEditSystem(user, 'cadastrar sistema');

    const status = await this.registerStatus(user, input.status);
    const responsible = await this.resolveResponsible(input.responsibleId);
    const row = await this.repository.insert(
      toSoftwareProjectInsert({ ...input, status: status.value }, user.email, responsible ?? null),
    );

    // Se o repositório for válido, dispara a sincronização inicial de PRs e issues em background
    const repoInfo = parseGitHubRepo(row.repositoryUrl);
    if (repoInfo) {
      void this.syncGithubSilently(row.id, repoInfo.owner, repoInfo.repo, user.email, user.id);
    }

    return toSoftwareProject(row, 0, 0);
  }

  async update(
    user: RequestUser,
    id: number,
    input: UpdateSoftwareProjectInput,
  ): Promise<SoftwareProject> {
    assertCanEditSystem(user, 'alterar sistema');

    await this.findById(user, id);

    const status = input.status === undefined ? undefined : await this.registerStatus(user, input.status);
    const responsible = await this.resolveResponsible(input.responsibleId);
    const row = await this.repository.update(
      id,
      toSoftwareProjectUpdate({ ...input, ...(status ? { status: status.value } : {}) }, user.email, new Date(), responsible),
    );

    const [openTicketsMap, prsMap] = await Promise.all([
      this.repository.countOpenTicketsByProject([id]),
      this.repository.countPullRequestsByProject([id]),
    ]);

    return toSoftwareProject(row, openTicketsMap[id] ?? 0, prsMap[id] ?? 0);
  }

  async statusOptions(user: RequestUser): Promise<SoftwareProjectStatusOption[]> {
    assertCanRead(user.role, 'as situações dos sistemas');
    return (await this.repository.listStatusNames())
      .map((value) => ({ value, label: softwareProjectStatusLabel(value) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }

  async registerStatus(user: RequestUser, value: string): Promise<SoftwareProjectStatusOption> {
    assertCanEditSystem(user, 'cadastrar situação de sistema');
    const name = value.trim().replace(/\s+/g, ' ');
    const matches = (option: SoftwareProjectStatusOption) =>
      [option.value, option.label].some((text) => text.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'));
    const existing = (await this.statusOptions(user)).find(matches);
    if (existing) return existing;
    await this.repository.insertStatus(name, user.email);
    return (await this.statusOptions(user)).find(matches) ?? { value: name, label: name };
  }

  async remove(user: RequestUser, id: number): Promise<void> {
    assertCanEditSystem(user, 'excluir sistema');

    await this.findById(user, id);
    /* Excluir ARQUIVA: o sistema sai das listas, e a linha do tempo, a Agenda e os chamados
       ligados a ele ficam como estavam para o "Desfazer". */
    await this.repository.setArchived(id, true, user.id);
  }

  /** Desfaz a exclusão. Quem pode excluir é quem pode desfazer. */
  async restore(user: RequestUser, id: number): Promise<SoftwareProject> {
    assertCanEditSystem(user, 'excluir sistema');

    await this.findById(user, id);
    await this.repository.setArchived(id, false, null);

    return this.findById(user, id);
  }

  async syncGithubPrs(user: RequestUser, id: number): Promise<{ synced: number; message: string }> {
    await this.assertCanSync(user);

    const repoInfo = repositoryOf(await this.findById(user, id));
    if (!repoInfo) {
      return { synced: 0, message: 'URL do GitHub não reconhecida.' };
    }

    const names = await this.linkedNames();
    const { prs, issues, merges } = await this.syncRepository(
      id,
      repoInfo,
      user.email,
      user.id,
      names,
    );

    return {
      synced: prs,
      message: `${prs} Pull Requests, ${issues} issues e ${merges} merges locais sem PR sincronizados com sucesso.`,
    };
  }

  /**
   * Sincroniza TODOS os sistemas de uma vez — PRs, issues e merges, histórico inteiro.
   *
   * A mesma regra do sync de um sistema: quem tem o GitHub vinculado. As chamadas ao GitHub
   * saem em grupos pequenos (ver `GITHUB_CONCURRENCY`), então um clique não estoura o limite
   * da instalação. A rodada segue sozinha depois da resposta (ver `GithubSyncAllStatus`); o
   * estado fica na memória deste processo, que roda com uma réplica só.
   */
  async syncAllGithub(user: RequestUser): Promise<GithubSyncAllStatus> {
    await this.assertCanSync(user);
    /* Dois cliques (ou duas pessoas) não abrem duas rodadas: o segundo só passa a acompanhar. */
    if (this.syncAll.isRunning) return { ...this.syncAll };

    this.syncAll = { ...IDLE_SYNC_ALL, isRunning: true, startedAt: new Date().toISOString() };
    void this.syncAllProjects(user.email, user.id).then(
      (result) => this.finishSyncAll(result, null),
      (error: unknown) => {
        GRAPH_LOGGER.error(`Sincronizar todos falhou: ${String(error)}`);
        this.finishSyncAll(null, 'Não foi possível sincronizar com o GitHub. Tente novamente.');
      },
    );

    return { ...this.syncAll };
  }

  /** Como está a rodada do "Sincronizar todos" — a tela pergunta até ela terminar. */
  syncAllGithubStatus(user: RequestUser): GithubSyncAllStatus {
    assertCanRead(user.role, 'os sistemas');

    return { ...this.syncAll };
  }

  private finishSyncAll(result: GithubSyncAllResult | null, error: string | null): void {
    this.syncAll = {
      ...this.syncAll,
      isRunning: false,
      finishedAt: new Date().toISOString(),
      result,
      error,
    };
  }

  /**
   * Quem pode disparar o sync: quem enxerga o módulo Sistema E tem a conta do GitHub vinculada
   * aqui — qualquer papel, e só esses. Sincronizar não muda dado de ninguém (traz do GitHub o
   * que já existe), mas é feito em nome de uma conta real do GitHub; sem vínculo, não há conta.
   */
  private async assertCanSync(user: RequestUser): Promise<void> {
    assertCanRead(user.role, 'os sistemas');
    const connection = await this.connections?.find(user.id);
    if (!connection) throw new ForbiddenException(GITHUB_SYNC_LINK_REQUIRED);
  }

  /**
   * A rodada automática da madrugada: só o que mudou desde `since`, em todos os sistemas.
   * Sem pessoa por trás — a autoria registrada é a do sistema.
   */
  async syncAllGithubSince(since: Date): Promise<GithubSyncAllResult> {
    return this.syncAllProjects(SYSTEM_ACTOR, undefined, since);
  }

  /**
   * Um sistema que falha (repositório fora da instalação, GitHub fora do ar) não impede os
   * outros: cada um é tentado, e a resposta diz quais ficaram para trás.
   */
  private async syncAllProjects(
    actorEmail: string,
    userId: string | undefined,
    since?: Date,
  ): Promise<GithubSyncAllResult> {
    const result: GithubSyncAllResult = {
      projects: 0,
      prs: 0,
      issues: 0,
      merges: 0,
      failed: [],
      message: '',
    };
    const names = await this.linkedNames();

    for (const project of await this.repository.listAll()) {
      const repoInfo = repositoryOf(project);
      if (!repoInfo) continue;
      try {
        const synced = await this.syncRepository(
          project.id,
          repoInfo,
          actorEmail,
          userId,
          names,
          since,
        );
        result.projects++;
        result.prs += synced.prs;
        result.issues += synced.issues;
        result.merges += synced.merges;
      } catch {
        result.failed.push(project.name);
      }
    }

    result.message = syncAllMessage(result);
    return result;
  }

  /** PRs e issues de um repositório para a timeline do sistema. Devolve quantos de cada. */
  private async syncRepository(
    projectId: number,
    repoInfo: { owner: string; repo: string },
    actorEmail: string,
    userId: string | undefined,
    names: ReadonlyMap<string, string>,
    since?: Date,
  ): Promise<{ prs: number; issues: number; merges: number }> {
    const { owner, repo } = repoInfo;
    const nameOf = (login: string, fallback: string) => names.get(login.toLowerCase()) ?? fallback;
    const coAuthorsOf = (people: FetchedCoAuthor[] | undefined, authorName: string) =>
      coAuthorNames(people ?? [], authorName, nameOf);
    const prs = await this.githubService.fetchPullRequests(owner, repo, userId, since);
    await this.timelineRepository.upsertMany(
      prs.map((pr) => ({
        projectId,
        type: 'pr' as const,
        externalId: pr.externalId,
        title: pr.title,
        url: pr.url,
        author: pr.author,
        authorName: nameOf(pr.author, pr.authorName),
        coAuthors: coAuthorsOf(pr.coAuthors, nameOf(pr.author, pr.authorName)),
        status: pr.status,
        eventDate: pr.eventDate,
        createdBy: actorEmail,
      })),
    );

    const issues = await this.githubService.fetchIssues(owner, repo, userId, since);
    await this.timelineRepository.upsertMany(
      issues.map((issue) => ({
        projectId,
        type: 'issue' as const,
        ...withoutCoAuthors(issue),
        authorName: nameOf(issue.author, issue.authorName),
        createdBy: actorEmail,
      })),
    );

    const merges = await this.githubService.fetchLocalMerges(owner, repo, userId, since);
    await this.timelineRepository.upsertMany(
      merges.map((merge) => ({
        projectId,
        type: 'merge' as const,
        ...withoutCoAuthors(merge),
        authorName: nameOf(merge.author, merge.authorName),
        coAuthors: coAuthorsOf(merge.coAuthors, nameOf(merge.author, merge.authorName)),
        createdBy: actorEmail,
      })),
    );

    await this.syncGraph(projectId, owner, repo, nameOf);

    return { prs: prs.length, issues: issues.length, merges: merges.length };
  }

  /**
   * O GIT GRAPH do sistema: os commits (com os pais) e as branches. É um extra da sincronização —
   * falhar aqui não derruba a leitura dos PRs e das issues.
   */
  async syncGraph(
    projectId: number,
    owner: string,
    repo: string,
    nameOf: (login: string, fallback: string) => string = (_login, fallback) => fallback,
  ): Promise<void> {
    if (!this.git) return;
    try {
      const graph = await this.githubService.fetchGraph(owner, repo);
      await this.git.upsertCommits(
        graph.commits.map((commit) => ({
          projectId,
          sha: commit.sha,
          parents: commit.parents,
          message: commit.message,
          authorLogin: commit.authorLogin,
          authorName: commit.authorLogin
            ? nameOf(commit.authorLogin, commit.authorName)
            : commit.authorName,
          committedAt: commit.committedAt,
        })),
      );
      if (graph.branches.length) await this.git.syncBranches(projectId, graph.branches);
      await this.git.syncTags(projectId, graph.tags);
    } catch (error) {
      GRAPH_LOGGER.warn(`Git graph de ${owner}/${repo} não sincronizou: ${String(error)}`);
    }
  }

  /**
   * A primeira sincronização, logo depois do cadastro: PRs E issues, como o botão Sincronizar.
   * Sem as issues aqui, um sistema recém-cadastrado aparecia no cronograma só com os PRs até
   * alguém clicar em Sincronizar.
   */
  private async syncGithubSilently(
    projectId: number,
    owner: string,
    repo: string,
    actorEmail: string,
    userId: string,
  ): Promise<void> {
    try {
      const names = await this.linkedNames();
      await this.syncRepository(projectId, { owner, repo }, actorEmail, userId, names);
    } catch {
      // Ignora erro em sincronização silenciosa de background
    }
  }
}

/** O repositório do sistema: as colunas já separadas, ou o que der para ler do endereço. */
function repositoryOf(project: {
  githubRepoOwner: string | null;
  githubRepoName: string | null;
  repositoryUrl: string;
}): { owner: string; repo: string } | null {
  if (project.githubRepoOwner && project.githubRepoName) {
    return { owner: project.githubRepoOwner, repo: project.githubRepoName };
  }

  return parseGitHubRepo(project.repositoryUrl);
}

/**
 * Os co-autores pelo NOME que a tela mostra: o do admin-console de quem vinculou o GitHub, ou
 * o do commit. Sem repetir e sem o autor principal — ele já é o dono do evento.
 */
export function coAuthorNames(
  people: readonly FetchedCoAuthor[],
  authorName: string,
  nameOf: (login: string, fallback: string) => string,
): string[] {
  const normalize = (text: string) =>
    text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const seen = new Set([normalize(authorName)]);
  const names: string[] = [];
  for (const person of people) {
    const name = person.login ? nameOf(person.login, person.name) : person.name;
    if (seen.has(normalize(name))) continue;
    seen.add(normalize(name));
    names.push(name);
  }

  return names;
}

/** O evento sem a lista bruta do GitHub: no banco vão só os nomes, resolvidos acima. */
function withoutCoAuthors<T extends { coAuthors?: unknown }>(item: T): Omit<T, 'coAuthors'> {
  const { coAuthors: _coAuthors, ...rest } = item;

  return rest;
}

function syncAllMessage(result: GithubSyncAllResult): string {
  const done = `${result.projects} sistemas sincronizados: ${result.prs} Pull Requests, ${result.issues} issues e ${result.merges} merges sem PR.`;
  if (!result.failed.length) return done;

  return `${done} Não foi possível sincronizar: ${result.failed.join(', ')}.`;
}
