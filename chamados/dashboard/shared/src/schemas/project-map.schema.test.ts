import { describe, expect, it } from 'vitest';

import { projectMapEntrySchema, projectMapQuerySchema } from './project-map.schema';

describe('project map query', () => {
  // feliz
  it('reads the chosen systems, or none for all of them', () => {
    expect(projectMapQuerySchema.parse({ ids: '3,7' })).toEqual({ ids: [3, 7] });
    expect(projectMapQuerySchema.parse({})).toEqual({});
  });

  // feliz
  it('parses a fast map entry with deliverables, schedule and defaulted empty git arrays', () => {
    const parsed = projectMapEntrySchema.parse({
      project: {
        id: 1,
        name: 'Portal',
        repositoryUrl: 'https://github.com/acme/portal',
        status: 'active',
        color: 'blue',
        targetDate: '2026-12-20',
        currentFocus: 'Painel de prazos',
      },
      deliverables: [
        {
          id: 5,
          title: 'Clusters rápidos',
          description: null,
          status: 'in_progress',
          dueDate: '2026-12-10',
          ownerId: 'u-1',
          ownerName: 'Ana Exemplo',
          position: 0,
        },
      ],
      events: [],
      hiddenEvents: 0,
      tickets: [],
      tasks: [],
      schedule: [],
    });

    expect(parsed.deliverables).toHaveLength(1);
    expect(parsed.commits).toEqual([]);
    expect(parsed.branches).toEqual([]);
  });

  // triste
  it('refuses a list that is not of ids', () => {
    expect(projectMapQuerySchema.safeParse({ ids: '3,x' }).success).toBe(false);
  });
});
