import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TicketSearchField, {
  filterTickets,
  type AzuosTicketSearchOption,
} from './azuos-ticket-search-field.svelte';

const TICKETS: AzuosTicketSearchOption[] = [
  {
    value: '52',
    protocol: 'CH-0052',
    label: 'CH-0052 — Trocar dois monitores',
    description: 'Favor trocar ambos os monitores da mesa',
    requesterName: 'Ana Exemplo',
    assignee: 'Carlos TI',
    department: 'Financeiro',
    status: 'in_progress',
  },
  {
    value: '48',
    protocol: 'CH-0048',
    label: 'CH-0048 — Mouse falhando',
    description: 'Mouse sem resposta no clique',
    requesterName: 'Bruno Teste',
    assignee: 'Marcos TI',
    department: 'Comercial',
    status: 'open',
  },
];

describe('AzuosTicketSearchField', () => {
  // feliz
  it('filters tickets by text, department and requester via PersonPickerField, then applies the selection', async () => {
    expect(filterTickets(TICKETS, 'ana', 'Financeiro', 'Ana Exemplo')).toHaveLength(1);
    expect(filterTickets(TICKETS, '', '', 'Carlos TI')).toHaveLength(0);

    const onChange = vi.fn();
    const user = userEvent.setup();
    render(TicketSearchField, {
      props: {
        data: {
          value: '',
          options: TICKETS,
          extraOption: { value: '', label: '(Sem chamado vinculado)' },
        },
        ui: { ariaLabel: 'Chamado vinculado' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Chamado vinculado' }));
    /* Sem seleção não duplica o rótulo de extraOption no rodapé. */
    expect(screen.getAllByText('(Sem chamado vinculado)')).toHaveLength(2);
    expect(screen.getByRole('combobox', { name: 'Solicitante do chamado' })).toBeInTheDocument();

    await user.click(screen.getByRole('combobox', { name: 'Solicitante do chamado' }));
    await user.click(await screen.findByText('Ana Exemplo'));
    expect(screen.getByText('CH-0052 — Trocar dois monitores')).toBeInTheDocument();
    expect(screen.queryByText('CH-0048 — Mouse falhando')).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /CH-0052/ }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).toHaveBeenCalledWith('52');
  });

  // triste
  it('shows empty state when nothing matches and preserves current value on cancel', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(TicketSearchField, {
      props: {
        data: { value: '52', options: TICKETS },
        ui: { ariaLabel: 'Chamado vinculado' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Chamado vinculado' }));
    await user.type(screen.getByLabelText('Buscar'), 'inexistente-xyz');
    expect(screen.getByText('Nenhum chamado encontrado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
