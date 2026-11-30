import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { projectMapEntryFixture } from '$lib/utils/project-map.fixture.test-support';
import ProjectMap from './azuos-project-map.svelte';

/* O Svelte Flow mede a área com `ResizeObserver`, que o jsdom não tem. */
beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

function setup(
  over: Partial<{
    entries: ReturnType<typeof projectMapEntryFixture>[];
    error: string | null;
    isCentral: boolean;
  }> = {},
) {
  const actions = {
    onProjectsChange: vi.fn(),
    onIslandMove: vi.fn(),
    onResetLayout: vi.fn(),
    onPeriodChange: vi.fn(),
    onPersonChange: vi.fn(),
    onOnlyMergesChange: vi.fn(),
  };
  render(ProjectMap, {
    props: {
      data: {
        entries: over.entries ?? [projectMapEntryFixture()],
        projects: [{ id: 1, name: 'Paralegal' }],
        projectIds: [],
        positions: { '1': { x: 0, y: 0 } },
        period: { from: null, to: null },
        personId: '',
        people: [{ id: 'u-1', name: 'Ana Souza', photo: null }],
        personLogin: null,
        onlyMerges: false,
      },
      ui: { isCentral: over.isCentral ?? false },
      state: { error: over.error ?? null },
      actions,
    },
  });
  return actions;
}

describe('AzuosProjectMap', () => {
  // feliz
  it('offers the projects, the kinds to show and the reset', async () => {
    const actions = setup();

    expect(screen.queryByText('Todos os projetos')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(await screen.findByText('Todos os filtros')).toBeInTheDocument();
    expect(screen.getByText('Todos os projetos')).toBeInTheDocument();
    /* O que entra no mapa é o select de marcar, com tudo marcado ao abrir. */
    await userEvent.click(screen.getByRole('button', { name: /^Mostrar no mapa:/ }));
    const prs = await screen.findByRole('checkbox', { name: 'Pull requests' });
    expect(prs).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(prs);
    expect(await screen.findByRole('checkbox', { name: 'Pull requests' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Arrumar de novo' }));
    expect(actions.onResetLayout).toHaveBeenCalled();
    expect(screen.getByRole('combobox', { name: 'Responsável' })).toBeInTheDocument();
    const panelTrigger = screen.getByRole('button', { name: /Filtros/ });
    if (panelTrigger.getAttribute('aria-expanded') !== 'true') await userEvent.click(panelTrigger);
    expect(await screen.findByText('Período')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('combobox', { name: 'Commits no mapa' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Só merges e branches' }));
    expect(actions.onOnlyMergesChange).toHaveBeenCalledWith(true);
  });

  // triste
  it('says when there is no project and when the map failed', () => {
    setup({ entries: [] });
    expect(screen.getByText('Nenhum projeto no mapa')).toBeInTheDocument();
  });

  // triste
  it('shows the error of the map', () => {
    setup({ error: 'O mapa está fora do ar.' });
    expect(screen.getByText('O mapa está fora do ar.')).toBeInTheDocument();
  });

  // feliz
  it('in the Central, has no project picker: it is the map of one system', () => {
    setup({ isCentral: true });

    expect(screen.queryByText('Todos os projetos')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Responsável' })).toBeInTheDocument();
  });
});
