import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, ilike, inArray, isNull, lte, or, sql, type SQL } from 'drizzle-orm';

import { archiveValues } from '../../../lib/db/archive.util';
import { runMaybe, runOne, runQuery } from '../../../lib/db/db-error.util';
import { DB } from '../../../lib/db/db.token';
import { type Database } from '../../../lib/db/db.type';
import {
  softwareProjectDeliverables,
  type SoftwareProjectDeliverableInsert,
  type SoftwareProjectDeliverableRow,
} from '../../../lib/db/schema/software-project-deliverables.schema';
import { softwareProjects } from '../../../lib/db/schema/software-projects.schema';
import { type ProjectMapFilter } from './software-projects.repository';

function mapFilters(filter: ProjectMapFilter): SQL[] {
  return [
    ...(filter.personId ? [eq(softwareProjectDeliverables.ownerId, filter.personId)] : []),
    ...(filter.from ? [gte(softwareProjectDeliverables.dueDate, filter.from)] : []),
    ...(filter.to ? [lte(softwareProjectDeliverables.dueDate, filter.to)] : []),
  ];
}

@Injectable()
export class SoftwareProjectDeliverablesRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async listByProject(projectId: number): Promise<SoftwareProjectDeliverableRow[]> {
    return runQuery(
      this.db
        .select()
        .from(softwareProjectDeliverables)
        .where(
          and(
            eq(softwareProjectDeliverables.projectId, projectId),
            isNull(softwareProjectDeliverables.archivedAt),
          ),
        )
        .orderBy(
          asc(softwareProjectDeliverables.position),
          sql`${softwareProjectDeliverables.dueDate} asc nulls last`,
          asc(softwareProjectDeliverables.id),
        ),
      'listar as entregas do sistema',
    );
  }

  async listForMap(
    projectIds: number[],
    filter: ProjectMapFilter = {},
  ): Promise<SoftwareProjectDeliverableRow[]> {
    if (projectIds.length === 0) return [];

    return runQuery(
      this.db
        .select()
        .from(softwareProjectDeliverables)
        .where(
          and(
            inArray(softwareProjectDeliverables.projectId, projectIds),
            isNull(softwareProjectDeliverables.archivedAt),
            ...mapFilters(filter),
          ),
        )
        .orderBy(
          asc(softwareProjectDeliverables.position),
          sql`${softwareProjectDeliverables.dueDate} asc nulls last`,
          asc(softwareProjectDeliverables.id),
        ),
      'listar as entregas dos sistemas no mapa',
    );
  }

  /** Busca entregas em uso de sistemas ativos para vincular a tarefas de Sistema. */
  async searchActive(query: { search?: string; projectId?: number }, limit = 30) {
    const term = query.search?.trim();
    const searchFilter = term
      ? or(
          ilike(softwareProjectDeliverables.title, `%${term}%`),
          ilike(softwareProjects.name, `%${term}%`),
        )
      : undefined;

    const rows = await runQuery(
      this.db
        .select({
          id: softwareProjectDeliverables.id,
          projectId: softwareProjectDeliverables.projectId,
          projectName: softwareProjects.name,
          title: softwareProjectDeliverables.title,
          status: softwareProjectDeliverables.status,
          dueDate: softwareProjectDeliverables.dueDate,
        })
        .from(softwareProjectDeliverables)
        .innerJoin(softwareProjects, eq(softwareProjects.id, softwareProjectDeliverables.projectId))
        .where(
          and(
            isNull(softwareProjectDeliverables.archivedAt),
            isNull(softwareProjects.archivedAt),
            query.projectId ? eq(softwareProjectDeliverables.projectId, query.projectId) : undefined,
            searchFilter,
          ),
        )
        .orderBy(
          asc(softwareProjects.name),
          sql`${softwareProjectDeliverables.dueDate} asc nulls last`,
          asc(softwareProjectDeliverables.position),
        )
        .limit(limit + 1),
      'buscar entregas de projetos para vínculo',
    );

    return {
      items: rows.slice(0, limit),
      hasMore: rows.length > limit,
    };
  }

  async findById(
    projectId: number,
    deliverableId: number,
  ): Promise<SoftwareProjectDeliverableRow | null> {
    return runMaybe(
      this.db
        .select()
        .from(softwareProjectDeliverables)
        .where(
          and(
            eq(softwareProjectDeliverables.id, deliverableId),
            eq(softwareProjectDeliverables.projectId, projectId),
            isNull(softwareProjectDeliverables.archivedAt),
          ),
        )
        .limit(1),
      'buscar entrega do sistema por id',
    );
  }

  async nextPosition(projectId: number): Promise<number> {
    const [row] = await runQuery(
      this.db
        .select({
          next: sql<number>`coalesce(max(${softwareProjectDeliverables.position}), -1) + 1`,
        })
        .from(softwareProjectDeliverables)
        .where(
          and(
            eq(softwareProjectDeliverables.projectId, projectId),
            isNull(softwareProjectDeliverables.archivedAt),
          ),
        ),
      'calcular próxima ordem da entrega do sistema',
    );

    return Number(row?.next ?? 0);
  }

  async insert(
    data: SoftwareProjectDeliverableInsert,
  ): Promise<SoftwareProjectDeliverableRow> {
    return runOne(
      this.db.insert(softwareProjectDeliverables).values(data).returning(),
      'cadastrar entrega do sistema',
    );
  }

  async update(
    id: number,
    data: Partial<SoftwareProjectDeliverableInsert>,
  ): Promise<SoftwareProjectDeliverableRow> {
    return runOne(
      this.db
        .update(softwareProjectDeliverables)
        .set(data)
        .where(eq(softwareProjectDeliverables.id, id))
        .returning(),
      'atualizar entrega do sistema',
    );
  }

  async setArchived(id: number, archived: boolean, actorId: string | null): Promise<void> {
    await runQuery(
      this.db
        .update(softwareProjectDeliverables)
        .set(archiveValues(archived, actorId))
        .where(eq(softwareProjectDeliverables.id, id)),
      archived ? 'arquivar entrega do sistema' : 'desarquivar entrega do sistema',
    );
  }
}
