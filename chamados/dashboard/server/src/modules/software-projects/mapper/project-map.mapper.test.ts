import { PROJECT_MAP_CLOSED_PER_TYPE } from '@template/shared/schemas/project-map.schema';
import { describe, expect, it } from 'vitest';

import { type SoftwareProjectRow } from '../../../lib/db/schema/software-projects.schema';
import { type SoftwareTimelineEventRow } from '../../../lib/db/schema/software-timeline-events.schema';
import { toProjectMap } from './project-map.mapper';

const project = {
  id: 1,
  name: 'Paralegal',
  repositoryUrl: 'grupo-azuos/paralegal',
  status: 'active',
} as SoftwareProjectRow;

const event = (id: number, over: Partial<SoftwareTimelineEventRow> = {}) =>
  ({
    id,
    projectId: 1,
    type: 'pr',
    externalId: `#${id}`,
    title: `PR ${id}`,
    status: 'merged',
    url: null,
    author: 'vini',
    authorName: 'Vinícius',
    eventDate: new Date('2026-11-20T10:00:00Z'),
    ...over,
  }) as SoftwareTimelineEventRow;

describe('project map mapper', () => {
  // feliz
  it('brings the events, the tickets with their issue and the tasks of those tickets', () => {
    const [entry] = toProjectMap({
      projects: [project],
      events: [event(1, { type: 'issue', status: 'open' })],
      tickets: [
        { id: 9, projectId: 1, status: 'open', description: 'Cache', githubIssueNumber: 1 },
      ],
      tasks: [
        { id: 4, title: 'Cache', status: 'open', ticketId: 9 },
        { id: 5, title: 'De outro', status: 'open', ticketId: 99 },
      ],
    });

    expect(entry).toMatchObject({
      project: { id: 1, name: 'Paralegal' },
      events: [{ id: 1, type: 'issue', author: 'Vinícius' }],
      hiddenEvents: 0,
      tickets: [{ id: 9, isClosed: false, githubIssueNumber: 1 }],
      tasks: [{ id: 4 }],
    });
  });

  // triste
  it('keeps every open event but only the most recent closed ones of each type', () => {
    const closed = Array.from({ length: PROJECT_MAP_CLOSED_PER_TYPE + 3 }, (_, index) =>
      event(index + 10),
    );
    const [entry] = toProjectMap({
      projects: [project],
      events: [event(1, { status: 'open' }), ...closed, event(99, { type: 'merge' })],
      tickets: [],
      tasks: [],
    });

    expect(entry!.events).toHaveLength(1 + PROJECT_MAP_CLOSED_PER_TYPE + 1);
    expect(entry!.hiddenEvents).toBe(3);
    expect(toProjectMap({ projects: [], events: [], tickets: [], tasks: [] })).toEqual([]);
  });

  // feliz
  it('includes deliverables, schedule, task deadlines and owner names without git commits', () => {
    const [entry] = toProjectMap({
      projects: [
        {
          ...project,
          color: 'blue',
          responsibleId: 'u-ana',
          responsibleName: 'Ana Exemplo',
          targetDate: '2026-12-20',
          currentFocus: 'Painel de prazos',
        } as SoftwareProjectRow,
      ],
      deliverables: [
        {
          id: 10,
          projectId: 1,
          title: 'Clusters rápidos',
          description: 'Visão para gestão',
          status: 'in_progress',
          dueDate: '2026-12-08',
          ownerId: 'u-ana',
          ownerName: 'Ana Exemplo',
          position: 0,
          createdAt: new Date('2026-12-01T10:00:00Z'),
          createdBy: 'ana@empresa.com',
          updatedAt: null,
          updatedBy: null,
          archivedAt: null,
          archivedBy: null,
        },
      ],
      events: [],
      tickets: [
        {
          id: 9,
          projectId: 1,
          status: 'in_progress',
          priority: 'high',
          requesterName: 'Bruno Teste',
          assigneeId: 'u-ana',
          assignee: 'Ana Exemplo',
          description: 'Ajustar relatório',
          githubIssueNumber: null,
          createdAt: new Date('2026-12-01T08:00:00Z'),
        },
      ],
      tasks: [
        {
          id: 4,
          title: 'Gerar PDF',
          status: 'open',
          ticketId: 9,
          startDate: '2026-12-01',
          dueDate: '2026-12-05',
          ownerId: 'u-ana',
          stageLabel: 'Em revisão',
          progress: { done: 2, total: 3 },
        },
      ],
      schedule: [
        {
          id: 7,
          projectId: 1,
          kind: 'appointment',
          title: 'Validação com gestor',
          category: 'review',
          color: 'blue',
          date: '2026-12-04',
          startTime: '10:00',
          endTime: '11:00',
          note: null,
          createdAt: new Date('2026-12-01T08:00:00Z'),
          createdBy: 'ana@empresa.com',
          createdById: 'u-ana',
          createdByName: 'Ana Exemplo',
          updatedAt: null,
          updatedBy: null,
          archivedAt: null,
          archivedBy: null,
        },
      ],
      ownerNames: new Map([['u-ana', 'Ana Exemplo']]),
    });

    expect(entry).toMatchObject({
      project: { targetDate: '2026-12-20', currentFocus: 'Painel de prazos' },
      deliverables: [{ id: 10, title: 'Clusters rápidos', status: 'in_progress', dueDate: '2026-12-08' }],
      tasks: [{ id: 4, dueDate: '2026-12-05', ownerName: 'Ana Exemplo', stageLabel: 'Em revisão' }],
      schedule: [{ id: 7, title: 'Validação com gestor', date: '2026-12-04' }],
      commits: [],
      branches: [],
      tags: [],
    });
  });

  // feliz
  it('includes manual Sistema tasks linked directly to project, deliverable or schedule event', () => {
    const [entry] = toProjectMap({
      projects: [project],
      deliverables: [
        {
          id: 10,
          projectId: 1,
          title: 'Sprint de vínculos',
          description: null,
          status: 'in_progress',
          dueDate: '2026-12-10',
          ownerId: null,
          ownerName: null,
          position: 0,
          createdAt: new Date('2026-12-01T10:00:00Z'),
          createdBy: 'ana@empresa.com',
          updatedAt: null,
          updatedBy: null,
          archivedAt: null,
          archivedBy: null,
        },
      ],
      events: [],
      tickets: [],
      tasks: [
        {
          id: 55,
          title: 'Preparar deploy da sprint',
          status: 'open',
          ticketId: null,
          linkedProjectIds: [1],
          deliverableIds: [10, 999],
          scheduleEventIds: [7],
        },
      ],
      schedule: [
        {
          id: 7,
          projectId: 1,
          kind: 'appointment',
          title: 'Janela de deploy',
          category: 'deploy',
          color: 'blue',
          date: '2026-12-10',
          startTime: '17:00',
          endTime: '18:00',
          note: null,
          createdAt: new Date('2026-12-01T08:00:00Z'),
          createdBy: 'ana@empresa.com',
          createdById: 'u-ana',
          createdByName: 'Ana Exemplo',
          updatedAt: null,
          updatedBy: null,
          archivedAt: null,
          archivedBy: null,
        },
      ],
    });

    expect(entry?.tasks).toEqual([
      expect.objectContaining({
        id: 55,
        deliverableIds: [10],
        scheduleEventIds: [7],
      }),
    ]);
  });
});
