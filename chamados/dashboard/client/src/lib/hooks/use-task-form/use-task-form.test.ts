import { beforeEach, describe, expect, it, vi } from 'vitest';

import { searchLinkOptionsPage } from './use-task-form.svelte';

vi.mock('$lib/api/software-projects.api', () => ({
  softwareProjectsApi: {
    list: vi.fn(),
    searchDeliverables: vi.fn(),
  },
}));

vi.mock('$lib/api/software-schedule.api', () => ({
  softwareScheduleApi: {
    options: vi.fn(),
  },
}));

vi.mock('$lib/api/tickets.api', () => ({
  ticketsApi: {
    list: vi.fn(),
  },
}));

const { softwareProjectsApi } = await import('$lib/api/software-projects.api');
const { softwareScheduleApi } = await import('$lib/api/software-schedule.api');
const { ticketsApi } = await import('$lib/api/tickets.api');

describe('searchLinkOptionsPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // feliz
  it('formats schedule events, projects and deliverables with explicit truncation flags', async () => {
    vi.mocked(softwareScheduleApi.options).mockResolvedValue({
      items: [
        {
          id: 7,
          projectId: 1,
          projectName: 'Paralegal',
          kind: 'appointment',
          title: 'Janela de deploy',
          date: '2026-12-10',
          startTime: '17:00',
        },
      ],
      hasMore: true,
    });
    vi.mocked(softwareProjectsApi.list).mockResolvedValue({
      items: [{ id: 2, name: 'admin-console' } as never],
      total: 25,
      page: 1,
      pageSize: 20,
    });
    vi.mocked(softwareProjectsApi.searchDeliverables).mockResolvedValue({
      items: [
        {
          id: 9,
          projectId: 2,
          projectName: 'admin-console',
          title: 'Revisão de convites',
          status: 'in_progress',
          dueDate: '2026-12-15',
        },
      ],
      hasMore: false,
    });

    const schedule = await searchLinkOptionsPage('schedule_event', '  deploy  ', 'sistema');
    expect(softwareScheduleApi.options).toHaveBeenCalledWith({ search: 'deploy' });
    expect(schedule).toEqual({
      options: [{ id: 7, label: '10/12/2026 · Janela de deploy (Paralegal)' }],
      hasMore: true,
    });

    const projects = await searchLinkOptionsPage('project', 'admin', 'sistema');
    expect(projects).toEqual({
      options: [{ id: 2, label: 'admin-console' }],
      hasMore: true,
    });

    const deliverables = await searchLinkOptionsPage('project_deliverable', 'convites', 'sistema');
    expect(deliverables).toEqual({
      options: [{ id: 9, label: 'admin-console · Revisão de convites · 15/12/2026' }],
      hasMore: false,
    });
  });

  // triste
  it('handles items without optional project or due date and empty ticket pages cleanly', async () => {
    vi.mocked(softwareScheduleApi.options).mockResolvedValue({
      items: [
        {
          id: 11,
          projectId: null,
          projectName: null,
          kind: 'record',
          title: 'Registro geral',
          date: '2026-12-03',
          startTime: '14:00',
        },
      ],
      hasMore: false,
    });
    vi.mocked(softwareProjectsApi.searchDeliverables).mockResolvedValue({
      items: [
        {
          id: 12,
          projectId: 1,
          projectName: 'Paralegal',
          title: 'Entrega sem prazo',
          status: 'planned',
          dueDate: null,
        },
      ],
      hasMore: false,
    });
    vi.mocked(ticketsApi.list).mockResolvedValue({
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    });

    expect(await searchLinkOptionsPage('schedule_event', '   ', 'sistema')).toEqual({
      options: [{ id: 11, label: '03/12/2026 · Registro geral' }],
      hasMore: false,
    });
    expect(await searchLinkOptionsPage('project_deliverable', '', 'sistema')).toEqual({
      options: [{ id: 12, label: 'Paralegal · Entrega sem prazo' }],
      hasMore: false,
    });
    expect(await searchLinkOptionsPage('ticket', 'nada', 'sistema')).toEqual({
      options: [],
      hasMore: false,
    });
  });
});
