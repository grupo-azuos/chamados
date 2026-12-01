import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import PartSearchField, {
  filterParts,
  type AzuosPartSearchOption,
} from './azuos-part-search-field.svelte';

const PARTS: AzuosPartSearchOption[] = [
  {
    value: '7',
    name: 'Monitor 24P 75hz',
    label: 'Monitor 24P 75hz (10 na prateleira)',
    categoryLabel: 'Monitor',
    conditionLabel: 'Nova',
    balance: 10,
  },
  {
    value: '8',
    name: 'SSD 240 GB',
    label: 'SSD 240 GB (0 na prateleira)',
    categoryLabel: 'SSD',
    conditionLabel: 'Usada',
    balance: 0,
  },
];

describe('AzuosPartSearchField', () => {
  // feliz
  it('filters deposit parts by term and category, then applies the selection', async () => {
    expect(filterParts(PARTS, 'monitor', 'Monitor')).toHaveLength(1);

    const onChange = vi.fn();
    const user = userEvent.setup();
    render(PartSearchField, {
      props: {
        data: { value: '', options: PARTS },
        ui: { ariaLabel: 'Peça do depósito' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Peça do depósito' }));
    await user.type(screen.getByLabelText('Buscar'), '75hz');
    expect(screen.getByText('Monitor 24P 75hz')).toBeInTheDocument();
    expect(screen.queryByText('SSD 240 GB')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Monitor 24P 75hz/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).toHaveBeenCalledWith('7');
  });

  // triste
  it('shows empty state when no part matches and keeps previous value on cancel', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(PartSearchField, {
      props: {
        data: {
          value: '7',
          options: PARTS,
          extraOption: { value: '', label: '(Sem vínculo com o depósito)' },
        },
        ui: { ariaLabel: 'Peça do depósito' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Peça do depósito' }));
    await user.type(screen.getByLabelText('Buscar'), 'nao-existe');
    expect(screen.getByText('Nenhuma peça encontrada')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
