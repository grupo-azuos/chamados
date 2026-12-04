import { boardDrillSchema, drillParam } from '@template/shared/schemas/board-drill.schema';
import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { type GithubSyncAllStatus } from '$lib/api/software-projects.api';
import Harness from './use-software-project-list-harness.test.svelte';
import {
  SYNC_ALL_POLL_MS,
  SYNC_ALL_STARTED,
  type SoftwareProjectListModel,
} from './use-software-project-list.svelte';

vi.mock('$lib/api/software-projects.api', () => ({
  softwareProjectsApi: {
    list: vi.fn(),
    remove: vi.fn(),
    syncGithub: vi.fn(),
    syncAllGithub: vi.fn(),
    syncAllGithubStatus: vi.fn(),
  },
}));

const { softwareProjectsApi } = await import('$lib/api/software-projects.api');

/* O endereço da tela: com `?drill=`, a lista veio de um clique no Painel. */
const address = vi.hoisted(() => ({ search: '' }));
vi.mock('$app/state', () => ({
  page: {
    get url() {
      return new URL(`http://localhost/system/projects${address.search}`);
    },
  },
}));

const DRILL = boardDrillSchema.parse({
  source: 'softwareProjects',
  groupBy: 'status',
  filterId: null,
  key: 'active',
  label: 'Ativo',
  title: 'Sistemas por situação',
});

function openFromBoard() {
  address.search = `?drill=${encodeURIComponent(drillParam(DRILL))}`;
}

function project(overrides: Partial<SoftwareProject> = {}): SoftwareProject {
  return {
    id: 1,
    name: 'Chamados',
    description: null,
    repositoryUrl: 'org/chamados',
    status: 'active',
    color: 'blue',
    githubRepoOwner: 'org',
    githubRepoName: 'chamados',
    responsibleId: null,
    responsibleName: null,
    openTicketsCount: 0,
    pullRequestsCount: 0,
    createdAt: '2026-09-01T12:00:00.000Z',
    updatedAt: null,
    archive: null,
    ...overrides,
  };
}

/* Como o servidor conta o "Sincronizar todos": andando, ou acabado com o resumo. */
function syncAllStatus(overrides: Partial<GithubSyncAllStatus> = {}): GithubSyncAllStatus {
  return {
    isRunning: false,
    startedAt: '2026-12-03T12:00:00.000Z',
    finishedAt: '2026-12-03T12:03:00.000Z',
    result: {
      projects: 1,
      prs: 1,
      issues: 0,
      merges: 0,
      failed: [],
      message: 'Tudo sincronizado.',
    },
    error: null,
    ...overrides,
  };
}

const page = (items: SoftwareProject[], total = items.length) => ({
  items,
  total,
  page: 1,
  pageSize: 200,
});

function mountModel(): SoftwareProjectListModel {
  let model!: SoftwareProjectListModel;
  render(Harness, { props: { onReady: (ready: SoftwareProjectListModel) => (model = ready) } });

  return model;
}

async function mountLoadedModel(): Promise<SoftwareProjectListModel> {
  const model = mountModel();
  await waitFor(() => expect(model.state.isLoading).toBe(false));

  return model;
}

describe('useSoftwareProjectListModel', () => {
  beforeEach(() => {
    vi.mocked(softwareProjectsApi.list).mockResolvedValue(page([project()]));
    vi.mocked(softwareProjectsApi.remove).mockResolvedValue(undefined as never);
    vi.mocked(softwareProjectsApi.syncGithub).mockResolvedValue({ synced: 1, message: '1 PR.' });
    vi.mocked(softwareProjectsApi.syncAllGithub).mockResolvedValue(
      syncAllStatus({ isRunning: true, finishedAt: null, result: null }),
    );
    vi.mocked(softwareProjectsApi.syncAllGithubStatus).mockResolvedValue(syncAllStatus());
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // feliz
  it('brings the systems once and filters them on screen by the card and the search', async () => {
    const model = await mountLoadedModel();
    expect(model.data.items).toHaveLength(1);
    expect(model.state.isEmpty).toBe(false);

    model.actions.onPanelFilterChange('status', 'deprecated');
    flushSync();
    expect(model.data.items).toHaveLength(0);
    expect(model.state.isFilteredOut).toBe(true);
    expect(model.data.statuses).toEqual(['active']);

    model.actions.onClearAll();
    model.actions.onSearchChange('  zzz ');
    flushSync();
    expect(model.data.items).toHaveLength(0);
    expect(softwareProjectsApi.list).toHaveBeenCalledTimes(1);
  });

  it('also searches the server when the list came cut', async () => {
    vi.mocked(softwareProjectsApi.list).mockResolvedValue(page([project()], 300));
    const model = await mountLoadedModel();

    model.actions.onSearchChange('org chamados');
    flushSync();

    await waitFor(() =>
      expect(softwareProjectsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ search: 'chamados' }),
      ),
    );
  });

  it('asks before deleting and deletes on confirmation', async () => {
    const model = await mountLoadedModel();

    model.actions.onAskDelete(project());
    expect(model.data.deleting?.id).toBe(1);

    model.actions.onCancelDelete();
    expect(model.data.deleting).toBeNull();

    model.actions.onAskDelete(project());
    model.actions.onConfirmDelete();
    await waitFor(() => expect(softwareProjectsApi.remove).toHaveBeenCalledWith(1));
    await waitFor(() => expect(model.data.deleting).toBeNull());
  });

  it('synchronizes one system and shows the message for a while', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const model = await mountLoadedModel();

    model.actions.onSyncGithub(1);
    await waitFor(() => expect(model.state.syncMessage).toBe('1 PR.'));

    vi.advanceTimersByTime(5_000);
    await waitFor(() => expect(model.state.syncMessage).toBeNull());
  });

  /* A rodada leva minutos: o clique só dispara, e a tela pergunta até o resumo chegar. */
  it('synchronizes every system at once, following the run until it ends', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(softwareProjectsApi.syncAllGithubStatus)
      .mockResolvedValueOnce(syncAllStatus({ isRunning: true, finishedAt: null, result: null }))
      .mockResolvedValueOnce(syncAllStatus());
    const model = await mountLoadedModel();

    model.actions.onSyncAllGithub();
    await waitFor(() => expect(model.state.syncMessage).toBe(SYNC_ALL_STARTED));
    expect(model.state.isSyncingAll).toBe(true);

    await vi.advanceTimersByTimeAsync(SYNC_ALL_POLL_MS);
    await vi.advanceTimersByTimeAsync(SYNC_ALL_POLL_MS);
    await waitFor(() => expect(model.state.syncMessage).toBe('Tudo sincronizado.'));
    expect(model.state.isSyncingAll).toBe(false);
    expect(softwareProjectsApi.syncAllGithub).toHaveBeenCalledTimes(1);
    expect(softwareProjectsApi.syncAllGithubStatus).toHaveBeenCalledTimes(2);
  });

  // triste
  it('tells filtered-out apart from empty', async () => {
    vi.mocked(softwareProjectsApi.list).mockResolvedValue(page([]));
    const model = await mountLoadedModel();
    expect(model.state.isEmpty).toBe(true);
    expect(model.state.isFilteredOut).toBe(false);

    vi.mocked(softwareProjectsApi.list).mockResolvedValue(page([project()]));
    const filtered = await mountLoadedModel();
    filtered.actions.onSearchChange('nada');
    flushSync();
    expect(filtered.state.isFilteredOut).toBe(true);
    expect(filtered.state.isEmpty).toBe(false);
  });

  it('shows the errors of the list, of the deletion and of the sync', async () => {
    vi.mocked(softwareProjectsApi.list).mockRejectedValueOnce(new ApiError(500, 'Banco fora.'));
    vi.mocked(softwareProjectsApi.remove).mockRejectedValue(new ApiError(409, 'Tem chamados.'));
    vi.mocked(softwareProjectsApi.syncGithub).mockRejectedValue(
      new ApiError(403, 'Vincule sua conta do GitHub.'),
    );
    const model = mountModel();
    await waitFor(() => expect(model.state.error).toBe('Banco fora.'));

    model.actions.onRetry();
    await waitFor(() => expect(model.state.error).toBeNull());

    model.actions.onAskDelete(project());
    model.actions.onConfirmDelete();
    await waitFor(() => expect(model.state.deleteError).toBe('Tem chamados.'));
    /* O diálogo fica aberto, com o erro, para a pessoa decidir. */
    expect(model.data.deleting?.id).toBe(1);

    model.actions.onSyncGithub(1);
    await waitFor(() => expect(model.state.syncError).toBe('Vincule sua conta do GitHub.'));
  });

  it('shows the error of a run that failed as a whole, or of losing track of it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(softwareProjectsApi.syncAllGithubStatus)
      .mockResolvedValueOnce(syncAllStatus({ result: null, error: 'GitHub fora.' }))
      .mockRejectedValueOnce(new ApiError(500, 'Servidor fora.'));
    const model = await mountLoadedModel();

    model.actions.onSyncAllGithub();
    await waitFor(() => expect(model.state.syncMessage).toBe(SYNC_ALL_STARTED));
    await vi.advanceTimersByTimeAsync(SYNC_ALL_POLL_MS);
    await waitFor(() => expect(model.state.syncError).toBe('GitHub fora.'));
    expect(model.state.syncMessage).toBeNull();

    await waitFor(() => expect(model.state.isSyncingAll).toBe(false));
    model.actions.onSyncAllGithub();
    expect(model.state.syncError).toBeNull();
    await waitFor(() => expect(model.state.syncMessage).toBe(SYNC_ALL_STARTED));
    await vi.advanceTimersByTimeAsync(SYNC_ALL_POLL_MS);
    await waitFor(() => expect(model.state.syncError).toBe('Servidor fora.'));
  });

  it('does not start a second sync or deletion while one is running', async () => {
    let release!: () => void;
    vi.mocked(softwareProjectsApi.syncGithub).mockReturnValue(
      new Promise((resolve) => (release = () => resolve({ synced: 0, message: 'ok' }))),
    );
    vi.mocked(softwareProjectsApi.syncAllGithub).mockReturnValue(new Promise(() => {}));
    const model = await mountLoadedModel();

    model.actions.onSyncGithub(1);
    await waitFor(() => expect(model.state.isSyncing).toBe(true));
    model.actions.onSyncGithub(1);
    expect(softwareProjectsApi.syncGithub).toHaveBeenCalledTimes(1);

    model.actions.onSyncAllGithub();
    await waitFor(() => expect(model.state.isSyncingAll).toBe(true));
    model.actions.onSyncAllGithub();
    expect(softwareProjectsApi.syncAllGithub).toHaveBeenCalledTimes(1);

    release();
    await waitFor(() => expect(model.state.isSyncing).toBe(false));
  });

  describe('with a board cut', () => {
    beforeEach(() => {
      address.search = '';
    });

    // feliz
    it('sends the board cut to the server and shows what it narrowed', async () => {
      openFromBoard();
      const model = mountModel();

      await waitFor(() =>
        expect(softwareProjectsApi.list).toHaveBeenCalledWith(
          expect.objectContaining({ drill: expect.objectContaining({ key: 'active' }) }),
        ),
      );
      expect(model.data.drillBanner?.summary[0]).toBe(DRILL.title);
    });

    // triste
    it('calls an empty cut a filtered-out list, not an empty one', async () => {
      openFromBoard();
      vi.mocked(softwareProjectsApi.list).mockResolvedValue(page([]));
      const model = mountModel();

      await waitFor(() => expect(model.state.isFilteredOut).toBe(true));
      expect(model.state.isEmpty).toBe(false);
    });

    // triste
    it('opens without a cut or a banner when the address has none', async () => {
      const model = mountModel();

      await waitFor(() => expect(softwareProjectsApi.list).toHaveBeenCalled());
      expect(vi.mocked(softwareProjectsApi.list).mock.calls[0]?.[0]).toMatchObject({
        drill: undefined,
      });
      expect(model.data.drillBanner).toBeNull();
    });
  });
});
