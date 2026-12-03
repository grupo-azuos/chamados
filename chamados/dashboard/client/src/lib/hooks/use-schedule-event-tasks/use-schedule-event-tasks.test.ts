import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { taskFixture } from '$lib/utils/task-fixture.test-support';
import Harness from './use-schedule-event-tasks-harness.test.svelte';
import {
  diffSelectedTaskIds,
  mergeScheduleTaskOptions,
  type ScheduleEventTasksModel,
  toScheduleEventTaskSummary,
} from './use-schedule-event-tasks.svelte';

vi.mock('$lib/api/tasks.api', () => ({
  tasksApi: {
    list: vi.fn(),
    addLinks: vi.fn(),
    removeLink: vi.fn(),
  },
}));

const { tasksApi } = await import('$lib/api/tasks.api');

function mountModel(eventId: number | null): ScheduleEventTasksModel {
  let model!: ScheduleEventTasksModel;
  render(Harness, {
    props: { eventId, onReady: (ready: ScheduleEventTasksModel) => (model = ready) },
  });

  return model;
}

describe('use-schedule-event-tasks helpers', () => {
  // feliz
  it('extracts the schedule_event link id, merges options without duplicates and diffs selection changes', () => {
    const summary = toScheduleEventTaskSummary(
      {
        id: 51,
        title: 'Publicar pacote no portal',
        status: 'open',
        links: [
          { id: 8, kind: 'ticket', targetId: 12, label: 'CH-0012', source: 'task' },
          { id: 19, kind: 'schedule_event', targetId: 7, label: 'Janela de deploy', source: 'task' },
        ],
      },
      7,
    );

    expect(summary).toEqual({
      id: 51,
      title: 'Publicar pacote no portal',
      status: 'open',
      linkId: 19,
    });

    const other = { id: 52, title: 'Validar backup', status: 'open' as const, linkId: null };
    expect(mergeScheduleTaskOptions([other], [summary]).map((item) => item.id)).toEqual([51, 52]);
    expect(diffSelectedTaskIds([summary], ['52'])).toEqual({
      toLink: [52],
      toUnlink: [summary],
    });
  });

  // triste
  it('returns null linkId when creating a new event or when no matching link exists', () => {
    const task = {
      id: 60,
      title: 'Sem vínculo ainda',
      status: 'open' as const,
      links: [
        {
          id: 19,
          kind: 'schedule_event' as const,
          targetId: 99,
          label: 'Outro',
          source: 'task' as const,
        },
      ],
    };

    expect(toScheduleEventTaskSummary(task, null).linkId).toBeNull();
    expect(toScheduleEventTaskSummary(task, 7).linkId).toBeNull();
  });
});

describe('useScheduleEventTasksModel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  // feliz
  it('keeps draft selections during creation and flushes links after the schedule event is saved', async () => {
    const first = taskFixture({ id: 51, area: 'sistema', title: 'Validar deploy' });
    const second = taskFixture({ id: 52, area: 'sistema', title: 'Atualizar notas' });
    vi.mocked(tasksApi.list).mockResolvedValue({
      items: [first, second],
      total: 250,
      page: 1,
      pageSize: 200,
      alerts: { overdue: 0, dueSoon: 0 },
    });
    vi.mocked(tasksApi.addLinks).mockResolvedValue(first);

    const model = mountModel(null);
    await waitFor(() => expect(model.data.available).toHaveLength(2));
    expect(model.data.hasMoreAvailable).toBe(true);

    model.actions.onSelectionChange(['51']);
    expect(model.data.linked.map((task) => task.id)).toEqual([51]);
    expect(tasksApi.addLinks).not.toHaveBeenCalled();

    await model.actions.onFlushPending(77);
    expect(tasksApi.addLinks).toHaveBeenCalledWith(51, {
      links: [{ kind: 'schedule_event', targetId: 77 }],
    });
    expect(model.data.linked).toEqual([]);
  });

  // feliz
  it('links and unlinks immediately when editing an existing schedule event', async () => {
    const linkedTask = taskFixture({
      id: 51,
      area: 'sistema',
      title: 'Validar deploy',
      links: [{ id: 19, kind: 'schedule_event', targetId: 7, label: 'Deploy', source: 'task' }],
    });
    const extraTask = taskFixture({ id: 52, area: 'sistema', title: 'Revisar logs' });
    vi.mocked(tasksApi.list).mockImplementation(async (query) => ({
      items: query.linkKind === 'schedule_event' ? [linkedTask] : [linkedTask, extraTask],
      total: query.linkKind === 'schedule_event' ? 1 : 2,
      page: 1,
      pageSize: 200,
      alerts: { overdue: 0, dueSoon: 0 },
    }));
    vi.mocked(tasksApi.addLinks).mockResolvedValue(extraTask);
    vi.mocked(tasksApi.removeLink).mockResolvedValue(linkedTask);

    const model = mountModel(7);
    await waitFor(() => expect(model.data.linked).toHaveLength(1));

    model.actions.onSelectionChange(['51', '52']);
    await waitFor(() =>
      expect(tasksApi.addLinks).toHaveBeenCalledWith(52, {
        links: [{ kind: 'schedule_event', targetId: 7 }],
      }),
    );

    model.actions.onUnlink(model.data.linked[0]!);
    await waitFor(() => expect(tasksApi.removeLink).toHaveBeenCalledWith(51, 19));
  });

  // triste
  it('surfaces linking failures through state.error without hiding the problem', async () => {
    const availableTask = taskFixture({ id: 52, area: 'sistema', title: 'Revisar logs' });
    vi.mocked(tasksApi.list).mockImplementation(async (query) => ({
      items: query.linkKind === 'schedule_event' ? [] : [availableTask],
      total: query.linkKind === 'schedule_event' ? 0 : 1,
      page: 1,
      pageSize: 200,
      alerts: { overdue: 0, dueSoon: 0 },
    }));
    vi.mocked(tasksApi.addLinks).mockRejectedValue(new ApiError(403, 'Sem permissão para vincular.'));

    const model = mountModel(7);
    await waitFor(() => expect(model.data.available).toHaveLength(1));

    model.actions.onSelectionChange(['52']);
    await waitFor(() => expect(model.state.error).toBe('Sem permissão para vincular.'));
  });
});
