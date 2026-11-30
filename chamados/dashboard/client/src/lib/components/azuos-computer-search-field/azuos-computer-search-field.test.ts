import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ComputerSearchField, {
  filterComputers,
  normalizeSearch,
} from './azuos-computer-search-field.svelte';

const options = [
  { value: '3', label: 'Contábil (CONTABIL-03)', name: 'Contábil', code: 'CONTABIL-03', department: 'Fiscal' },
  { value: '1', label: 'RECEPCAO-01', name: 'RECEPCAO-01', code: 'RECEPCAO-01', department: 'Recepção' },
  { value: '7', label: 'Sala de reunião (SALA-07)', name: 'Sala de reunião', code: 'SALA-07', department: 'Diretoria' },
];

const extraOption = { value: '', label: 'Outro equipamento (fora do inventário)' };

function renderField(over: { value?: string; isDisabled?: boolean; isLoading?: boolean } = {}) {
  const onChange = vi.fn();
  render(ComputerSearchField, {
    props: {
      data: { value: over.value ?? '3', options, extraOption },
      ui: { ariaLabel: 'Equipamento', dialogTitle: 'Escolher o equipamento' },
      state: { isDisabled: over.isDisabled, isLoading: over.isLoading },
      actions: { onChange },
    },
  });

  return onChange;
}

async function openDialog() {
  await userEvent.click(screen.getByRole('button', { name: 'Equipamento' }));

  return waitFor(() => screen.getByRole('dialog', { name: 'Escolher o equipamento' }));
}

describe('the computer search', () => {
  // feliz
  it('finds a machine by name, code or department, ignoring accents and case', () => {
    expect(filterComputers(options, 'recepcao').map((option) => option.value)).toEqual(['1']);
    expect(filterComputers(options, 'sala-07').map((option) => option.value)).toEqual(['7']);
    expect(filterComputers(options, 'FISCAL').map((option) => option.value)).toEqual(['3']);
    expect(normalizeSearch('  Reunião ')).toBe('reuniao');
  });

  // triste
  it('gives the whole list for an empty term and nothing for a term that matches no machine', () => {
    expect(filterComputers(options, '   ')).toHaveLength(3);
    expect(filterComputers(options, 'impressora')).toEqual([]);
  });
});

describe('AzuosComputerSearchField', () => {
  // feliz
  /* O campo mostra a escolhida; o clique abre o diálogo com nome, código e departamento. */
  it('shows the chosen machine and opens the search dialog with name, code and department', async () => {
    renderField();

    expect(screen.getByRole('button', { name: 'Equipamento' })).toHaveTextContent('Contábil (CONTABIL-03)');
    const dialog = await openDialog();

    expect(within(dialog).getByRole('combobox')).toBeInTheDocument();
    expect(within(dialog).getByText('Sala de reunião')).toBeInTheDocument();
    expect(within(dialog).getByText('SALA-07')).toBeInTheDocument();
    expect(within(dialog).getByText('Diretoria')).toBeInTheDocument();
    expect(within(dialog).getByText('Outro equipamento (fora do inventário)')).toBeInTheDocument();
  });

  // feliz
  /* A busca filtra, e o teclado escolhe: ↓ e Enter, sem tirar a mão para o mouse. */
  it('filters while typing and picks the machine with the keyboard', async () => {
    const onChange = renderField();
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByRole('combobox'), 'recepcao');
    expect(within(dialog).queryByText('Sala de reunião')).toBeNull();
    expect(within(dialog).queryByText('Outro equipamento (fora do inventário)')).toBeNull();
    await userEvent.keyboard('{ArrowDown}{Enter}');

    expect(onChange).toHaveBeenCalledWith('1');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  // feliz
  it('picks the extra option with a click', async () => {
    const onChange = renderField();
    const dialog = await openDialog();

    await userEvent.click(within(dialog).getByText('Outro equipamento (fora do inventário)'));

    expect(onChange).toHaveBeenCalledWith('');
  });

  // triste
  it('says nothing was found when no machine matches', async () => {
    const onChange = renderField();
    const dialog = await openDialog();

    await userEvent.type(within(dialog).getByRole('combobox'), 'impressora');

    expect(within(dialog).getByText('Nenhum computador com esse nome, código ou departamento.')).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  // triste
  it('does not open while the machines load and shows the placeholder without a choice', async () => {
    renderField({ value: '99', isLoading: true });

    const trigger = screen.getByRole('button', { name: 'Equipamento' });
    expect(trigger).toBeDisabled();
    expect(trigger).toHaveTextContent('Escolha o computador');
    await userEvent.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
