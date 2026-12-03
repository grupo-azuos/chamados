import { describe, expect, it } from 'vitest';

import { projectMapEntryFixture } from './project-map.fixture.test-support';
import {
  buildProjectMapShareUrl,
  buildProjectMapView,
  formatDeadlineLabel,
  parseProjectMapShareParams,
  PROJECT_MAP_KINDS,
} from './project-map.util';

const TODAY = '2026-12-01';

describe('buildProjectMapView', () => {
  // feliz
  it('builds clusters, deadline buckets and cross-item relationships without commit bloat', () => {
    const entry = projectMapEntryFixture(1, 'Paralegal');
    const view = buildProjectMapView([entry], {
      kinds: PROJECT_MAP_KINDS,
      status: 'all',
      todayIso: TODAY,
    });

    expect(view.clusters).toHaveLength(1);
    const cluster = view.clusters[0]!;
    expect(cluster.project.name).toBe('Paralegal');
    expect(cluster.overdueCount).toBe(1);
    expect(cluster.blockedCount).toBe(1);
    expect(cluster.done).toBe(2);
    expect(cluster.total).toBe(10);
    expect(cluster.percentage).toBe(20);

    /* Chamado ↔ Tarefa, Chamado ↔ Issue #12 e PR #13 ↔ Issue #12 ficam ligados para o hover. */
    const ticket = cluster.items.find((item) => item.kind === 'ticket')!;
    const task = cluster.items.find((item) => item.kind === 'task')!;
    const issue = cluster.items.find((item) => item.kind === 'issue')!;
    const pr = cluster.items.find((item) => item.kind === 'pr')!;

    expect(ticket.relatedKeys).toEqual(expect.arrayContaining([task.key, issue.key]));
    expect(task.relatedKeys).toContain(ticket.key);
    expect(pr.relatedKeys).toContain(issue.key);
    expect(issue.relatedKeys).toContain(pr.key);

    /* A entrega atrasada vai na coluna Atrasados; tarefa e entrega de 03/12 em Esta semana. */
    expect(view.itemsByProjectAndBucket[1]!.overdue.map((item) => item.title)).toContain(
      'Entrega atrasada de integração',
    );
    expect(view.itemsByProjectAndBucket[1]!.this_week.map((item) => item.title)).toEqual(
      expect.arrayContaining([
        'Visão de prazos por projeto',
        'Ajustar filtro do mapa',
        'Janela de publicação v2.4',
      ]),
    );
  });

  // feliz
  it('filters by status, urgent-only flag and strips internal panel links in Central mode', () => {
    const entry = projectMapEntryFixture(1, 'Paralegal');

    const overdueOnly = buildProjectMapView([entry], {
      kinds: PROJECT_MAP_KINDS,
      status: 'overdue',
      todayIso: TODAY,
    });
    expect(overdueOnly.summary.visible).toBe(1);
    expect(overdueOnly.clusters[0]!.items[0]!.deadlineLabel).toBe('Atrasado 6d');

    const central = buildProjectMapView([entry], {
      kinds: ['tickets', 'tasks', 'prs'],
      status: 'all',
      isCentral: true,
      todayIso: TODAY,
    });
    const items = central.clusters[0]!.items;
    expect(items.find((item) => item.kind === 'ticket')?.href).toBeNull();
    expect(items.find((item) => item.kind === 'task')?.href).toBeNull();
    expect(items.find((item) => item.kind === 'pr')?.href).toBe('https://github.com/org/x/11');

    const urgent = buildProjectMapView([entry], {
      kinds: PROJECT_MAP_KINDS,
      status: 'all',
      urgentOnly: true,
      todayIso: TODAY,
    });
    expect(urgent.clusters[0]!.items.every((item) => item.status !== 'done')).toBe(true);
    expect(urgent.clusters[0]!.items.some((item) => item.status === 'blocked')).toBe(true);
  });

  // triste
  it('returns empty clusters and zero counters when no kinds or entries are provided', () => {
    const empty = buildProjectMapView([], {
      kinds: PROJECT_MAP_KINDS,
      status: 'all',
      todayIso: TODAY,
    });
    expect(empty.clusters).toEqual([]);
    expect(empty.summary.total).toBe(0);

    const noKinds = buildProjectMapView([projectMapEntryFixture()], {
      kinds: [],
      status: 'all',
      todayIso: TODAY,
    });
    expect(noKinds.clusters[0]!.items).toEqual([]);
    expect(noKinds.clusters[0]!.percentage).toBe(0);
  });

  // feliz
  it('connects manual tasks directly linked to deliverables and schedule events in the project map', () => {
    const base = projectMapEntryFixture(1, 'Paralegal');
    const deliverableId = base.deliverables![0]!.id;
    const scheduleId = base.schedule![0]!.id;
    const entry = {
      ...base,
      tasks: [
        ...base.tasks,
        {
          id: 99,
          title: 'Preparar entrega da sprint',
          status: 'open' as const,
          ticketId: null,
          startDate: '2026-12-01',
          dueDate: '2026-12-03',
          ownerId: 'u-ana',
          ownerName: 'Ana Exemplo',
          stageLabel: null,
          deliverableIds: [deliverableId],
          scheduleEventIds: [scheduleId],
        },
      ],
    };

    const view = buildProjectMapView([entry], {
      kinds: PROJECT_MAP_KINDS,
      status: 'all',
      todayIso: TODAY,
    });
    const items = view.clusters[0]!.items;
    const task = items.find((item) => item.taskId === 99)!;
    const deliverable = items.find((item) => item.key === `p:1:deliverable:${deliverableId}`)!;
    const schedule = items.find((item) => item.key === `p:1:schedule:${scheduleId}`)!;

    expect(task.relatedKeys).toEqual(expect.arrayContaining([deliverable.key, schedule.key]));
    expect(deliverable.relatedKeys).toContain(task.key);
    expect(schedule.relatedKeys).toContain(task.key);
  });
});

describe('formatDeadlineLabel', () => {
  // feliz
  it('formats overdue, today, tomorrow and near deadlines clearly in pt-BR', () => {
    expect(formatDeadlineLabel('2026-11-29', 'overdue', TODAY)).toBe('Atrasado 2d');
    expect(formatDeadlineLabel('2026-12-01', 'today', TODAY)).toBe('Hoje');
    expect(formatDeadlineLabel('2026-12-02', 'soon', TODAY)).toBe('Amanhã');
    expect(formatDeadlineLabel('2026-12-05', 'soon', TODAY)).toBe('Em 4d · 05/12');
    expect(formatDeadlineLabel('2026-12-20', 'upcoming', TODAY)).toBe('20/12');
  });

  // triste
  it('returns null when there is no due date', () => {
    expect(formatDeadlineLabel(null, 'none', TODAY)).toBeNull();
  });
});

describe('project map share URL', () => {
  // feliz
  it('encodes active filters into a shareable manager URL and parses them back cleanly', () => {
    const url = buildProjectMapShareUrl('https://chamados.azuos.local/system/projects', {
      mapMode: 'timeline',
      statusFilter: 'overdue',
      groupBy: 'deadline',
      projectIds: ['1', '3'],
      personId: 'u-ana',
      from: '2026-11-01',
      to: '2026-12-31',
      search: 'paralegal',
    });

    const parsed = parseProjectMapShareParams(new URL(url).searchParams);
    expect(parsed).toEqual({
      hasShareParams: true,
      view: 'map',
      mapMode: 'timeline',
      statusFilter: 'overdue',
      groupBy: 'deadline',
      projectIds: ['1', '3'],
      personId: 'u-ana',
      from: '2026-11-01',
      to: '2026-12-31',
      search: 'paralegal',
    });
  });

  // triste
  it('ignores malformed share parameters without failing', () => {
    const parsed = parseProjectMapShareParams(
      new URLSearchParams('mapMode=invalid&status=xyz&projects=abc,2&from=01/12/2026'),
    );
    expect(parsed).toEqual({
      hasShareParams: true,
      projectIds: ['2'],
    });
    expect(parseProjectMapShareParams(new URLSearchParams(''))).toEqual({ hasShareParams: false });
  });
});
