import { type TaskLinkKind } from '@template/shared/domain/task-flow.util';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { TEST_NOW, taskFixture } from '$lib/utils/task-fixture.test-support';
import { mapPeopleOf } from '$lib/utils/task-map.util';

import TaskMap from './azuos-task-map.svelte';

/* O Svelte Flow mede a área com `ResizeObserver` e o MiniMap usa `DOMMatrixReadOnly`. */
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  if (typeof DOMMatrixReadOnly === 'undefined') {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1;
      },
    );
  }
});

function setup(
  over: {
    peopleIds?: string[];
    positions?: Record<string, { x: number; y: number }>;
    kinds?: readonly TaskLinkKind[];
  } = {},
) {
  const actions = { onPeopleChange: vi.fn(), onIslandMove: vi.fn(), onResetLayout: vi.fn() };
  const tasks = [
    taskFixture({
      id: 1,
      links: [
        { id: 1, kind: 'computer', targetId: 3, label: 'Computador 03', source: 'task' as const },
      ],
    }),
    taskFixture({
      id: 2,
      title: 'De outra pessoa',
      owner: { id: 'bia', name: 'Bia', avatarUrl: null },
    }),
  ];
  render(TaskMap, {
    props: {
      data: {
        tasks,
        people: [],
        peopleIds: over.peopleIds ?? ['person-ana'],
        positions: over.positions ?? {},
        now: TEST_NOW,
        kinds: over.kinds,
      },
      actions,
    },
  });
  return actions;
}

describe('AzuosTaskMap', () => {
  // feliz
  it('shows only the islands of the chosen people, with "Mostrar" and the reset', async () => {
    const actions = setup({ positions: { '1': { x: 0, y: 0 } } });

    /* O que entra no mapa é o select de marcar, com tudo marcado ao abrir. */
    await userEvent.click(screen.getByRole('button', { name: /^Mostrar no mapa:/ }));
    const computers = await screen.findByRole('checkbox', { name: 'Computadores' });
    expect(computers).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(computers);
    expect(await screen.findByRole('checkbox', { name: 'Computadores' })).toHaveAttribute('aria-checked', 'false');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Arrumar de novo' }));
    expect(actions.onResetLayout).toHaveBeenCalled();
  });

  // triste
  it('says nothing is on the map when the chosen person has no task', () => {
    setup({ peopleIds: ['ninguem'] });

    expect(screen.getByText('Nenhuma tarefa no mapa')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Arrumar de novo' })).toBeDisabled();
  });

  // feliz
  it('offers the people of the tasks, even those without access', () => {
    const people = mapPeopleOf(
      [taskFixture({ owner: { id: 'bia', name: 'Bia', avatarUrl: null }, people: [] })],
      [{ id: 'ana', name: 'Ana', photo: null }],
    );

    expect(people.map((person) => person.name)).toEqual(['Ana', 'Bia']);
  });

  // feliz
  it('exposes the standardized map controls (zoom, fit, summary and one-click fullscreen)', async () => {
    setup();

    const region = screen.getByRole('region', { name: 'Mapa dos vínculos das tarefas' });
    expect(within(region).getByRole('button', { name: 'Aproximar' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Afastar' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Ver tudo' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Enquadrar' })).toBeInTheDocument();
    expect(within(region).getByText('1 tarefa · 1 vínculo')).toBeInTheDocument();

    await userEvent.click(within(region).getByRole('button', { name: 'Tela cheia' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mapa dos vínculos' });
    expect(within(dialog).getByRole('button', { name: 'Arrumar de novo' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sair da tela cheia' })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Sair da tela cheia' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Mapa dos vínculos' })).not.toBeInTheDocument();
    });
  });

  // triste
  it('hides the link kind filter selector when only one kind is available', () => {
    setup({ kinds: ['ticket'], positions: { '1': { x: 0, y: 0 } } });

    /* Um tipo só: não há o que escolher, e o select some. */
    expect(screen.queryByRole('button', { name: /^Mostrar no mapa:/ })).not.toBeInTheDocument();
  });

  // feliz
  it('offers schedule, projects and deliverables inside the map kind selector for the system module', async () => {
    setup({
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
      positions: { '1': { x: 0, y: 0 } },
    });

    await userEvent.click(screen.getByRole('button', { name: /^Mostrar no mapa:/ }));
    expect(await screen.findByRole('checkbox', { name: 'Cronograma' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Projetos' })).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Entregas' })).toBeInTheDocument();
  });
});
