import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
import { render, waitFor } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import { applyDataView, clearedStateOf } from '$lib/hooks/use-data-view/use-data-view.svelte';
import { roleDataViewConfig } from './role-data-view.util';
import Harness from './use-role-list-harness.test.svelte';
import { type RoleListModel, roleRowsOf } from './use-role-list.svelte';

vi.mock('$lib/api/roles.api', () => ({
  rolesApi: { list: vi.fn(), listUsers: vi.fn(), assign: vi.fn(), remove: vi.fn() },
}));

const { rolesApi } = await import('$lib/api/roles.api');

/* Dados inventados. */
function roleItem(overrides: Partial<InternalRole> = {}): InternalRole {
  return {
    id: 1,
    userId: 'user_1',
    userEmail: 'pessoa@exemplo.com',
    context: 'infra',
    createdAt: '2026-10-01T12:00:00.000Z',
    createdBy: 'admin@exemplo.com',
    updatedAt: null,
    updatedBy: null,
    ...overrides,
  };
}

const ROLES = [
  roleItem(),
  roleItem({ id: 2, context: 'sistema' }),
  roleItem({
    id: 3,
    userId: 'user_2',
    userEmail: 'outra@exemplo.com',
    context: 'manutencao',
    createdBy: 'chefe@exemplo.com',
  }),
];
const USERS = [{ id: 'user_1', name: 'Ana Exemplo', email: 'pessoa@exemplo.com', role: 'admin' }];

function mount(): RoleListModel {
  let model!: RoleListModel;
  render(Harness, { props: { onReady: (ready: RoleListModel) => (model = ready) } });

  return model;
}

describe('roleRowsOf and the definition of the screen', () => {
  const rows = roleRowsOf(ROLES, USERS);
  const only = (change: Partial<ReturnType<typeof clearedStateOf>>) =>
    applyDataView(rows, roleDataViewConfig, {
      ...clearedStateOf(roleDataViewConfig),
      ...change,
    }).map((row) => row.userId);

  // feliz
  it('joins the modules of each person, with the name and the role from the directory', () => {
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({
      displayName: 'Ana Exemplo',
      roleLabel: 'Administrador',
      creators: ['admin@exemplo.com'],
    });
  });

  // feliz
  it('cuts by each card, indicator and filter', () => {
    expect(only({ cardKey: 'sistema' })).toEqual(['user_1']);
    expect(only({ cardKey: 'manutencao' })).toEqual(['user_2']);
    expect(only({ indicatorKeys: ['single'] })).toEqual(['user_2']);
    expect(only({ indicatorKeys: ['outside'] })).toEqual(['user_2']);
    expect(only({ featured: 'Administrador' })).toEqual(['user_1']);
    expect(only({ panel: { creator: 'chefe@exemplo.com' } })).toEqual(['user_2']);
    expect(only({ search: 'ana sistema' })).toEqual(['user_1']);
  });

  // triste
  it('names a person the directory lost by the e-mail, and finds no one with all the modules', () => {
    expect(rows[1]?.displayName).toBe('outra@exemplo.com');
    expect(only({ cardKey: 'all' })).toEqual([]);
  });
});

describe('useRoleListModel', () => {
  beforeEach(() => {
    vi.mocked(rolesApi.list).mockReset().mockResolvedValue(ROLES);
    vi.mocked(rolesApi.listUsers)
      .mockReset()
      .mockResolvedValue(USERS as never);
    vi.mocked(rolesApi.remove).mockReset().mockResolvedValue(undefined);
  });

  // feliz
  it('lists one line per person and filters by the module card', async () => {
    const model = mount();
    await waitFor(() => expect(model.data.people).toHaveLength(2));

    model.actions.onCardToggle('manutencao');
    flushSync();

    expect(model.data.people.map((row) => row.userId)).toEqual(['user_2']);
    expect(model.data.view.cardCounts).toMatchObject({ infra: 1, sistema: 1, manutencao: 1 });
  });

  // feliz
  it('asks before taking a module away', async () => {
    const model = mount();
    await waitFor(() => expect(model.data.people).toHaveLength(2));

    model.actions.onAskDelete(ROLES[0]!);
    expect(model.data.pendingDelete?.id).toBe(1);
    model.actions.onConfirmDelete();

    await waitFor(() => expect(rolesApi.remove).toHaveBeenCalledWith(1));
  });

  // triste
  it('separates no module at all from a cut that hid everyone, and shows the error', async () => {
    vi.mocked(rolesApi.list).mockResolvedValue([]);
    const empty = mount();
    await waitFor(() => expect(empty.state.isEmpty).toBe(true));

    vi.mocked(rolesApi.list).mockRejectedValue(new ApiError(403, 'Só o super-admin.'));
    const failing = mount();
    await waitFor(() => expect(failing.state.error).toBe('Só o super-admin.'));
  });
});
