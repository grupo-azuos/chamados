import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
import { cleanup, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';

import RoleListView, {
  groupRolesByPerson,
  personRoleLabel,
  roleTone,
  type AzuosRoleListViewProps,
} from './azuos-role-list-view.svelte';

const mockRoles: InternalRole[] = [
  {
    id: 1,
    userId: 'usr_1',
    userEmail: 'vinicius@empresa.com.br',
    context: 'infra',
    createdAt: '2026-10-01T12:00:00.000Z',
    createdBy: 'admin@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
  },
  {
    id: 2,
    userId: 'usr_1',
    userEmail: 'vinicius@empresa.com.br',
    context: 'sistema',
    createdAt: '2026-10-01T12:00:00.000Z',
    createdBy: 'admin@empresa.com.br',
    updatedAt: null,
    updatedBy: null,
  },
];

/* Ver `azuos-person-avatar.test.ts`: sem isto o jsdom nunca "carrega" a foto. */
class InstantLoadImage {
  complete = false;
  naturalWidth = 0;
  addEventListener(type: string, listener: () => void) {
    if (type === 'load') listener();
  }
  removeEventListener() {}
  set src(_value: string) {
    this.complete = true;
    this.naturalWidth = 1;
  }
}

function baseActions() {
  return {
    onCreate: vi.fn(),
    onAskDelete: vi.fn(),
    onSearchChange: vi.fn(),
    onContextChange: vi.fn(),
    onClearFilters: vi.fn(),
    onRetry: vi.fn(),
  };
}

function renderView(overrides: Partial<AzuosRoleListViewProps> = {}) {
  const actions = baseActions();

  render(RoleListView, {
    props: {
      data: { roles: mockRoles, total: 2, filter: { search: '', context: '' } },
      state: { isLoading: false, isEmpty: false, isFilteredOut: false, error: null },
      actions,
      ...overrides,
    },
  });

  return actions;
}

describe('AzuosRoleListView', () => {
  // feliz
  it('renders the header and list of roles', () => {
    renderView({
      data: {
        currentUser: {
          name: 'Vinícius Gabriel',
          email: 'vinicius@empresa.com.br',
          role: 'admin',
          roles: { sistema: 'admin', infra: 'user', manutencao: 'manager' },
        },
        roles: mockRoles,
        total: 2,
        filter: { search: '', context: '' },
      },
    });

    expect(screen.getByRole('heading', { name: 'Acessos por módulo' })).toBeInTheDocument();
    expect(screen.getByText('Vinícius Gabriel')).toBeInTheDocument();
    expect(screen.getAllByText('vinicius@empresa.com.br').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Infraestrutura').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('Sistema').length).toBeGreaterThanOrEqual(1);
  });

  it('triggers onCreate when clicking Liberar módulo', async () => {
    const actions = renderView();

    await userEvent.click(screen.getByRole('button', { name: 'Liberar módulo' }));
    expect(actions.onCreate).toHaveBeenCalledOnce();
  });

  it('gives a module straight from the menu of the table row', async () => {
    const onGrantTo = vi.fn();
    renderView({ actions: { ...baseActions(), onGrantTo } });
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    const table = document.querySelector('[data-slot="role-table-desktop"]') as HTMLElement;
    await user.click(within(table).getByRole('button', { name: /^Ações de / }));
    await user.click(await screen.findByRole('menuitem', { name: 'Adicionar módulo' }));
    expect(onGrantTo).toHaveBeenCalledWith(expect.objectContaining({ userId: 'usr_1' }));
  });

  // triste
  it('offers no add button to someone who is not super admin', () => {
    renderView({
      data: {
        currentUser: { name: 'Operador', email: 'op@empresa.com.br', role: 'admin' },
        roles: mockRoles,
        total: 2,
        filter: { search: '', context: '' },
      },
      actions: { ...baseActions(), onGrantTo: vi.fn() },
    });

    expect(screen.queryByRole('button', { name: /^Ações de / })).not.toBeInTheDocument();
  });

  it('takes out only the module chosen in the menu of the table row', async () => {
    const actions = renderView();
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    const table = document.querySelector('[data-slot="role-table-desktop"]') as HTMLElement;
    await user.click(within(table).getByRole('button', { name: /^Ações de / }));
    await user.click(await screen.findByRole('menuitem', { name: 'Tirar o módulo Sistema' }));
    expect(actions.onAskDelete).toHaveBeenCalledWith(mockRoles[1]);
  });

  /* Duas liberações da mesma pessoa viram UM cartão com os dois módulos. */
  it('shows each person once, with every module they have', () => {
    renderView();

    const cards = document.querySelector('[data-slot="role-cards-mobile"]') as HTMLElement;
    expect(cards.querySelectorAll('[data-slot="azuos-card-surface"]')).toHaveLength(1);
    expect(screen.getAllByText('Módulos').length).toBeGreaterThan(0);
  });

  it('shows read-only banner and hides manage buttons for non-superadmin users', () => {
    renderView({
      data: {
        currentUser: {
          name: 'Operador',
          email: 'op@empresa.com.br',
          role: 'admin',
        },
        roles: mockRoles,
        total: 2,
        filter: { search: '', context: '' },
      },
    });

    expect(screen.getByText(/Modo de visualização da equipe/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Liberar módulo' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Tirar módulo' })).not.toBeInTheDocument();
  });

  // triste
  it('renders empty state when there are no roles', () => {
    renderView({
      data: { roles: [], total: 0, filter: { search: '', context: '' } },
      state: { isLoading: false, isEmpty: true, isFilteredOut: false, error: null },
    });

    expect(screen.getByText('Nenhum módulo liberado')).toBeInTheDocument();
  });

  it('renders error state when error is provided', () => {
    renderView({
      state: {
        isLoading: false,
        isEmpty: false,
        isFilteredOut: false,
        error: 'Erro de permissão',
      },
    });

    expect(screen.getByText('Erro ao carregar os acessos da equipe')).toBeInTheDocument();
  });

  /* Cards por padrão: quem escolheu a lista vê a grade no celular e a tabela no computador. */
  it('renders both mobile cards and desktop table for responsive design', () => {
    const tableView = useTableViewModel();
    tableView.actions.onToggle();
    onTestFinished(() => tableView.actions.onToggle());
    const { container } = render(RoleListView, {
      props: {
        data: {
          roles: mockRoles,
          total: 2,
          filter: { search: '', context: '' },
          users: [
            {
              id: 'usr_1',
              name: 'Vinícius Gabriel',
              email: 'vinicius@empresa.com.br',
              role: 'superadmin',
            },
          ],
        },
        state: { isLoading: false, isEmpty: false, isFilteredOut: false, error: null },
        actions: {
          onCreate: vi.fn(),
          onAskDelete: vi.fn(),
          onSearchChange: vi.fn(),
          onContextChange: vi.fn(),
          onClearFilters: vi.fn(),
          onRetry: vi.fn(),
        },
      },
    });

    const mobileCards = container.querySelector('[data-slot="role-cards-mobile"]');
    const desktopTable = container.querySelector('[data-slot="role-table-desktop"]');

    expect(mobileCards).toBeInTheDocument();
    expect(desktopTable).toBeInTheDocument();
    expect(mobileCards?.classList.contains('xl:hidden')).toBe(true);
    expect(desktopTable?.classList.contains('hidden')).toBe(true);
    expect(desktopTable?.classList.contains('xl:block')).toBe(true);
  });

  // feliz
  /* O nível em cada módulo vem do papel no admin-console; módulo que a pessoa não tem é "Sem acesso". */
  it('tells, module by module, what the person can do there', () => {
    renderView({
      data: {
        currentUser: {
          name: 'Bia',
          email: 'bia@empresa.com.br',
          role: 'manager',
          roles: { infra: 'user' },
        },
        roles: [],
        total: 0,
        filter: { search: '', context: '' },
      },
    });

    expect(screen.getByText('Só consulta')).toBeInTheDocument();
    expect(screen.getAllByText('Sem acesso')).toHaveLength(2);
  });

  // triste
  it('shows only the personal card when the team is not for this person', () => {
    renderView({
      data: {
        currentUser: { name: 'Bia', email: 'bia@empresa.com.br', role: 'manager', roles: {} },
        roles: mockRoles,
        total: 2,
        filter: { search: '', context: '' },
      },
      ui: { showTeam: false },
    });

    expect(screen.queryByRole('heading', { name: 'Acessos por módulo' })).not.toBeInTheDocument();
  });
  // feliz
  /* A foto de quem entrou aparece no cartão "Meu perfil", e não só as iniciais. */
  it('shows the photo of the logged person on the profile card', async () => {
    vi.stubGlobal('Image', InstantLoadImage);
    const image = 'https://admin-console.exemplo.com/api/v1/users/u1/avatar?v=3';

    renderView({
      data: {
        currentUser: {
          name: 'Bia',
          email: 'bia@empresa.com.br',
          image,
          role: 'manager',
          roles: {},
        },
        roles: [],
        total: 0,
        filter: { search: '', context: '' },
      },
      ui: { showTeam: false },
    });

    const photo = await vi.waitUntil(() => document.querySelector('[data-slot="avatar-image"]'));
    expect(photo).toHaveAttribute('src', image);
    vi.unstubAllGlobals();
  });

  // triste
  /* A linha é de quem tem o UUID dela: um e-mail antigo, que hoje é de outra pessoa, não troca o
     nome mostrado. */
  it('does not show someone else on a row whose old e-mail is theirs now', () => {
    renderView({
      data: {
        roles: [mockRoles[0]!],
        users: [{ id: 'usr_other', name: 'Outra Pessoa', email: 'vinicius@empresa.com.br' }],
        total: 1,
        filter: { search: '', context: '' },
      },
    });

    expect(screen.queryByText('Outra Pessoa')).not.toBeInTheDocument();
  });
});

describe('groupRolesByPerson', () => {
  // feliz
  it('joins the modules of the same person, in the fixed module order', () => {
    const reversed = [mockRoles[1]!, mockRoles[0]!];
    const [person, ...others] = groupRolesByPerson(reversed);

    expect(others).toHaveLength(0);
    expect(person?.roles.map((role) => role.context)).toEqual(['infra', 'sistema']);
    expect(person?.userEmail).toBe('vinicius@empresa.com.br');
  });

  // triste
  it('treats the same id in another case as the same person, and keeps different people apart', () => {
    const other = { ...mockRoles[0]!, id: 3, userId: 'usr_2', userEmail: null };
    const upper = { ...mockRoles[1]!, userId: 'USR_1' };

    expect(groupRolesByPerson([mockRoles[0]!, upper, other]).map((p) => p.roles.length)).toEqual([
      2, 1,
    ]);
    expect(groupRolesByPerson([])).toEqual([]);
  });
});

describe('AzuosRoleListView — filters, states and the rows', () => {
  // feliz
  it('searches, filters by context and clears the filters', async () => {
    const actions = renderView({
      data: { roles: mockRoles, total: 2, filter: { search: 'vini', context: '' } },
    });

    await userEvent.type(screen.getByRole('textbox', { name: 'Buscar na equipe' }), 'c');
    expect(actions.onSearchChange).toHaveBeenCalledWith(expect.stringContaining('c'));
    await userEvent.click(screen.getByRole('button', { name: 'Manutenção' }));
    expect(actions.onContextChange).toHaveBeenCalledWith('manutencao');
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(actions.onClearFilters).toHaveBeenCalledOnce();
  });

  // triste
  it('says it is loading, and offers to clear a filter that hid everything', async () => {
    renderView({ state: { isLoading: true, isEmpty: false, isFilteredOut: false, error: null } });
    expect(screen.getByLabelText('Carregando os acessos da equipe…')).toHaveAttribute(
      'aria-busy',
      'true',
    );

    cleanup();
    const actions = renderView({
      state: { isLoading: false, isEmpty: false, isFilteredOut: true, error: null },
    });
    expect(screen.getByText('Nenhum acesso com esses filtros')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(actions.onClearFilters).toHaveBeenCalledOnce();
  });

  // feliz
  it('colors each role and shows who created the access, or a dash', () => {
    renderView({
      data: {
        currentUser: { name: 'Gestora', email: 'g@empresa.com.br', role: 'manager' },
        roles: [
          { ...mockRoles[0]!, id: 1, createdBy: null },
          {
            ...mockRoles[1]!,
            id: 2,
            userId: 'ana@empresa.com.br',
            userEmail: 'ana@empresa.com.br',
          },
        ],
        total: 2,
        filter: { search: '', context: '' },
      },
    });
    expect(screen.getByText('Gestor')).toBeInTheDocument();
    expect(screen.getAllByText('—').length).toBeGreaterThan(0);
    expect(screen.queryByText('Criado por:')).not.toBeInTheDocument();
    expect(roleTone('superadmin')).toBe('success');
    expect(roleTone('Gerente')).toBe('info');
    expect(roleTone('Gestor')).toBe('info');
    expect(roleTone('Usuário')).toBe('neutral');
  });
});

describe('AzuosRoleListView — unknown roles, people without e-mail and the table actions', () => {
  // feliz
  it('shows an unknown role as it came, a person without e-mail by her id, and no menu to who only reads', () => {
    const actions = renderView({
      data: {
        currentUser: { name: 'Robô', email: 'robo@empresa.com.br', role: 'bot' },
        roles: [{ ...mockRoles[0]!, userEmail: null }],
        total: 1,
        filter: { search: '', context: '' },
      },
    });

    expect(screen.getAllByText('bot').length).toBeGreaterThan(0);
    expect(screen.getAllByText('usr_1').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /^Ações de / })).not.toBeInTheDocument();
    expect(actions.onAskDelete).not.toHaveBeenCalled();
  });
});

describe('AzuosRoleListView — the person card', () => {
  // feliz
  it('takes a module out and gives another from the menu of the card', async () => {
    const onGrantTo = vi.fn();
    const actions = { ...baseActions(), onGrantTo };
    renderView({ actions });
    const user = userEvent.setup({ pointerEventsCheck: 0 });

    const cards = document.querySelector('[data-slot="role-cards-mobile"]') as HTMLElement;
    const menu = within(cards).getByRole('button', { name: /^Ações de / });
    await user.click(menu);
    await user.click(await screen.findByRole('menuitem', { name: 'Tirar o módulo Sistema' }));
    expect(actions.onAskDelete).toHaveBeenCalledWith(mockRoles[1]);
    await user.click(menu);
    await user.click(await screen.findByRole('menuitem', { name: 'Adicionar módulo' }));
    expect(onGrantTo).toHaveBeenCalledWith(expect.objectContaining({ userId: 'usr_1' }));
  });

  // triste
  it('shows no menu on the card to someone who only reads', () => {
    renderView({
      data: {
        currentUser: { name: 'Operador', email: 'op@empresa.com.br', role: 'admin' },
        roles: mockRoles,
        total: 2,
        filter: { search: '', context: '' },
      },
    });

    const cards = document.querySelector('[data-slot="role-cards-mobile"]') as HTMLElement;
    expect(within(cards).queryByRole('button', { name: /^Ações de / })).toBeNull();
  });
});

describe('AzuosRoleListView — o papel debaixo do nome', () => {
  // feliz
  /* Debaixo do nome vai o PAPEL da pessoa no sistema, na tabela e no card — e não o UUID. */
  it('shows the role of the person under the name, in the table and in the card', () => {
    renderView({
      data: {
        roles: mockRoles,
        users: [{ id: 'usr_1', name: 'Vinicius', email: 'vinicius@empresa.com.br', role: 'admin' }],
        total: 2,
        filter: { search: '', context: '' },
      },
    });

    const table = screen.getByRole('table');
    expect(within(table).getByText('Administrador')).toBeInTheDocument();
    expect(within(table).queryByText('usr_1')).toBeNull();
    const cards = document.querySelector('[data-slot="role-cards-mobile"]') as HTMLElement;
    expect(within(cards).getByText('Administrador · vinicius@empresa.com.br')).toBeInTheDocument();
    expect(within(cards).queryByText('ID: usr_1')).toBeNull();
  });

  // triste
  /* Dono e gestor da operação respondem como Gestor; papel desconhecido ou vazio é Usuário. */
  it('reads the owner as a manager and an unknown or empty role as a plain user', () => {
    expect(personRoleLabel('owner')).toBe('Gestor');
    expect(personRoleLabel('operations_manager')).toBe('Gestor');
    expect(personRoleLabel('bot')).toBe('Usuário');
    expect(personRoleLabel(null)).toBe('Usuário');
  });
});
