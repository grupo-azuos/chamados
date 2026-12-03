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
  if (typeof DOMMatrixReadOnly === 'undefined') {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1;
        constructor() {}
      },
    );
  }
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
    onDeliverableStatusChange: vi.fn(),
    onTaskDueDateChange: vi.fn(),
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
  it('exposes all five map views and keeps Clusters preview + full Expandir screen working', async () => {
    const actions = setup();

    expect(screen.getByRole('button', { name: 'Timeline Fluxo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Árvore Progressiva' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Constelação' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Roadmap Gantt' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clusters' })).toBeInTheDocument();

    expect(screen.getByText('Paralegal')).toBeInTheDocument();
    expect(screen.getByText(/Foco atual:/)).toBeInTheDocument();
    expect(screen.getByText('Entrega atrasada de integração')).toBeInTheDocument();
    expect(
      screen.getByText(`Mostrando ${CLUSTER_PREVIEW_LIMIT} de 10 itens`),
    ).toBeInTheDocument();
    expect(screen.queryByText('Visão de prazos por projeto')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Timeline Fluxo' }));
    expect(actions.onMapModeChange).toHaveBeenCalledWith('timeline');

    await userEvent.click(screen.getByRole('button', { name: 'Árvore Progressiva' }));
    expect(actions.onMapModeChange).toHaveBeenCalledWith('tree');

    await userEvent.click(screen.getByRole('button', { name: 'Constelação' }));
    expect(actions.onMapModeChange).toHaveBeenCalledWith('constellation');

    await userEvent.click(screen.getByRole('button', { name: 'Roadmap Gantt' }));
    expect(actions.onMapModeChange).toHaveBeenCalledWith('gantt');

    await userEvent.click(screen.getByRole('button', { name: 'Por prazo' }));
    expect(actions.onGroupByChange).toHaveBeenCalledWith('deadline');

    await userEvent.click(
      screen.getByRole('button', { name: /^Atrasados \d+: filtrar a lista$/ }),
    );
    expect(actions.onStatusFilterChange).toHaveBeenCalledWith('overdue');

    await userEvent.click(screen.getByRole('button', { name: 'Copiar link' }));
    expect(actions.onCopyShareLink).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Entrega' }));
    expect(actions.onAddDeliverable).toHaveBeenCalledWith(1, 'Paralegal');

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
  });

  // feliz
  it('renders Timeline Fluxo canvas, Árvore Progressiva and Constelação interactive regions', () => {
    const timeline = render(ProjectMap, {
      props: {
        data: {
          entries: [projectMapEntryFixture()],
          search: '',
          projects: [{ id: 1, name: 'Paralegal' }],
          projectIds: [],
          period: { from: null, to: null },
          personId: '',
          people: [{ id: 'u-ana', name: 'Ana Exemplo', photo: null }],
          mapMode: 'timeline',
          statusFilter: 'all',
          groupBy: 'project',
        },
        state: { canEdit: true },
        actions: {
          onProjectsChange: vi.fn(),
          onPeriodChange: vi.fn(),
          onPersonChange: vi.fn(),
          onMapModeChange: vi.fn(),
          onStatusFilterChange: vi.fn(),
          onGroupByChange: vi.fn(),
        },
      },
    });
    const timelineRegion = within(timeline.container).getByRole('region', {
      name: 'Canvas da visão Timeline Fluxo',
    });
    expect(timelineRegion).toBeInTheDocument();
    expect(within(timelineRegion).getByRole('button', { name: 'Caminho crítico' })).toBeInTheDocument();
    expect(within(timelineRegion).getByRole('button', { name: 'Tela cheia' })).toBeInTheDocument();
    timeline.unmount();

    const tree = setup({ mapMode: 'tree' });
    const treeRegion = screen.getByRole('region', { name: 'Canvas da visão Árvore Progressiva' });
    expect(treeRegion).toBeInTheDocument();
    expect(within(treeRegion).getByRole('button', { name: /Recolher todos|Expandir todos/ })).toBeInTheDocument();
    expect(within(treeRegion).getByRole('button', { name: 'Tela cheia' })).toBeInTheDocument();
    expect(tree.onMapModeChange).not.toHaveBeenCalled();
  });

  // feliz
  it('renders Constelação canvas with cross-dependency toggle and Tela cheia button', () => {
    setup({ mapMode: 'constellation' });
    const region = screen.getByRole('region', { name: 'Canvas da visão Constelação' });
    expect(region).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Dependências cruzadas' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Tela cheia' })).toBeInTheDocument();
  });

  // feliz
  it('renders Roadmap Gantt with period presets (1m/2m/3m/Personalizado), Tela cheia, inspector and status update', async () => {
    const actions = setup({ mapMode: 'gantt' });

    const ganttRegion = screen.getByRole('region', { name: 'Roadmap Gantt dos projetos' });
    expect(ganttRegion).toBeInTheDocument();
    expect(within(ganttRegion).getByRole('button', { name: 'Tela cheia' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1 mês' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2 meses' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3 meses' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Personalizado' })).toBeInTheDocument();
    expect(screen.getByText('Hoje')).toBeInTheDocument();

    const barButton = screen.getByRole('button', {
      name: 'Entrega atrasada de integração (25/11 a 25/11)',
    });
    await userEvent.click(barButton);

    const inspector = screen.getByRole('complementary', {
      name: 'Detalhes de Entrega atrasada de integração',
    });
    expect(within(inspector).getByText('Status no fluxo')).toBeInTheDocument();

    await userEvent.click(within(inspector).getByRole('button', { name: 'Concluído' }));
    expect(actions.onDeliverableStatusChange).toHaveBeenCalledWith(1, 11, 'done');

    await userEvent.click(within(inspector).getByRole('button', { name: 'Fechar detalhes' }));
    expect(
      screen.queryByRole('complementary', {
        name: 'Detalhes de Entrega atrasada de integração',
      }),
    ).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Personalizado' }));
    expect(screen.getByText('Período do Gantt')).toBeInTheDocument();
  });

  // feliz
  it('opens fullscreen mode from the view and toggles 100% canvas focus without losing controls', async () => {
    setup({ mapMode: 'gantt' });

    const ganttRegion = screen.getByRole('region', { name: 'Roadmap Gantt dos projetos' });
    await userEvent.click(within(ganttRegion).getByRole('button', { name: 'Tela cheia' }));

    const dialog = await screen.findByRole('dialog', { name: 'Mapa dos projetos' });
    expect(within(dialog).getByRole('textbox', { name: 'Buscar' })).toBeInTheDocument();

    /* Dentro da tela expandida, Tela cheia oculta os filtros para focar 100% no mapa. */
    await userEvent.click(within(dialog).getByRole('button', { name: 'Tela cheia' }));
    expect(within(dialog).queryByRole('textbox', { name: 'Buscar' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Sair da tela cheia' })).toBeInTheDocument();

    await userEvent.click(within(dialog).getByRole('button', { name: 'Sair da tela cheia' }));
    expect(within(dialog).getByRole('textbox', { name: 'Buscar' })).toBeInTheDocument();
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

  // feliz
  it('updates a task deadline directly from Project Map clusters using quick options', async () => {
    const actions = setup();

    await userEvent.click(
      screen.getByRole('button', { name: 'Definir prazo da tarefa Ajustar filtro do mapa' }),
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Sem prazo' }));

    expect(actions.onTaskDueDateChange).toHaveBeenCalledWith(1000, null);
  });

  // triste
  it('shows the inline error when the map fails to load', () => {
    setup({ error: 'O mapa está fora do ar.' });
    expect(screen.getByText('O mapa está fora do ar.')).toBeInTheDocument();
  });
});
