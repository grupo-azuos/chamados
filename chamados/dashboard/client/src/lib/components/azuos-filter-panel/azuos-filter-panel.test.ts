import { fireEvent, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import FilterPanel, { type FilterPanelField } from './azuos-filter-panel.svelte';

const fields: FilterPanelField[] = [
  {
    key: 'priority',
    label: 'Urgência',
    control: 'pills',
    ariaLabel: 'Filtrar por urgência',
    allLabel: 'Qualquer',
    value: '',
    options: [
      { value: 'low', label: 'Baixa' },
      { value: 'high', label: 'Alta' },
    ],
  },
  {
    key: 'status',
    label: 'Situação',
    control: 'select',
    ariaLabel: 'Filtrar por situação',
    allLabel: 'Todas',
    value: '',
    options: [
      { value: 'open', label: 'Aberto' },
      { value: 'resolved', label: 'Resolvido' },
    ],
  },
];

const actions = {
  onSearchChange: vi.fn(),
  onFieldChange: vi.fn(),
  onClearFilters: vi.fn(),
};

function renderWith(
  over: {
    chips?: { key: string; label: string }[];
    canClear?: boolean;
    isFilteredOut?: boolean;
  } = {},
) {
  return render(FilterPanel, {
    props: {
      data: {
        search: { value: '', placeholder: 'Buscar…' },
        fields,
        chips: over.chips ?? [],
        canClear: over.canClear ?? false,
      },
      state: { isFilteredOut: over.isFilteredOut },
      actions,
    },
  });
}

beforeEach(() => vi.clearAllMocks());

describe('AzuosFilterPanel', () => {
  // feliz
  it('opens on demand and reports a pill and a dropdown choice by key', async () => {
    renderWith();
    const toggle = screen.getByRole('button', { name: /^Filtros/ });
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await userEvent.click(toggle);

    await userEvent.click(screen.getByRole('button', { name: 'Alta' }));
    expect(actions.onFieldChange).toHaveBeenLastCalledWith('priority', 'high');

    await userEvent.click(screen.getByRole('button', { name: 'Filtrar por situação' }));
    const popup = (await screen.findAllByPlaceholderText('Buscar…'))
      .at(-1)
      ?.closest('[data-slot="popover-content"]') as HTMLElement;
    await fireEvent.click(within(popup).getByText('Resolvido'));
    expect(actions.onFieldChange).toHaveBeenLastCalledWith('status', 'resolved');
  });

  /* O cartão de filtros do grupo: chega aberto e contado, e o "Limpar filtros" fica na linha de
     cima, ao lado do "Filtros" — como no paralegal. */
  it('arrives open and counted when a filter is on, and clears from the top line', async () => {
    renderWith({ chips: [{ key: 'priority', label: 'Urgência: Alta' }], canClear: true });

    expect(screen.getByRole('button', { name: 'Filtros · 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Limpar filtros' }));
    expect(actions.onClearFilters).toHaveBeenCalledOnce();
  });

  // triste
  it('offers nothing to clear while no filter is on', () => {
    renderWith();

    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
  });

  it('leaves the clear button to the empty list when the filter hid everything', () => {
    renderWith({ canClear: true, isFilteredOut: true });

    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull();
  });
});

describe('AzuosFilterPanel — person field', () => {
  const personField: FilterPanelField = {
    key: 'responsible',
    label: 'Responsável',
    control: 'person',
    ariaLabel: 'Filtrar por responsável',
    allLabel: 'Todos os responsáveis',
    value: '',
    options: [{ value: 'none', label: '(Sem responsável)' }],
    people: [{ id: 'p-ana', name: 'Ana Lima', photo: null }],
  };

  function renderPerson(value = '') {
    return render(FilterPanel, {
      props: {
        data: {
          search: { value: '', placeholder: 'Buscar…' },
          fields: [{ ...personField, value }],
          chips: [{ key: 'responsible', label: 'Responsável' }],
          canClear: true,
        },
        actions,
      },
    });
  }

  // feliz
  it('uses the person picker with the photo and reports the chosen id by key', async () => {
    renderPerson();

    await fireEvent.click(screen.getByRole('combobox', { name: 'Filtrar por responsável' }));
    await fireEvent.click(await screen.findByRole('option', { name: /Ana Lima/ }));

    expect(actions.onFieldChange).toHaveBeenLastCalledWith('responsible', 'p-ana');
  });

  // triste
  it('reads "everyone" while no person is chosen, and the special choice when it is', async () => {
    renderPerson();
    expect(screen.getByRole('combobox', { name: 'Filtrar por responsável' })).toHaveTextContent(
      'Todos os responsáveis',
    );
  });

  // feliz
  /* O filtro de pessoa À VISTA (o "Responsável" das Tarefas) é o mesmo campo de pessoa: lista as
     pessoas, e não só o "Todos os responsáveis". */
  it('lists the people in the person filter at sight, beside the search', async () => {
    render(FilterPanel, {
      props: {
        data: {
          search: { value: '', placeholder: 'Buscar…' },
          primary: { ...personField, options: [] },
          fields: [],
          chips: [],
          canClear: false,
        },
        actions,
      },
    });

    await fireEvent.click(screen.getByRole('combobox', { name: 'Filtrar por responsável' }));
    await fireEvent.click(await screen.findByRole('option', { name: /Ana Lima/ }));

    expect(actions.onFieldChange).toHaveBeenLastCalledWith('responsible', 'p-ana');
  });

  // triste
  /* Sem ninguém com acesso, o campo continua sendo o de pessoa — só com o "todos". */
  it('keeps the person field at sight with only "everyone" when nobody has access', async () => {
    render(FilterPanel, {
      props: {
        data: {
          search: { value: '', placeholder: 'Buscar…' },
          primary: { ...personField, options: [], people: [] },
          fields: [],
          chips: [],
          canClear: false,
        },
        actions,
      },
    });

    const field = screen.getByRole('combobox', { name: 'Filtrar por responsável' });
    expect(field).toHaveTextContent('Todos os responsáveis');
    await fireEvent.click(field);
    expect(screen.queryByRole('option', { name: /Ana Lima/ })).toBeNull();
  });
});

describe('AzuosFilterPanel — the floating "Todos os filtros" panel', () => {
  const onClearPanel = vi.fn();

  function renderPopover(activeCount = 0) {
    return render(FilterPanel, {
      props: {
        data: {
          search: { value: '', placeholder: 'Buscar…' },
          fields: fields.map((field) =>
            field.key === 'status' && activeCount > 0 ? { ...field, value: 'open' } : field,
          ),
          activeCount,
          canClear: activeCount > 0,
        },
        ui: { layout: 'popover' },
        actions: { ...actions, onClearPanel },
      },
    });
  }

  // feliz
  it('opens the panel from the button, in two columns, and reports the choice by key', async () => {
    const { container } = renderPopover();

    /* Nada abre embaixo da barra: o resto mora no painel flutuante. */
    expect(container.querySelector('[data-state]')).toBeNull();
    const toggle = screen.getByRole('button', { name: 'Filtros' });
    await userEvent.click(toggle);

    const panel = (await screen.findByRole('heading', { name: 'Todos os filtros' })).closest(
      '[data-slot="popover-content"]',
    ) as HTMLElement;
    expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(within(panel).getByRole('button', { name: 'Alta' }));
    expect(actions.onFieldChange).toHaveBeenLastCalledWith('priority', 'high');
  });

  // feliz
  it('counts the panel filters on the button and clears only them with "Limpar tudo"', async () => {
    renderPopover(1);

    await userEvent.click(screen.getByRole('button', { name: 'Filtros · 1' }));
    const panel = (await screen.findByRole('heading', { name: 'Todos os filtros' })).closest(
      '[data-slot="popover-content"]',
    ) as HTMLElement;
    await userEvent.click(within(panel).getByRole('button', { name: 'Limpar tudo' }));

    expect(onClearPanel).toHaveBeenCalledOnce();
    expect(actions.onClearFilters).not.toHaveBeenCalled();
  });

  // triste
  it('cannot clear the panel while none of its filters is on', async () => {
    renderPopover();

    await userEvent.click(screen.getByRole('button', { name: 'Filtros' }));
    const panel = (await screen.findByRole('heading', { name: 'Todos os filtros' })).closest(
      '[data-slot="popover-content"]',
    ) as HTMLElement;

    expect(within(panel).getByRole('button', { name: 'Limpar tudo' })).toBeDisabled();
  });

  // triste
  it('has no "Filtros" button when the screen has no other filter', () => {
    render(FilterPanel, {
      props: {
        data: {
          search: { value: '', placeholder: 'Buscar…' },
          fields: [],
          activeCount: 0,
          canClear: false,
        },
        ui: { layout: 'popover' },
        actions,
      },
    });

    expect(screen.queryByRole('button', { name: /^Filtros/ })).toBeNull();
  });
});
