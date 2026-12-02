import { isDeepStrictEqual } from 'node:util';

import { Inject, Injectable, Optional } from '@nestjs/common';
import { COMPUTER_KIND_LABELS } from '@template/shared/domain/computer-kind.util';
import { DISPOSAL_TYPE_LABELS } from '@template/shared/domain/disposal.util';
import {
  INVENTORY_CATEGORY_LABELS,
  INVENTORY_UNIT_LABELS,
} from '@template/shared/domain/inventory-catalog.util';
import { MAINTENANCE_TYPE_LABELS } from '@template/shared/domain/maintenance.util';
import { SOFTWARE_PROJECT_STATUS_LABELS } from '@template/shared/domain/software-project.util';
import { TASK_STATUS_LABELS } from '@template/shared/domain/task-flow.util';
import {
  TICKET_AREA_LABELS,
  TICKET_PROBLEM_TYPE_LABELS,
} from '@template/shared/domain/ticket-catalog.util';
import {
  TICKET_PRIORITY_LABELS,
  TICKET_STATUS_CATALOG,
} from '@template/shared/domain/ticket-status.util';
import {
  historyKindOf,
  type HistoryChange,
  type HistoryEntry,
  type HistoryPage,
  type HistoryQuery,
} from '@template/shared/schemas/history.schema';
import { type DirectoryUser } from '@template/shared/schemas/user.schema';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { departmentNameOf } from '../../../lib/db/reference-names.util';
import { type HistoryRow } from '../../../lib/db/schema/history.schema';
import { getRoleInContext } from '../../../lib/policy/access.policy';
import { assertCanRead } from '../../../lib/policy/policy-assert.util';
import { DepartmentsService } from '../../departments/service/departments.service';
import { HistoryRepository } from '../repository/history.repository';
import { githubHistorySummary } from './history-github.util';

/**
 * A LEITURA DO HISTÓRICO — a tela Histórico de cada módulo. Toda a equipe do módulo lê: é a
 * resposta de "quem mudou isso?". Quem fez sai pelo nome de hoje no diretório de pessoas; fora
 * dele, o e-mail gravado na hora.
 *
 * Separada do `HistoryService` de propósito: aquele grava, e o interceptor o usa em toda
 * requisição; esta lê, e só a tela precisa dela.
 */
@Injectable()
export class HistoryReadService {
  constructor(
    private readonly repository: HistoryRepository,
    @Optional()
    @Inject(USER_DIRECTORY_PROVIDER)
    private readonly directory?: UserDirectoryProvider,
    @Optional()
    private readonly departments?: DepartmentsService,
  ) {}

  async list(user: RequestUser, query: HistoryQuery): Promise<HistoryPage> {
    assertCanRead(getRoleInContext(user, query.module), 'o histórico deste módulo');
    const actorId = query.actor === 'me' ? user.id : null;
    const [page, people] = await Promise.all([this.repository.list(query, actorId), this.people()]);
    const hasDepartmentId = page.rows.some((row) =>
      row.changes.some((change) => change.field === 'departmentId'),
    );
    const ids = page.rows.flatMap((row) =>
      row.changes
        .filter((change) => change.field === 'computerId')
        .flatMap((change) => [change.from, change.to])
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
    );
    const [computers] = await Promise.all([
      this.repository.computerNames([...new Set(ids)]),
      hasDepartmentId ? this.warmDepartments() : Promise.resolve(),
    ]);

    return {
      items: page.rows.map((row) => toHistoryEntry(row, people, computers)),
      total: page.total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /* Sem o diretório (ou com ele fora do ar) a lista sai do mesmo jeito, com o e-mail no lugar. */
  private async people(): Promise<Map<string, DirectoryUser>> {
    if (!this.directory) return new Map();
    try {
      const users = this.directory.listAllUsers
        ? await this.directory.listAllUsers()
        : await this.directory.listUsers();

      return new Map(users.map((person) => [person.id, person]));
    } catch {
      return new Map();
    }
  }

  /* Garante a tabela de nomes de departamentos do RH em memória antes de traduzir `departmentId`. */
  private async warmDepartments(): Promise<void> {
    if (!this.departments) return;
    try {
      await this.departments.officialOptions();
    } catch {
      /* Segue com o que já está em memória — o histórico não cai porque o RH falhou. */
    }
  }
}

export function toHistoryEntry(
  row: HistoryRow,
  people: Map<string, DirectoryUser>,
  computers = new Map<number, string>(),
): HistoryEntry {
  const name = (row.actorId && people.get(row.actorId)?.name) || row.actorEmail;

  return {
    id: String(row.id),
    action: row.action,
    kind: historyKindOf(row.action),
    target: { type: row.targetType, id: row.targetId, label: row.targetLabel },
    changes: readableChanges(row)
      .filter(hasChanged)
      .map((change) => toChange(change, people, computers)),
    actor: { id: row.actorId, name: name ?? null },
    occurredAt: row.occurredAt.toISOString(),
  };
}

/** Compara antes de resumir: configurações diferentes podem ter o mesmo número de itens. */
function hasChanged(change: HistoryRow['changes'][number]): boolean {
  const before = change.from === '' ? null : change.from ?? null;
  const after = change.to === '' ? null : change.to ?? null;
  return !isDeepStrictEqual(before, after);
}

/** Lê também os webhooks antigos sem expor o corpo técnico que já estava gravado. */
function readableChanges(row: HistoryRow): HistoryRow['changes'] {
  if (row.targetType !== 'github' || !row.changes.some((change) => ['pull_request', 'repository', 'issue'].includes(change.field)))
    return row.changes;
  const body = Object.fromEntries(row.changes.map((change) => [change.field, change.to]));
  return Object.entries(githubHistorySummary(body)).map(([field, to]) => ({ field, from: null, to }));
}

/** Texto legível e limitado: objetos técnicos nunca viram uma parede de JSON na tela. */
export function historyValueText(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value)) return listValueText(value);
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const label = [record.label, record.name, record.title, record.protocol].find((item) => typeof item === 'string');
    return typeof label === 'string' ? label.slice(0, 500) : 'Detalhes atualizados';
  }

  return String(value).slice(0, 500);
}

function listValueText(values: unknown[]): string | null {
  if (values.length === 0) return null;
  if (values.every((item) => item !== null && typeof item === 'object'))
    return `${values.length} ${values.length === 1 ? 'item atualizado' : 'itens atualizados'}`;
  const suffix = values.length > 10 ? ` (+${values.length - 10} itens)` : '';
  return `${values.slice(0, 10).map((item) => historyValueText(item)).join(', ')}${suffix}`.slice(0, 500);
}

const PERSON_FIELDS = new Set([
  'performedByIds',
  'performedById',
  'responsibleId',
  'assigneeId',
  'requesterId',
  'watcherIds',
  'participantIds',
  'userId',
]);

function peopleOf(value: unknown, people: Map<string, DirectoryUser>) {
  const ids = Array.isArray(value) ? value : [value];
  return ids
    .filter((id) => typeof id === 'string' && id !== '')
    .map((id: string) => ({
      id,
      name: people.get(id)?.name ?? 'Pessoa indisponível',
    }));
}

const STATUS_LABELS: Record<string, string> = {
  ...Object.fromEntries(
    Object.entries(TICKET_STATUS_CATALOG).map(([key, item]) => [key, item.label]),
  ),
  ...TASK_STATUS_LABELS,
  ...SOFTWARE_PROJECT_STATUS_LABELS,
};

function labelFrom(map: Record<string, string>, value: unknown): string | null {
  return map[String(value)] ?? historyValueText(value);
}

const FIELD_FORMATTERS: Record<
  string,
  (value: unknown, computers: Map<number, string>) => string | null
> = {
  computerId: (value, computers) => computers.get(Number(value)) ?? 'Máquina indisponível',
  departmentId: (value) => departmentNameOf(Number(value)) ?? 'Departamento indisponível',
  type: (value) => labelFrom(MAINTENANCE_TYPE_LABELS, value),
  kind: (value) => labelFrom(COMPUTER_KIND_LABELS, value),
  disposalType: (value) => labelFrom(DISPOSAL_TYPE_LABELS, value),
  area: (value) => labelFrom(TICKET_AREA_LABELS, value),
  priority: (value) => labelFrom(TICKET_PRIORITY_LABELS, value),
  status: (value) => labelFrom(STATUS_LABELS, value),
  problemType: (value) => labelFrom(TICKET_PROBLEM_TYPE_LABELS, value),
  category: (value) => labelFrom(INVENTORY_CATEGORY_LABELS, value),
  unit: (value) => labelFrom(INVENTORY_UNIT_LABELS, value),
};

function isDateValue(field: string, value: unknown): value is string {
  return field.endsWith('At') && typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function valueOf(field: string, value: unknown, computers: Map<number, string>): string | null {
  if (value === null || value === undefined || value === '') return null;
  const format = FIELD_FORMATTERS[field];
  if (format) return format(value, computers);
  if (typeof value === 'boolean') return value ? 'Sim' : 'Não';
  if (isDateValue(field, value))
    return new Date(value).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  return historyValueText(value);
}

function toChange(
  change: { field: string; from: unknown; to: unknown },
  people: Map<string, DirectoryUser>,
  computers: Map<number, string>,
): HistoryChange {
  if (!PERSON_FIELDS.has(change.field)) return fieldChange(change, computers);
  const fromPeople = peopleOf(change.from, people);
  const toPeople = peopleOf(change.to, people);
  return {
    field: change.field,
    from: fromPeople.map((person) => person.name).join(', ') || null,
    to: toPeople.map((person) => person.name).join(', ') || null,
    fromPeople,
    toPeople,
  };
}

function fieldChange(change: HistoryRow['changes'][number], computers: Map<number, string>): HistoryChange {
  const from = valueOf(change.field, change.from, computers);
  const to = valueOf(change.field, change.to, computers);
  if (from === to) return { field: change.field, from: null, to: 'Detalhes atualizados' };
  return { field: change.field, from, to };
}
