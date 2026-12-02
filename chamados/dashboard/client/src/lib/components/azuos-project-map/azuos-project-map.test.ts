import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { projectMapEntryFixture } from '$lib/utils/project-map.fixture.test-support';
import {
  type ProjectMapGroupBy,
  type ProjectMapMode,
  type ProjectMapStatusFilter,
} from '$lib/utils/project-map.util';
import { CLUSTER_PREVIEW_LIMIT } from './azuos-project-map-clusters.svelte';
import ProjectMap from './azuos-project-map.svelte';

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
    canEdit: boolean;
    mapMode: ProjectMapMode;
    statusFilter: ProjectMapStatusFilter;
    groupBy: ProjectMapGroupBy;
  }> = {},
) {
  const actions = {
    onSearchChange: vi.fn(),
    onProjectsChange: vi.fn(),
    onPeriodChange: vi.fn(),
    onPersonChange: vi.fn(),
    onMapModeChange: vi.fn(),
    onStatusFilterChange: vi.fn(),
    onGroupByChange: vi.fn(),
    onCopyShareLink: vi.fn(),
    onAddDeliverable: vi.fn(),
    onEditDeliverable: vi.fn(),
  };
  render(ProjectMap, {
    props: {
      data: {
        entries: over.entries ?? [projectMapEntryFixture()],
        search: '',
        projects: [{ id: 1, name: 'Paralegal' }],
        projectIds: [],
        period: { from: null, to: null },
        personId: '',
        people: [{ id: 'u-ana', name: 'Ana Exemplo', photo: null }],
        mapMode: over.mapMode ?? 'clusters',
        statusFilter: over.statusFilter ?? 'all',
        groupBy: over.groupBy ?? 'project',
      },
      ui: { isCentral: over.isCentral ?? false },
      state: { error: over.error ?? null, canEdit: over.canEdit ?? true },
      actions,
    },
  });
  return actions;
}

describe('AzuosProjectMap', () => {
  // feliz
  it('limits cluster card preview and opens the full project view with search and deliverable editing on Expandir', async () => {
    const actions = setup();

    expect(screen.getByText('Paralegal')).toBeInTheDocument();
    expect(screen.getByText(/Foco atual:/)).toBeInTheDocument();
    expect(screen.getByText('Entrega atrasada de integração')).toBeInTheDocument();
    /* O card limita a prévia para não esticar vizinhos com espaço em branco. */
    expect(
      screen.getByText(`Mostrando ${CLUSTER_PREVIEW_LIMIT} de 10 itens`),
    ).toBeInTheDocument();
    expect(screen.queryByText('Visão de prazos por projeto')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Timeline Fluxo' }));
    expect(actions.onMapModeChange).toHaveBeenCalledWith('timeline');

    await userEvent.click(screen.getByRole('button', { name: 'Por prazo' }));
    expect(actions.onGroupByChange).toHaveBeenCalledWith('deadline');

    await userEvent.click(screen.getByRole('button', { name: 'Atrasados' }));
    expect(actions.onStatusFilterChange).toHaveBeenCalledWith('overdue');

    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(actions.onCopyShareLink).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Entrega' }));
    expect(actions.onAddDeliverable).toHaveBeenCalledWith(1, 'Paralegal');

    /* Expandir abre o projeto inteiro com todos os 10 itens, busca própria e edição de entregas. */
    await userEvent.click(screen.getByRole('button', { name: 'Expandir projeto (+5)' }));
    const expanded = await screen.findByRole('dialog', { name: 'Paralegal' });
    expect(within(expanded).getByText('Itens (10 de 10)')).toBeInTheDocument();
    expect(within(expanded).getByText('Visão de prazos por projeto')).toBeInTheDocument();

    await userEvent.click(
      within(expanded).getByRole('button', { name: 'Editar entrega Visão de prazos por projeto' }),
    );
    expect(actions.onEditDeliverable).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ title: 'Visão de prazos por projeto' }),
    );

    await userEvent.type(
      within(expanded).getByRole('textbox', { name: 'Filtrar itens' }),
      'termo-que-nao-existe',
    );
    expect(
      within(expanded).getByText('Nenhum item encontrado com este filtro.'),
    ).toBeInTheDocument();

    await userEvent.click(within(expanded).getByRole('button', { name: 'Fechar' }));
  });

  // feliz
  it('renders Timeline Fluxo columns and collapsible project swimlanes', async () => {
    setup({ mapMode: 'timeline' });

    expect(screen.getByText('Esta semana')).toBeInTheDocument();
    expect(screen.getByText('Próximas entregas')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Recolher raia Paralegal' }));
    expect(screen.getByRole('button', { name: 'Expandir raia Paralegal' })).toBeInTheDocument();
  });

  // feliz
  it('opens the filters popover and lets the user toggle displayed kinds', async () => {
    setup();

    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    expect(await screen.findByText('Todos os filtros')).toBeInTheDocument();
    expect(screen.getByText('Todos os projetos')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: /^Mostrar no mapa:/ }));
    const prs = await screen.findByRole('checkbox', { name: 'Pull requests' });
    expect(prs).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(prs);
    expect(await screen.findByRole('checkbox', { name: 'Pull requests' })).toHaveAttribute(
      'aria-checked',
      'false',
    );
  });

  // feliz
  it('hides project picker and share link in Central mode', () => {
    setup({ isCentral: true, canEdit: false });

    expect(screen.queryByRole('button', { name: 'Copiar link' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Entrega' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Responsável' })).toBeInTheDocument();
  });

  // triste
  it('shows empty state when there are no projects and error state when loading fails', () => {
    setup({ entries: [] });
    expect(screen.getByText('Nenhum projeto no mapa')).toBeInTheDocument();
  });

  // triste
  it('shows the inline error when the map fails to load', () => {
    setup({ error: 'O mapa está fora do ar.' });
    expect(screen.getByText('O mapa está fora do ar.')).toBeInTheDocument();
  });
});
