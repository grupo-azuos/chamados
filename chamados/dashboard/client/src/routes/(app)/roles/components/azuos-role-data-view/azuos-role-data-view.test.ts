import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { roleRowsOf } from '$lib/hooks/use-role-list/use-role-list.svelte';
import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import RoleDataView, { roleLabelField, rolePanelFields } from './azuos-role-data-view.svelte';

/* Dados inventados. */
const role: InternalRole = {
  id: 1,
  userId: 'usr_1',
  userEmail: 'pessoa@exemplo.com',
  context: 'infra',
  createdAt: '2026-10-01T12:00:00.000Z',
  createdBy: 'admin@exemplo.com',
  updatedAt: null,
  updatedBy: null,
};

function setup(
  over: {
    currentRole?: string;
    layout?: 'card' | 'table';
    state?: Partial<typeof SETTLED_DATA_VIEW>;
  } = {},
) {
  const people = roleRowsOf([role], []);
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onCreate: vi.fn(),
    onGrantTo: vi.fn(),
    onAskDelete: vi.fn(),
  };
  render(RoleDataView, {
    props: {
      data: {
        currentUser: {
          name: 'Quem usa',
          email: 'quem@exemplo.com',
          role: over.currentRole ?? 'superadmin',
        },
        people,
        visiblePeople: people,
        roleLabels: ['Usuário'],
        creators: ['admin@exemplo.com'],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', people.length),
          cardCounts: { sistema: 0, infra: 1, manutencao: 0, all: 0 },
          indicatorCounts: { single: 1, outside: 1 },
        }),
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return actions;
}

describe('AzuosRoleDataView', () => {
  // feliz
  it('shows who is using, the people with their modules, and filters by the module card', async () => {
    const actions = setup();

    expect(screen.getByText('Seus módulos')).toBeInTheDocument();
    expect(screen.getAllByText('pessoa@exemplo.com').length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole('button', { name: /Infraestrutura 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('infra');
  });

  // feliz
  it('grants and takes a module from the menu of the person in the table', async () => {
    const actions = setup({ layout: 'table' });

    await userEvent.click(screen.getByRole('button', { name: 'Ações de pessoa@exemplo.com' }));
    await userEvent.click(
      await screen.findByRole('menuitem', { name: 'Tirar o módulo Infraestrutura' }),
    );
    expect(actions.onAskDelete).toHaveBeenCalledWith(role);
  });

  // feliz
  it('offers the role beside the search, and who granted it in the panel', () => {
    expect(roleLabelField('Gestor', ['Gestor']).options).toEqual([
      { value: 'Gestor', label: 'Gestor' },
    ]);
    expect(rolePanelFields({}, ['admin@exemplo.com'])[0]?.key).toBe('creator');
  });

  // triste
  it('tells who is not the Super Admin that the list is only to look at, with no button to grant', () => {
    setup({ currentRole: 'manager' });

    expect(screen.getByText(/Modo de visualização da equipe/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liberar módulo' })).toBeNull();
  });

  // triste
  it('explains the empty team', () => {
    setup({ state: { isEmpty: true } });

    expect(screen.getByText('Nenhum módulo liberado')).toBeInTheDocument();
  });
});
