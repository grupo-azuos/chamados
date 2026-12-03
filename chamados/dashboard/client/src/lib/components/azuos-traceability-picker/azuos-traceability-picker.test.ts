import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import Picker from './azuos-traceability-picker.svelte';

function setup(
  over: Partial<{ focus: 'computer' | 'department' | 'person'; picks: unknown[] }> = {},
) {
  const actions = {
    onSearch: vi.fn(),
    onDepartmentChange: vi.fn(),
    onPick: vi.fn(),
    onClose: vi.fn(),
  };
  render(Picker, {
    props: {
      data: {
        focus: over.focus ?? 'computer',
        picks: (over.picks as never) ?? [
          {
            id: '4',
            title: 'Computador 04',
            subtitle: 'PARALEGAL-D04',
            detail: 'Ana Souza · Paralegal',
            departmentKey: '7',
            isOnline: false,
          },
        ],
        selectedId: '',
        search: '',
        department: '',
        departments: [{ value: '7', label: 'Paralegal' }],
      },
      state: { isOpen: true },
      actions,
    },
  });
  return actions;
}

describe('AzuosTraceabilityPicker', () => {
  // feliz
  it('searches like "Máquinas do chamado" and picks the card touched', async () => {
    const actions = setup();

    expect(screen.getByText('Escolha o computador')).toBeInTheDocument();
    expect(screen.getByText('Offline')).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Buscar'), 'p');
    expect(actions.onSearch).toHaveBeenCalledWith('p');
    await userEvent.click(screen.getByRole('checkbox', { name: /Computador 04/ }));
    expect(actions.onPick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(actions.onPick).toHaveBeenCalledWith('4');
  });

  // triste
  it('says when nothing is found, and has no department filter for a department', () => {
    setup({ focus: 'department', picks: [] });

    expect(screen.getByText('Nenhum departamento encontrado')).toBeInTheDocument();
    expect(screen.queryByText('Todos os departamentos')).not.toBeInTheDocument();
  });

  // feliz
  it('for a person, lists everyone from the directory without restricting to PC responsibles', async () => {
    const actions = {
      onSearch: vi.fn(),
      onDepartmentChange: vi.fn(),
      onPick: vi.fn(),
      onClose: vi.fn(),
    };
    render(Picker, {
      props: {
        data: {
          focus: 'person',
          picks: [
            {
              id: 'u-1',
              title: 'Ana Souza',
              subtitle: null,
              detail: '1 máquina',
              departmentKey: null,
              person: { id: 'u-1', name: 'Ana Souza', photo: null },
              computers: 1,
            },
            {
              id: 'u-2',
              title: 'Bia Lima',
              subtitle: null,
              detail: 'Sem máquina',
              departmentKey: null,
              person: { id: 'u-2', name: 'Bia Lima', photo: null },
              computers: 0,
            },
          ],
          selectedId: '',
          search: '',
          department: '',
          departments: [],
        },
        state: { isOpen: true },
        actions,
      },
    });

    expect(screen.getByText('Ana Souza')).toBeInTheDocument();
    expect(screen.getByText('Bia Lima')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Responsáveis por PC' })).not.toBeInTheDocument();
    /* Dentro do diálogo cada opção é plana (sem shadow-card nem bg-card) para não cortar sombra na rolagem. */
    for (const pick of document.querySelectorAll('[data-slot="traceability-pick"]')) {
      expect(pick.className).not.toMatch(/shadow-card|bg-card/);
    }
    await userEvent.click(screen.getByRole('button', { name: 'Bia Lima' }));
    expect(actions.onPick).toHaveBeenCalledWith('u-2');
  });

  // triste
  it('shows the inline error when the directory fails to load', () => {
    const actions = {
      onSearch: vi.fn(),
      onDepartmentChange: vi.fn(),
      onPick: vi.fn(),
      onClose: vi.fn(),
    };
    render(Picker, {
      props: {
        data: {
          focus: 'person',
          picks: [],
          selectedId: '',
          search: '',
          department: '',
          departments: [],
        },
        state: { isOpen: true, error: 'Não consegui ler as pessoas no admin-console.' },
        actions,
      },
    });

    expect(screen.getByText('Não consegui ler as pessoas no admin-console.')).toBeInTheDocument();
  });

  // feliz
  it('used outside the map: its own title and the empty option that picks no machine', async () => {
    const actions = {
      onSearch: vi.fn(),
      onDepartmentChange: vi.fn(),
      onPick: vi.fn(),
      onClose: vi.fn(),
    };
    render(Picker, {
      props: {
        data: {
          focus: 'computer',
          picks: [],
          selectedId: '3',
          search: '',
          department: '',
          departments: [],
        },
        ui: { title: 'De qual máquina vem', noneLabel: '(Nenhuma máquina)' },
        state: { isOpen: true },
        actions,
      },
    });

    expect(screen.getByText('De qual máquina vem')).toBeInTheDocument();
    /* Nada escolhido ainda (o id 3 não está na lista): a opção vazia não aparece marcada. */
    await userEvent.click(screen.getByRole('button', { name: '(Nenhuma máquina)' }));
    expect(actions.onPick).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(actions.onPick).toHaveBeenCalledWith('');
  });
});
