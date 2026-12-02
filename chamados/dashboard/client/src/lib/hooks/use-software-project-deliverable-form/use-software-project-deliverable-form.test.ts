import { describe, expect, it } from 'vitest';

import {
  deliverablePeopleFor,
  resolveInitialDeliverableValues,
} from './use-software-project-deliverable-form.svelte';

describe('useSoftwareProjectDeliverableFormModel helpers', () => {
  // feliz
  it('initializes new deliverables in progress and fills existing values on edit', () => {
    expect(resolveInitialDeliverableValues(null)).toEqual({
      title: '',
      description: '',
      status: 'in_progress',
      dueDate: '',
      ownerId: '',
    });

    expect(
      resolveInitialDeliverableValues({
        id: 5,
        title: 'Mapa em Clusters',
        description: 'Entrega principal',
        status: 'review',
        dueDate: '2026-12-10',
        ownerId: 'u-ana',
        ownerName: 'Ana Exemplo',
      }),
    ).toEqual({
      title: 'Mapa em Clusters',
      description: 'Entrega principal',
      status: 'review',
      dueDate: '2026-12-10',
      ownerId: 'u-ana',
    });
  });

  // triste
  it('keeps an existing deliverable owner in the picker even if they left the directory', () => {
    const people = deliverablePeopleFor([{ id: 'u-ana', name: 'Ana Exemplo', photo: null }], {
      id: 7,
      title: 'Marco antigo',
      description: null,
      status: 'done',
      dueDate: null,
      ownerId: 'u-antigo',
      ownerName: 'Bruno Antigo',
    });

    expect(people).toEqual([
      { id: 'u-ana', name: 'Ana Exemplo', photo: null },
      { id: 'u-antigo', name: 'Bruno Antigo', photo: null },
    ]);
  });
});
