import { type Maintenance, type PreventiveDue } from '@template/shared/schemas/maintenance.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { setPeopleDirectory } from '$lib/hooks/use-people-directory/people-directory.svelte';
import {
  dataViewActionsOf,
  dataViewPagingOf,
  dataViewStateOf,
  SETTLED_DATA_VIEW,
} from '$lib/utils/data-view.fixture.test-support';
import MaintenanceListView, {
  machineLabelOf,
  maintenancePanelFields,
  maintenancePlaceField,
  performerOf,
  performersOf,
  performersTitleOf,
  placeLineOf,
  placeOf,
} from './azuos-maintenance-list-view.svelte';

function maintenance(over: Partial<Maintenance> = {}): Maintenance {
  return {
    id: 1,
    computerId: 3,
    computerName: 'CONTABIL-03',
    computerDisplayName: 'Contábil — mesa do fechamento',
    computerDepartment: 'contabil',
    otherMachine: null,
    type: 'corrective',
    description: 'Cooler do processador substituído.',
    performedBy: 'Suporte TI',
    performedAt: '2026-09-20T12:00:00.000Z',
    createdAt: '2026-09-20T13:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

const preventive: PreventiveDue[] = [
  {
    computerId: 2,
    computerName: 'FINANCEIRO-02',
    computerDisplayName: 'Financeiro — mesa 2',
    computerDepartment: 'financeiro',
    lastDoneAt: '2026-04-20T12:00:00.000Z',
    status: 'due',
    maintenanceCount: 3,
  },
];

function renderView(
  over: {
    maintenances?: Maintenance[];
    layout?: 'card' | 'table';
    removing?: Maintenance | null;
    preventive?: PreventiveDue[];
    state?: Partial<typeof SETTLED_DATA_VIEW> & { actionError?: string | null };
  } = {},
) {
  const maintenances = over.maintenances ?? [maintenance()];
  const actions = {
    ...dataViewActionsOf(() => vi.fn()),
    onRetry: vi.fn(),
    onRegister: vi.fn(),
    onEdit: vi.fn(),
    onAskRemove: vi.fn(),
    onCancelRemove: vi.fn(),
    onConfirmRemove: vi.fn(),
  };
  const rendered = render(MaintenanceListView, {
    props: {
      data: {
        maintenances,
        visibleMaintenances: maintenances,
        total: maintenances.length,
        fetched: maintenances.length,
        preventive: over.preventive ?? [],
        places: ['Contábil'],
        performers: [],
        view: dataViewStateOf({
          paging: dataViewPagingOf(over.layout ?? 'card', maintenances.length),
          cardCounts: { preventive: 0, corrective: 1, part_replacement: 0, month: 0 },
          indicatorCounts: { outside: 0, team: 0, 'without-description': 0 },
        }),
        removing: over.removing ?? null,
      },
      state: { ...SETTLED_DATA_VIEW, ...over.state },
      actions,
    },
  });

  return { ...rendered, actions };
}

describe('performersOf', () => {
  // triste
  /* Os ids dizem duas pessoas e o nome gravado só uma: conta pelos ids, e o nome vem do diretório. */
  it('trusts the ids when the saved names are fewer, naming each one from the directory', () => {
    setPeopleDirectory([
      { id: 'u-g', name: 'Guilherme Siqueira', avatarUrl: null },
      { id: 'u-w', name: 'Wellington Queiroz', avatarUrl: null },
    ]);

    expect(
      performersOf({ performedBy: 'Wellington Queiroz', performedByIds: ['u-g', 'u-w'] }),
    ).toEqual([
      { id: 'u-g', name: 'Guilherme Siqueira' },
      { id: 'u-w', name: 'Wellington Queiroz' },
    ]);
    setPeopleDirectory([]);
  });

  // feliz
  it('gives one face per person who did it, pairing the names with the ids', () => {
    expect(
      performersOf({
        performedBy: 'Wellington Queiroz, Guilherme Siqueira',
        performedByIds: ['u-w', 'u-g'],
      }),
    ).toEqual([
      { id: 'u-w', name: 'Wellington Queiroz' },
      { id: 'u-g', name: 'Guilherme Siqueira' },
    ]);
  });

  // triste
  it('gives no list for one person or nobody, and keeps old records without ids by name', () => {
    expect(performersOf({ performedBy: 'Wellington Queiroz', performedByIds: ['u-w'] })).toEqual(
      [],
    );
    expect(performersOf({ performedBy: null, performedByIds: [] })).toEqual([]);
    expect(performersOf({ performedBy: 'Ana, Caio', performedByIds: [] })).toEqual([
      { id: null, name: 'Ana' },
      { id: null, name: 'Caio' },
    ]);
  });

  // feliz
  it('shows the photo of everyone who did it on the card', () => {
    const { container } = renderView({
      maintenances: [
        maintenance({
          performedBy: 'Wellington Queiroz, Guilherme Siqueira',
          performedByIds: ['u-w', 'u-g'],
        }),
      ],
    });

    const faces = container.querySelector('[data-slot$="-people"]');
    expect(faces?.querySelectorAll('[data-slot="avatar"]')).toHaveLength(2);
    expect(screen.getAllByText('Wellington Queiroz e mais 1').length).toBeGreaterThan(0);
    expect(performersTitleOf({ performedBy: null, performedByIds: [] })).toBe('Sem responsável');
  });
});

describe('performerOf — quem fez, e não quem registrou', () => {
  // feliz
  /* O bug do dono: corrigiu "Quem fez" para Guilherme, e o card seguia com Wellington (o nome
     gravado, de quem registrou). O id escolhido vence, com o nome de hoje no diretório. */
  it('shows on the card the person chosen in "Quem fez", even with an old name saved', () => {
    setPeopleDirectory([
      { id: 'u-g', name: 'Guilherme Siqueira', avatarUrl: null },
      { id: 'u-w', name: 'Wellington Queiroz', avatarUrl: null },
    ]);
    const edited = maintenance({ performedBy: 'Wellington Queiroz', performedByIds: ['u-g'] });

    expect(performerOf(edited)).toEqual({ id: 'u-g', name: 'Guilherme Siqueira' });
    renderView({ maintenances: [edited] });
    expect(screen.getAllByText('Guilherme Siqueira').length).toBeGreaterThan(0);
    expect(screen.queryByText('Wellington Queiroz')).not.toBeInTheDocument();
    setPeopleDirectory([]);
  });

  // feliz
  it('says "X e mais 1" when a second person was added', () => {
    setPeopleDirectory([
      { id: 'u-g', name: 'Guilherme Siqueira', avatarUrl: null },
      { id: 'u-w', name: 'Wellington Queiroz', avatarUrl: null },
    ]);

    expect(
      performersTitleOf({ performedBy: 'Wellington Queiroz', performedByIds: ['u-g', 'u-w'] }),
    ).toBe('Guilherme Siqueira e mais 1');
    setPeopleDirectory([]);
  });

  // triste
  it('falls back to the saved name for an old record and to nobody when there is none', () => {
    expect(performerOf({ performedBy: 'Ana Souza', performedByIds: [] })).toEqual({
      id: null,
      name: 'Ana Souza',
    });
    expect(performerOf({ performedBy: 'Ana Souza', performedByIds: ['u-fora'] })).toEqual({
      id: 'u-fora',
      name: 'Ana Souza',
    });
    expect(performerOf({ performedBy: null, performedByIds: [] })).toBeNull();
    expect(performersTitleOf({ performedBy: null, performedByIds: [] })).toBe('Sem responsável');
  });
});

describe('machineLabelOf', () => {
  // feliz
  it('reads an inventoried machine by the nickname people use', () => {
    expect(machineLabelOf(maintenance())).toBe('Contábil — mesa do fechamento');
  });

  it('reads equipment outside the inventory by what was typed', () => {
    const record = maintenance({
      computerId: null,
      computerName: null,
      computerDisplayName: null,
      otherMachine: 'Impressora da recepção',
    });

    expect(machineLabelOf(record)).toBe('Impressora da recepção');
  });

  // triste
  it('falls back to the technical name when the machine has no nickname', () => {
    expect(machineLabelOf(maintenance({ computerDisplayName: null }))).toBe('CONTABIL-03');
  });
});

describe('machineLabelOf — nothing to name the machine by', () => {
  // triste
  it('falls back to a generic name when neither nickname nor hostname came', () => {
    expect(
      machineLabelOf(maintenance({ computerDisplayName: null, computerName: null } as never)),
    ).toBe('Máquina');
    expect(machineLabelOf(maintenance({ computerId: null, otherMachine: null }))).toBe(
      'Equipamento não identificado',
    );
  });
});

describe('AzuosMaintenanceListView', () => {
  // feliz
  it('lists what was done, on which machine and by whom, and filters by a card', async () => {
    const { actions } = renderView();

    expect(screen.getByText('Cooler do processador substituído.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Corretivas 1/ }));
    expect(actions.onCardToggle).toHaveBeenCalledWith('corrective');
  });

  // feliz
  it('offers the department beside the search, and the type, the person and the date in the panel', () => {
    expect(maintenancePlaceField('Contábil', ['Contábil']).value).toBe('Contábil');
    expect(maintenancePanelFields({}, []).map((field) => [field.key, field.control])).toEqual([
      ['type', 'select'],
      ['performer', 'person'],
      ['performedIn', 'select'],
    ]);
  });

  // feliz
  it('opens the form pointing at the machine when the preventive reminder asks for it', async () => {
    const { actions } = renderView({ preventive });

    await userEvent.click(screen.getAllByRole('button', { name: /Registrar/ }).at(-1)!);
    expect(actions.onRegister).toHaveBeenCalled();
  });

  // feliz
  it('opens the fix from the card and removes from its menu', async () => {
    const { actions } = renderView();

    await userEvent.click(screen.getByRole('button', { name: /^Editar a manutenção de / }));
    expect(actions.onEdit).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole('button', { name: /^Ações da manutenção de / }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Excluir' }));
    expect(actions.onAskRemove).toHaveBeenCalledOnce();
  });

  // feliz
  it('opens the fix from the whole table row, with who did it and the photo', async () => {
    setPeopleDirectory([{ id: 'u-g', name: 'Guilherme Siqueira', avatarUrl: 'https://cdn/g.png' }]);
    const { actions } = renderView({
      layout: 'table',
      maintenances: [maintenance({ performedBy: 'Guilherme Siqueira', performedByIds: ['u-g'] })],
    });

    const row = screen.getByRole('row', {
      name: 'Editar a manutenção de Contábil — mesa do fechamento',
    });
    expect(row).toHaveTextContent('Guilherme Siqueira');
    await userEvent.click(row);
    expect(actions.onEdit).toHaveBeenCalledOnce();
    setPeopleDirectory([]);
  });

  // triste
  it('asks before deleting, naming the record, and keeps the failure of a delete on screen', () => {
    renderView({
      removing: maintenance(),
      state: { actionError: 'Este registro é de outra pessoa.' },
    });

    expect(screen.getByText(/sai do histórico/)).toBeInTheDocument();
    expect(screen.getAllByText('Este registro é de outra pessoa.').length).toBeGreaterThan(0);
  });

  // triste
  it('says where a machine outside the inventory lives', () => {
    expect(placeOf(maintenance({ computerId: null }))).toBe('Fora do inventário');
    expect(placeOf(maintenance({ computerDepartment: null }))).toBe('Sem departamento');
    expect(placeLineOf(maintenance({ computerId: null }))).toBe('Fora do inventário');
  });

  // triste
  it('separates an empty history from a cut list', () => {
    renderView({ maintenances: [], state: { isEmpty: true } });
    expect(screen.getByText('Nenhuma manutenção registrada')).toBeInTheDocument();
  });
});
