import { describe, expect, it } from 'vitest';

import {
  filterAvailableScheduleTasks,
  toScheduleEventTaskSummary,
} from './use-schedule-event-tasks.svelte';

describe('use-schedule-event-tasks helpers', () => {
  // feliz
  it('extracts the schedule_event link id and excludes already linked tasks from search results', () => {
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

    const available = filterAvailableScheduleTasks(
      [
        summary,
        { id: 52, title: 'Validar backup', status: 'open', linkId: null },
      ],
      [summary],
    );
    expect(available.map((item) => item.id)).toEqual([52]);
  });

  // triste
  it('returns null linkId when creating a new event or when no matching link exists', () => {
    const task = {
      id: 60,
      title: 'Sem vínculo ainda',
      status: 'open' as const,
      links: [{ id: 19, kind: 'schedule_event' as const, targetId: 99, label: 'Outro', source: 'task' as const }],
    };

    expect(toScheduleEventTaskSummary(task, null).linkId).toBeNull();
    expect(toScheduleEventTaskSummary(task, 7).linkId).toBeNull();
  });
});
