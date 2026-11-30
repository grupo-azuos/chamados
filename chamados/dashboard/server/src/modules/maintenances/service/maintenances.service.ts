import {
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
  UnprocessableEntityException,
} from '@nestjs/common';
import { type Department } from '@template/shared/domain/department.util';
import { maintenanceTypeLabel, preventiveStatusOf } from '@template/shared/domain/maintenance.util';
import {
  type CreateMaintenanceInput,
  type Maintenance,
  type MaintenanceListQuery,
  type MaintenanceSchedule,
  type MaintenanceScheduleListQuery,
  type PreventiveDue,
  type SaveMaintenanceScheduleInput,
  type UpdateMaintenanceInput,
} from '@template/shared/schemas/maintenance.schema';
import { type DataSourceKey } from '@template/shared/schemas/dashboard-board.schema';
import { type Paginated } from '@template/shared/schemas/pagination.schema';
import { type SQL } from 'drizzle-orm';

import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { type RequestUser } from '../../../lib/auth/request-user.type';
import {
  assertCanCreate,
  assertCanModifyRecord,
  assertCanRead,
} from '../../../lib/policy/policy-assert.util';
import { BOARD_DRILL, type BoardDrillResolver } from '../../dashboard-boards/board-drill.token';
import {
  toMaintenance,
  toMaintenanceInsert,
  toMaintenanceSchedule,
  toMaintenanceUpdate,
} from '../mapper/maintenances.mapper';
import {
  MaintenancesRepository,
  type MaintenanceWithComputer,
  type PreventiveRow,
} from '../repository/maintenances.repository';
import { NotificationsService } from '../../notifications/service/notifications.service';
import { TasksService } from '../../tasks/service/tasks.service';

/** O histórico só sabe filtrar a tabela das manutenções: só o recorte dela vale aqui. */
const MAINTENANCE_DRILL_SOURCES: readonly DataSourceKey[] = ['maintenances'];

const NOT_FOUND = 'Manutenção não encontrada. Recarregue a lista.';
const SCHEDULE_NOT_FOUND = 'Agendamento não encontrado. Recarregue a lista.';
const SCHEDULE_TAKEN =
  'Esta máquina já tem outra manutenção agendada. Cancele aquela antes de desfazer esta.';
const COMPUTER_NOT_FOUND =
  'Máquina não encontrada ou fora de uso. Só dá para agendar manutenção de máquina em uso.';

/**
 * O ÚNICO caminho de escrita de manutenção. Controller não fala com repository, e o
 * repository não decide nada.
 *
 * A policy é chamada AQUI, colada na escrita: esquecer de chamá-la é uma porta aberta, e ela
 * fica mais difícil de esquecer no mesmo lugar do `insert`.
 */
@Injectable()
export class MaintenancesService {
  constructor(
    private readonly repository: MaintenancesRepository,
    @Optional() @Inject(BOARD_DRILL) private readonly drills?: BoardDrillResolver,
    @Optional() private readonly tasks?: TasksService,
    @Optional()
    @Inject(USER_DIRECTORY_PROVIDER)
    private readonly directory?: UserDirectoryProvider,
    @Optional() private readonly notifications?: NotificationsService,
  ) {}

  /**
   * QUEM FEZ, pelas pessoas escolhidas na lista: os nomes delas no diretório vão para `performedBy`
   * (os nomes daquele dia, separados por vírgula — o que a ordem de serviço e a busca usam). Id que
   * o diretório não conhece é recusado; lista vazia é ninguém.
   */
  private async withPerformers<
    T extends { performedByIds?: string[]; performedBy?: string | null },
  >(input: T): Promise<T> {
    if (input.performedByIds === undefined || !this.directory) return input;
    const ids = [...new Set(input.performedByIds)];
    if (!ids.length) return { ...input, performedByIds: [], performedBy: null };
    const people = await Promise.all(ids.map((id) => this.directory!.getUserById(id)));
    if (people.some((person) => !person)) {
      throw new UnprocessableEntityException('Escolha quem fez pela lista de pessoas.');
    }

    return {
      ...input,
      performedByIds: ids,
      performedBy: people.map((person) => person!.name).join(', '),
    };
  }

  async list(user: RequestUser, query: MaintenanceListQuery): Promise<Paginated<Maintenance>> {
    assertCanRead(user.role, 'as manutenções');

    const page = await this.repository.list(query, await this.drillOf(user, query));

    return {
      items: page.rows.map(toMaintenance),
      total: page.total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }

  /** O recorte de um clique no painel em SQL — sem recorte (ou sem o painel), nada. */
  private async drillOf(
    user: RequestUser,
    query: Pick<MaintenanceListQuery, 'drill'>,
  ): Promise<SQL | undefined> {
    if (!query.drill || !this.drills) return undefined;

    return this.drills.drillCondition(user, query.drill, MAINTENANCE_DRILL_SOURCES);
  }

  async findById(user: RequestUser, id: number): Promise<Maintenance> {
    assertCanRead(user.role, 'as manutenções');

    return toMaintenance(await this.requireMaintenance(id));
  }

  async create(user: RequestUser, input: CreateMaintenanceInput): Promise<Maintenance> {
    assertCanCreate(user.role, 'manutenções');

    const id = await this.repository.insert(
      toMaintenanceInsert(await this.withPerformers(input), user.email),
    );

    /* Registrar a manutenção CUMPRE o agendamento: deixá-lo de pé faria a ficha continuar
       cobrando uma visita que já aconteceu. Qualquer tipo conta — quem agendou "trocar a
       fonte" e registrou "troca de peça" fez o que tinha combinado. */
    if (input.computerId) await this.repository.archiveOpenSchedule(input.computerId, user.id);

    /* Relê para devolver a máquina junto: o insert conhece o `computer_id`, mas não o nome
       dela, e a tela precisa do nome para desenhar a linha que acabou de aparecer. */
    const saved = toMaintenance(await this.requireMaintenance(id));

    /* A tarefa da máquina se atualiza no nome de quem fez — e conta na produtividade dele. */
    await this.registerOnTask(user, saved);
    await this.followTasks(input.computerId);
    await this.ringDone(user, saved);

    return saved;
  }

  async update(user: RequestUser, id: number, input: UpdateMaintenanceInput): Promise<Maintenance> {
    assertCanRead(user.role, 'as manutenções');

    const current = await this.requireMaintenance(id);

    /* A policy vem DEPOIS de achar o registro: sem saber quem o criou não dá para responder
       "é seu?". A leitura já foi liberada acima, então nada vaza nessa ordem. */
    assertCanModifyRecord(user.role, user.email, current.maintenance.createdBy, 'Esta manutenção');

    await this.repository.update(
      id,
      toMaintenanceUpdate(await this.withPerformers(input), user.email),
    );

    await this.followTasks(current.maintenance.computerId, input.computerId);
    return toMaintenance(await this.requireMaintenance(id));
  }

  async remove(user: RequestUser, id: number): Promise<void> {
    assertCanRead(user.role, 'as manutenções');

    const current = await this.requireMaintenance(id);
    assertCanModifyRecord(user.role, user.email, current.maintenance.createdBy, 'Esta manutenção');

    /* Excluir ARQUIVA: some da lista e das contas, e volta pelo "Desfazer". */
    await this.repository.setArchived(id, true, user.id);
    await this.followTasks(current.maintenance.computerId);
  }

  /** Desfaz a exclusão. Quem podia excluir é quem pode desfazer. */
  async restore(user: RequestUser, id: number): Promise<Maintenance> {
    assertCanRead(user.role, 'as manutenções');

    const current = await this.requireMaintenance(id);
    assertCanModifyRecord(user.role, user.email, current.maintenance.createdBy, 'Esta manutenção');

    await this.repository.setArchived(id, false, null);

    await this.followTasks(current.maintenance.computerId);
    return toMaintenance(await this.requireMaintenance(id));
  }

  /**
   * O quadro de preventivas: quais máquinas passaram do prazo.
   *
   * A situação é CALCULADA a cada consulta, nunca guardada: como campo, uma máquina ficaria
   * presa em "em dia" para sempre, porque ninguém fica vivo para reescrever o campo no dia em
   * que o prazo vira.
   *
   * A ordem é a do trabalho: primeiro quem está vencida ou nunca foi aberta, e dentro disso a
   * que está parada há mais tempo.
   */
  async preventive(user: RequestUser): Promise<PreventiveDue[]> {
    assertCanRead(user.role, 'as manutenções');

    const rows = await this.repository.listPreventive();

    return rows.map(toPreventiveDue).sort(byUrgency);
  }

  /** Os agendamentos em aberto — de uma máquina, ou de todas, do mais próximo ao mais distante. */
  async listSchedules(
    user: RequestUser,
    query: MaintenanceScheduleListQuery,
  ): Promise<MaintenanceSchedule[]> {
    assertCanRead(user.role, 'as manutenções agendadas');

    const rows = await this.repository.listSchedules(query);

    return rows.map(toMaintenanceSchedule);
  }

  /**
   * Agenda ou remarca. Quem pode registrar manutenção pode agendar — é a mesma pessoa que vai
   * abrir a máquina no dia.
   */
  async saveSchedule(
    user: RequestUser,
    computerId: number,
    input: SaveMaintenanceScheduleInput,
  ): Promise<MaintenanceSchedule> {
    assertCanCreate(user.role, 'manutenções agendadas');
    const computer = await this.requireActiveComputer(computerId);

    await this.repository.upsertSchedule(
      computerId,
      { scheduledFor: input.scheduledFor, note: input.note ?? null },
      user.email,
    );

    const [saved] = await this.repository.listSchedules({ computerId, archived: 'hide' });
    if (!saved) throw new NotFoundException(COMPUTER_NOT_FOUND);

    await this.followTasks(computerId);
    const schedule = toMaintenanceSchedule(saved);
    await this.ringScheduled(user, computer.responsibleId, schedule);

    return schedule;
  }

  /** Cancela. Sem agendamento, não há erro: o resultado pedido — nada marcado — já é o atual. */
  async cancelSchedule(user: RequestUser, computerId: number): Promise<void> {
    assertCanCreate(user.role, 'manutenções agendadas');

    await this.repository.archiveOpenSchedule(computerId, user.id);
    await this.followTasks(computerId);
  }

  /**
   * Desfaz o cancelamento. Se a máquina já ganhou outro agendamento, recusa: são dois
   * compromissos para a mesma máquina, e a pessoa decide qual fica.
   */
  async restoreSchedule(user: RequestUser, id: number): Promise<MaintenanceSchedule> {
    assertCanCreate(user.role, 'manutenções agendadas');

    const schedule = await this.repository.findSchedule(id);
    if (!schedule) throw new NotFoundException(SCHEDULE_NOT_FOUND);
    await this.requireActiveComputer(schedule.computerId);

    const [open] = await this.repository.listSchedules({
      computerId: schedule.computerId,
      archived: 'hide',
    });
    if (open && open.schedule.id !== id) throw new ConflictException(SCHEDULE_TAKEN);

    await this.repository.restoreSchedule(id);
    const [restored] = await this.repository.listSchedules({
      computerId: schedule.computerId,
      archived: 'hide',
    });
    if (!restored) throw new NotFoundException(SCHEDULE_NOT_FOUND);

    await this.followTasks(schedule.computerId);
    return toMaintenanceSchedule(restored);
  }

  private async requireActiveComputer(
    computerId: number,
  ): Promise<{ id: number; responsibleId: string | null }> {
    const computer = await this.repository.findActiveComputer(computerId);
    if (!computer) throw new NotFoundException(COMPUTER_NOT_FOUND);

    return computer;
  }

  /**
   * O sininho de quem USA a máquina: foi marcado um dia para abri-la. Remarcar é outro fato
   * (a data entra na chave). Quem agendou não é avisado do que acabou de fazer.
   */
  private async ringScheduled(
    user: RequestUser,
    responsibleId: string | null,
    schedule: MaintenanceSchedule,
  ): Promise<void> {
    if (!this.notifications || !responsibleId) return;

    const machine = machineLabelOf(schedule);
    await this.notifications.notify({
      topic: 'maintenance.scheduled',
      recipients: [responsibleId],
      exceptId: user.id,
      title: `Manutenção de ${machine} marcada para ${brazilianDate(schedule.scheduledFor)}`,
      body: schedule.note?.trim() || 'Manutenção preventiva da sua máquina.',
      action: null,
      dedupeKey: `maintenance-schedule:${schedule.id}:${schedule.scheduledFor}`,
    });
  }

  /**
   * O sininho de uma manutenção registrada: quem usa a máquina fica sabendo do que foi feito,
   * e quem fez o serviço (escolhido em "Quem fez") vê o registro no nome dele — com o link da
   * ficha da máquina. Equipamento de fora (sem máquina do inventário) não tem a quem avisar.
   */
  private async ringDone(user: RequestUser, saved: Maintenance): Promise<void> {
    if (!this.notifications || !saved.computerId) return;

    const computer = await this.repository.findActiveComputer(saved.computerId);
    const message = {
      topic: 'maintenance.done' as const,
      exceptId: user.id,
      title: `Manutenção feita em ${machineLabelOf(saved)}`,
      body: [maintenanceTypeLabel(saved.type), saved.description?.trim()]
        .filter(Boolean)
        .join(': '),
      dedupeKey: `maintenance:${saved.id}:done`,
    };
    await this.notifications.notify({
      ...message,
      recipients: saved.performedByIds ?? [],
      action: { label: 'Abrir a máquina', to: `/infra/computers/${saved.computerId}` },
    });
    await this.notifications.notify({
      ...message,
      recipients: [computer?.responsibleId],
      action: null,
    });
  }

  /**
   * A tarefa de manutenção da máquina se ajusta NA HORA — abre, muda o prazo ou finaliza —, e
   * só a dela. Falhar aqui não desfaz a manutenção gravada: a rodada da manhã corrige.
   */
  private async followTasks(...computerIds: (number | null | undefined)[]): Promise<void> {
    if (!this.tasks) return;
    for (const computerId of new Set(computerIds)) {
      if (computerId) await this.tasks.syncMaintenanceFor(computerId);
    }
  }

  /** A manutenção de uma MÁQUINA do inventário finaliza a tarefa dela; outro equipamento não tem tarefa. */
  private async registerOnTask(user: RequestUser, saved: Maintenance): Promise<void> {
    if (!this.tasks || !saved.computerId) return;

    await this.tasks.registerMaintenance(user, {
      computerId: saved.computerId,
      computerName:
        saved.computerDisplayName || saved.computerName || `Máquina ${saved.computerId}`,
      type: saved.type,
      description: saved.description,
      performedByIds: saved.performedByIds ?? [],
      performedAt: saved.performedAt,
    });
  }

  private async requireMaintenance(id: number): Promise<MaintenanceWithComputer> {
    const row = await this.repository.findById(id);
    if (!row) throw new NotFoundException(NOT_FOUND);

    return row;
  }
}

function toPreventiveDue(row: PreventiveRow): PreventiveDue {
  const lastDoneAt = row.lastDoneAt ? new Date(row.lastDoneAt).toISOString() : null;

  return {
    computerId: row.computerId,
    computerName: row.computerName,
    computerDisplayName: row.computerDisplayName,
    computerDepartment: (row.computerDepartment as Department | null) ?? null,
    lastDoneAt,
    status: preventiveStatusOf(lastDoneAt),
    maintenanceCount: row.maintenanceCount,
  };
}

/** Vencida e nunca feita vêm primeiro; entre elas, a que está parada há mais tempo. */
const STATUS_ORDER = { due: 0, never: 1, ok: 2 } as const;

function byUrgency(a: PreventiveDue, b: PreventiveDue): number {
  const order = STATUS_ORDER[a.status] - STATUS_ORDER[b.status];
  if (order !== 0) return order;

  /* Sem data nenhuma, o desempate é o nome: inventar uma data faria a ordem mudar a cada
     consulta, e a lista dançaria na frente de quem está trabalhando nela. */
  if (!a.lastDoneAt || !b.lastDoneAt) return a.computerName.localeCompare(b.computerName, 'pt-BR');

  return Date.parse(a.lastDoneAt) - Date.parse(b.lastDoneAt);
}

/** O nome que a equipe reconhece: o apelido da máquina, ou o nome de rede. */
function machineLabelOf(record: {
  computerName: string | null;
  computerDisplayName: string | null;
}): string {
  return record.computerDisplayName || record.computerName || 'sua máquina';
}

/** `2026-11-05` → `05/11/2026`: o dia agendado, como a pessoa lê. */
function brazilianDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-');

  return `${day}/${month}/${year}`;
}
