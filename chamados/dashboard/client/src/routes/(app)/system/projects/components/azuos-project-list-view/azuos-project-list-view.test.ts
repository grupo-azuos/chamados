import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { createRawSnippet } from 'svelte';
import { describe, expect, it, vi } from 'vitest';

import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import ProjectListView, {
  type AzuosProjectListViewProps,
  projectPanelFields,
  projectResponsibleField,
} from './azuos-project-list-view.svelte';

/* Dados inventados. */
const project: SoftwareProject = {
  id: 1,
  name: 'Portal de exemplo',
  description: 'Sistema central de chamados',
  repositoryUrl: 'exemplo/portal',
  githubRepoOwner: 'exemplo',
  githubRepoName: 'portal',
  responsibleId: null,
  responsibleName: null,
  status: 'active',
  color: 'blue',
  openTicketsCount: 3,
  pullRequestsCount: 7,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: null,
  archive: null,
};

const map = createRawSnippet(() => ({ render: () => '<div>Mapa dos sistemas</div>' }));

function renderView(
  over: {
    items?: SoftwareProject[];
    layout?: 'card' | 'table';
    view?: 'cards' | 'map';
    deleting?: SoftwareProject | null;
    state?: Partial<AzuosProjectListViewProps['state']>;
  } = {},
) {
  const items = over.items ?? [project];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onRegister: vi.fn(),
    onEdit: vi.fn(),
    onViewTimeline: vi.fn(),
    onAskDelete: vi.fn(),
    onCancelDelete: vi.fn(),
    onConfirmDelete: vi.fn(),
    onSyncGithub: vi.fn(),
    onSyncAllGithub: vi.fn(),
    onViewChange: vi.fn(),
  };
  render(ProjectListView, {
    props: {
      data: {
        items,
        visibleItems: items,
        responsibles: [],
        view: over.view ?? 'cards',
        listView: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', items.length),
          cardCounts: { all: 1, 'with-tickets': 1 },
          indicatorCounts: { 'with-prs': 1, unowned: 1, 'without-github': 0 },
        }),
        deleting: over.deleting ?? null,
      },
      state: {
        ...SETTLED_DATA_VIEW,
        canEdit: true,
        canSync: true,
        canSyncAll: true,
        isDeleting: false,
        isSyncing: false,
        deleteError: null,
        syncMessage: null,
        ...over.state,
      },
      actions,
      map,
    },
  });

  return actions;
}

describe('AzuosProjectListView', () => {
  // feliz
  it('shows the systems in cards without fixed status categories', async () => {
    const actions = renderView();

    expect(screen.getByText('Portal de exemplo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Sistemas 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('all');
  });

  // feliz
  it('opens the system from the card and syncs from its menu', async () => {
    const actions = renderView();

    await userEvent.click(screen.getByRole('button', { name: /Ver sistema Portal de exemplo/ }));
    expect(actions.onViewTimeline).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: 'Ações de Portal de exemplo' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Sincronizar' }));
    expect(actions.onSyncGithub).toHaveBeenCalledWith(1);
  });

  // feliz
  it('registers and syncs every system from the header', async () => {
    const actions = renderView();

    await userEvent.click(screen.getByRole('button', { name: 'Novo sistema' }));
    expect(actions.onRegister).toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Sincronizar todos' }));
    expect(actions.onSyncAllGithub).toHaveBeenCalled();
  });

  // feliz
  it('offers the responsible with the photo beside the search, and the date in the panel', () => {
    expect(projectResponsibleField('u-ana', []).control).toBe('person');
    expect(projectPanelFields({}).map((field) => field.key)).toEqual(['status', 'updatedIn']);
  });

  // feliz
  it('draws the map in place of the list, without the bar of filters, and allows switching back', async () => {
    const actions = renderView({ view: 'map' });

    expect(screen.getByText('Mapa dos sistemas')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: 'Buscar' })).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Ver em cards' }));
    expect(actions.onViewChange).toHaveBeenCalledWith('cards');
  });

  // feliz
  it('switches to map view from the list toolbar toggle', async () => {
    const actions = renderView();

    await userEvent.click(screen.getByRole('button', { name: 'Ver em mapa' }));
    expect(actions.onViewChange).toHaveBeenCalledWith('map');
  });

  // triste
  it('hides the edit actions and tells a manager to wait when nothing is registered', () => {
    renderView({ items: [], state: { canEdit: false, canSyncAll: false, isEmpty: true } });

    expect(screen.queryByRole('button', { name: 'Novo sistema' })).toBeNull();
    expect(
      screen.getByText('Aguarde um administrador cadastrar os sistemas da equipe.'),
    ).toBeInTheDocument();
  });

  // triste
  it('shows the sync message, the sync failure and the deletion question', () => {
    renderView({
      deleting: project,
      state: { syncMessage: 'Tudo sincronizado.', syncError: 'GitHub fora.' },
    });

    expect(screen.getByText('Tudo sincronizado.')).toBeInTheDocument();
    expect(screen.getByText('GitHub fora.')).toBeInTheDocument();
    expect(screen.getByText(/"Portal de exemplo" sai da lista/)).toBeInTheDocument();
  });
});
