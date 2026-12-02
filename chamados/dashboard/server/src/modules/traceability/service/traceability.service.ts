import { Inject, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { traceabilityGraph } from '@template/shared/domain/traceability-graph.util';
import {
  type TraceabilityGraph,
  type TraceabilityPerson,
  type TraceabilityQuery,
} from '@template/shared/schemas/traceability.schema';
import { type DirectoryUser } from '@template/shared/schemas/user.schema';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { departmentNameOf, personOf, rememberPeople } from '../../../lib/db/reference-names.util';
import { getRoleInContext } from '../../../lib/policy/access.policy';
import { assertCanRead } from '../../../lib/policy/policy-assert.util';
import { DepartmentsService } from '../../departments/service/departments.service';
import { type FactsScope, TraceabilityRepository } from '../repository/traceability.repository';

export const NOTHING_TO_MAP = 'Nada para mostrar a partir daqui.';

/**
 * A RASTREABILIDADE da Infraestrutura: escolhe o escopo pelo ponto de partida, lê os fatos e
 * monta o grafo (`traceabilityGraph`). Só lê — quem tem cargo em Infraestrutura vê.
 *
 * O mapa traz todos os vínculos do ponto de partida:
 * - UMA MÁQUINA: todos os responsáveis (de antes e de agora), chamados, peças, descartes e tarefas;
 * - UM DEPARTAMENTO: máquinas (em uso e descartadas), responsáveis atuais, chamados, estoque, patrimônio, descartes e tarefas;
 * - UMA PESSOA: máquinas que tem ou teve, chamados (solicitados, atendidos ou acompanhados), estoque, patrimônio, descartes e tarefas.
 */
@Injectable()
export class TraceabilityService {
  constructor(
    private readonly repository: TraceabilityRepository,
    @Optional() private readonly departments?: DepartmentsService,
    @Optional()
    @Inject(USER_DIRECTORY_PROVIDER)
    private readonly directory?: UserDirectoryProvider,
  ) {}

  /**
   * As pessoas da busca: TODO o diretório do escritório (o responsável pela máquina pode não ter
   * acesso ao Chamados), quem responde por máquina primeiro, com quantas.
   */
  async people(user: RequestUser): Promise<TraceabilityPerson[]> {
    assertCanRead(getRoleInContext(user, 'infra'), 'a rastreabilidade');
    const [directory, counts] = await Promise.all([
      this.directoryPeople(),
      this.repository.computersByResponsible(),
    ]);

    return directory
      .filter((person) => !person.banned)
      .map((person) => toTraceabilityPerson(person, counts))
      .sort(compareTraceabilityPeople);
  }

  async graph(user: RequestUser, query: TraceabilityQuery): Promise<TraceabilityGraph> {
    assertCanRead(getRoleInContext(user, 'infra'), 'a rastreabilidade');
    if (query.focus === 'computer') {
      const id = Number(query.id);
      if (!Number.isInteger(id) || id <= 0) throw new NotFoundException(NOTHING_TO_MAP);
    }
    await this.refreshNames();
    const scope = await this.scopeOf(query);
    const facts = await this.repository.facts(scope);

    return traceabilityGraph(`${query.focus}:${query.id}`, {
      ...facts,
      departmentName: departmentNameOf,
      person: personOf,
    });
  }

  private async scopeOf(query: TraceabilityQuery): Promise<FactsScope> {
    if (query.focus === 'computer') {
      const id = Number(query.id);
      return {
        computerIds: [id],
        responsibles: 'all',
        tickets: 'all',
        withParts: true,
        withInventory: false,
        withDisposals: true,
      };
    }
    if (query.focus === 'department') {
      const id = Number(query.id);
      const computerIds = Number.isInteger(id)
        ? await this.repository.computerIdsOfDepartment(id)
        : [];
      return {
        computerIds,
        responsibles: 'current',
        tickets: 'all',
        withParts: true,
        withInventory: true,
        withDisposals: true,
        department: Number.isInteger(id) ? { id, name: departmentNameOf(id) } : undefined,
      };
    }

    return {
      computerIds: await this.repository.computerIdsOfPerson(query.id),
      responsibles: { personId: query.id },
      tickets: 'all',
      withParts: true,
      withInventory: true,
      withDisposals: true,
      person: { id: query.id, name: personOf(query.id)?.name ?? null },
    };
  }

  /** Lê todo o escritório e completa fotos com a lista de acesso; falha do diretório aparece. */
  private async directoryPeople(): Promise<DirectoryUser[]> {
    if (!this.directory) return [];
    const [everyone, access] = await Promise.all([
      this.directory.listAllUsers(),
      this.directory.listUsers().catch(() => []),
    ]);

    return mergeDirectoryUsers(everyone, access);
  }

  /** Os nomes vêm do cache do sistema; uma leitura das listas o põe em dia. Falhar não para o mapa. */
  private async refreshNames(): Promise<void> {
    await Promise.allSettled([
      this.departments?.officialOptions(),
      /* TODO o escritório: o responsável pela máquina pode não ter acesso ao Chamados, e com a lista
         só de quem tem, ele aparecia no mapa como "Fora do diretório". */
      this.directory?.listAllUsers().then((users) => rememberPeople(users)),
    ]);
  }
}

function mergeDirectoryUsers(
  everyone: readonly DirectoryUser[],
  access: readonly DirectoryUser[],
): DirectoryUser[] {
  const byId = new Map<string, DirectoryUser>();
  for (const person of [...access, ...everyone]) {
    const current = byId.get(person.id);
    byId.set(person.id, { ...person, image: person.image ?? current?.image ?? null });
  }

  return [...byId.values()];
}

function toTraceabilityPerson(
  person: DirectoryUser,
  counts: ReadonlyMap<string, number>,
): TraceabilityPerson {
  return {
    id: person.id,
    name: person.name.trim() || person.email,
    avatarUrl: person.image ?? null,
    computers: counts.get(person.id) ?? 0,
  };
}

function compareTraceabilityPeople(left: TraceabilityPerson, right: TraceabilityPerson): number {
  return (
    Number(right.computers > 0) - Number(left.computers > 0) ||
    left.name.localeCompare(right.name, 'pt-BR')
  );
}
