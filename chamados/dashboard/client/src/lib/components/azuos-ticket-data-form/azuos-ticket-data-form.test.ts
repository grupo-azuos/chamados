import { type Ticket } from '@template/shared/schemas/ticket.schema';
import { TICKET_PRIORITY_LABELS } from '@template/shared/domain/ticket-status.util';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TicketDataForm, { type AzuosTicketDataFormProps, machinesLabel } from './azuos-ticket-data-form.svelte';

const ticket: Ticket = {
  id: 28,
  protocol: 'CH-0028',
  status: 'in_progress',
  priority: 'high',
  requesterName: 'Priscila Azevedo',
  area: 'infra',
  department: 'fiscal',
  problemType: 'other',
  participantAreas: [],
  computerId: null,
  computerName: null,
  anydeskId: null,
  contactPhone: '62999990028',
  notifyWhatsapp: true,
  description: 'O computador não liga.',
  screenshotUrl: null,
  assignee: 'Suporte TI',
  solution: null,
  createdAt: '2026-09-23T11:00:00.000Z',
  startedAt: '2026-09-23T11:40:00.000Z',
  resolvedAt: null,
  updatedAt: null,
  updatedBy: null,
};

function data(
  over: Partial<AzuosTicketDataFormProps['data']> = {},
): AzuosTicketDataFormProps['data'] {
  return {
    ticket,
    fields: {
      priority: { value: 'high', error: null },
      area: { value: 'infra', error: null },
      problemType: { value: 'other', error: null },
      computerId: { value: '', error: null },
      projectId: { value: '', error: null },
    },
    machines: [{ value: '3', label: 'FISCAL-02' }],
    availableParticipantAreas: [
      { value: 'sistema', label: 'Sistema' },
      { value: 'manutencao', label: 'Manutenção' },
    ],
    ...over,
  };
}

function actions(): AzuosTicketDataFormProps['actions'] {
  return {
    onChange: vi.fn(),
    onBlur: vi.fn(),
    onSubmit: vi.fn(),
    onAddParticipantArea: vi.fn(),
    onRemoveParticipantArea: vi.fn(),
  };
}

function setup(props: Partial<AzuosTicketDataFormProps> = {}) {
  const given = { data: data(), actions: actions(), ...props };
  render(TicketDataForm, { props: given });

  return given;
}

describe('AzuosTicketDataForm', () => {
  // feliz
  it('shows the data of the ticket, ready to be corrected', () => {
    setup();

    expect(screen.getByText('Urgência')).toBeInTheDocument();
    expect(screen.getByText('Área')).toBeInTheDocument();
    expect(screen.getByText('Tipo do problema')).toBeInTheDocument();
    expect(screen.getByText('Máquina')).toBeInTheDocument();
  });

  it('passes on what is chosen and asks to save on submit', async () => {
    const { actions: given } = setup();

    await userEvent.click(screen.getByRole('button', { name: TICKET_PRIORITY_LABELS.low }));
    await userEvent.click(screen.getByRole('button', { name: /salvar dados/i }));

    expect(given.onChange).toHaveBeenCalledWith('priority', 'low');
    expect(given.onSubmit).toHaveBeenCalledOnce();
  });

  // feliz
  it('keeps machines searchable even when there is only one and allows clearing the link', async () => {
    const { actions: given } = setup({ data: data({ fields: { ...data().fields, computerId: { value: '3', error: null } } }) });
    expect(screen.queryByRole('group', { name: 'Máquina' })).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Máquina' }));
    const dialog = await screen.findByRole('dialog', { name: 'Escolher o computador' });
    await userEvent.click(within(dialog).getByRole('button', { name: '(Nenhuma)' }));
    await userEvent.click(within(dialog).getByRole('button', { name: 'Aplicar' }));

    expect(given.onChange).toHaveBeenCalledWith('computerId', '');
  });

  it('confirms the data was saved', () => {
    setup({ state: { isSaved: true } });

    expect(screen.getByRole('status')).toHaveTextContent('Dados salvos.');
  });

  it('lists the participant areas and lets one be removed', async () => {
    const { actions: given } = setup({
      data: data({ ticket: { ...ticket, participantAreas: ['manutencao'] } }),
    });

    await userEvent.click(screen.getByRole('button', { name: /remover .* do chamado/i }));

    expect(given.onRemoveParticipantArea).toHaveBeenCalledWith('manutencao');
  });

  /* Um clique na área adiciona — sem escolher primeiro e confirmar depois. */
  it('adds a participant area with a single click on it', async () => {
    const { actions: given } = setup();

    /* Sem área participante, a seção nasce fechada: abre-se e adiciona. */
    await userEvent.click(screen.getByRole('button', { name: /Áreas participantes/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar Sistema' }));

    expect(given.onAddParticipantArea).toHaveBeenCalledWith('sistema');
  });

  // triste
  /* O estágio só muda lançando um histórico: este formulário não tem campo para ele. */
  it('has no field to change the stage of the ticket', () => {
    setup();

    expect(screen.queryByText(/situação/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/estágio/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/o que foi feito/i)).not.toBeInTheDocument();
  });

  /* Dois cliques seguidos não podem virar dois pedidos: enquanto uma área entra, as outras
     esperam. */
  it('locks the areas that can still be added while one is being added', async () => {
    setup({ state: { isAddingArea: true } });
    await userEvent.click(screen.getByRole('button', { name: /Áreas participantes/ }));

    for (const button of screen.getAllByRole('button', { name: /^adicionar /i }))
      expect(button).toBeDisabled();
  });

  it('offers nothing to add when every area already takes part', () => {
    setup({ data: data({ availableParticipantAreas: [] }) });

    expect(
      screen.queryByRole('button', { name: /^adicionar /i }),
    ).not.toBeInTheDocument();
  });

  it('says there is no participant area instead of showing an empty list', () => {
    setup();

    expect(screen.getByText(/nenhuma área participante ainda/i)).toBeInTheDocument();
  });

  it('does not say it was saved when it was not', () => {
    setup();

    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('shows the refusal of the server and the failure of an area, each in its place', () => {
    setup({
      state: {
        error: 'Só quem gerencia alguma área deste chamado pode reclassificar ele.',
        areaError: 'Não consegui adicionar a área.',
      },
    });

    expect(screen.getByText(/Só quem gerencia alguma área/)).toBeInTheDocument();
    expect(screen.getByText('Não consegui adicionar a área.')).toBeInTheDocument();
  });

  /* O responsável não se troca à mão: quem assume o chamado vira responsável ao lançar o
     primeiro histórico. Aqui não há campo para ele. */
  it('has no field to change who is responsible for the ticket', () => {
    setup();

    expect(screen.queryByLabelText(/responsável/i)).not.toBeInTheDocument();
    expect(screen.queryByText('Responsável')).not.toBeInTheDocument();
  });

  // feliz
  /* O campo de responsável só existe para quem recebe as opções — o super admin. */
  it('offers the assignee choice when the options are given', () => {
    const base = data();
    setup({
      data: {
        ...base,
        fields: { ...base.fields, assigneeId: { value: 'u-ana', error: null } },
        assignees: [
          { value: 'u-ana', label: 'Ana Lima' },
          { value: 'u-bia', label: 'Bia Costa' },
        ],
      },
    });

    expect(screen.getByText('Responsável')).toBeInTheDocument();
  });

  // triste
  it('hides the assignee choice from who cannot change it', () => {
    setup();

    expect(screen.queryByText('Responsável')).not.toBeInTheDocument();
  });
});
/** Escolhe uma opção num seletor do projeto: pastilhas quando há poucas opções, lista com busca quando há muitas. */
async function choose(label: string, option: string) {
  const group = screen.queryByRole('group', { name: label });
  if (group) {
    await userEvent.click(within(group).getByRole('button', { name: option }));
    return;
  }
  await userEvent.click(screen.getByRole('button', { name: label }));
  const popup = await waitFor(() => {
    const open = [...document.querySelectorAll('[data-slot="popover-content"]')].at(-1);
    expect(open).toBeTruthy();
    return open as HTMLElement;
  });
  await fireEvent.click(within(popup).getByText(option, { exact: true }));
}

describe('AzuosTicketDataForm — area, type, system and attendant', () => {
  // feliz
  it('changes the area and resets the type, picks a type, a system and an attendant', async () => {
    const acts = actions();
    render(TicketDataForm, {
      props: {
        data: data({
          projects: [{ value: '1', label: 'Portal' }],
          assignees: [{ value: 'u-ana', label: 'Ana Lima' }],
          fields: {
            priority: { value: 'high', error: null },
            area: { value: 'infra', error: null },
            problemType: { value: 'other', error: null },
            computerId: { value: '', error: null },
            projectId: { value: '', error: null },
            assigneeId: { value: '', error: null },
          },
        }),
        actions: acts,
      },
    });

    await choose('Área', 'Manutenção');
    expect(acts.onChange).toHaveBeenCalledWith('area', 'manutencao');
    expect(acts.onChange).toHaveBeenCalledWith('problemType', expect.any(String));

    /* O tipo agora é a busca com cadastro: escolher da lista continua igual. */
    await choose('Tipo do problema', 'Impressora');
    expect(acts.onChange).toHaveBeenCalledWith('problemType', 'printer');

    await choose('Sistema / Software', 'Portal');
    expect(acts.onChange).toHaveBeenCalledWith('projectId', '1');
    await fireEvent.click(screen.getByRole('combobox', { name: 'Responsável' }));
    await fireEvent.click(await screen.findByRole('option', { name: /Ana Lima/ }));
    expect(acts.onChange).toHaveBeenCalledWith('assigneeId', 'u-ana');
  });
});

describe('AzuosTicketDataForm — without a project list', () => {
  // triste
  it('still offers "Nenhum" as the project when the list did not come', () => {
    setup({ data: { ...data(), projects: undefined } });

    expect(document.body.textContent).toContain('Nenhum');
  });
});

describe('AzuosTicketDataForm — custom system (unregistered/external)', () => {
  // feliz
  it('displays the custom system name instead of "Nenhum" when the ticket has customSystemName', () => {
    setup({
      data: data({
        projects: [{ value: '1', label: 'Portal' }],
        ticket: { ...ticket, area: 'sistema', customSystemName: 'Trilha', projectName: 'Trilha' },
        fields: {
          priority: { value: 'high', error: null },
          area: { value: 'sistema', error: null },
          problemType: { value: 'feature_request', error: null },
          computerId: { value: '', error: null },
          projectId: { value: '', error: null },
          customSystemName: { value: 'Trilha', error: null },
        },
      }),
    });

    expect(screen.getByRole('button', { name: 'Sistema / Software' })).toHaveTextContent('Trilha');
  });

  it('allows picking a custom system name using the search input', async () => {
    const acts = actions();
    setup({
      data: data({
        projects: [{ value: '1', label: 'Portal' }],
        fields: {
          priority: { value: 'high', error: null },
          area: { value: 'sistema', error: null },
          problemType: { value: 'feature_request', error: null },
          computerId: { value: '', error: null },
          projectId: { value: '', error: null },
          customSystemName: { value: '', error: null },
        },
      }),
      actions: acts,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Sistema / Software' }));
    const search = await screen.findByPlaceholderText('Busque ou digite o nome do sistema');
    await userEvent.type(search, 'Trilha');
    const customButton = await screen.findByRole('button', { name: 'Usar “Trilha”' });
    await userEvent.click(customButton);

    expect(acts.onChange).toHaveBeenCalledWith('projectId', '');
    expect(acts.onChange).toHaveBeenCalledWith('customSystemName', 'Trilha');
  });

  it('clears the system when "Nenhum" is selected', async () => {
    const acts = actions();
    setup({
      data: data({
        projects: [{ value: '1', label: 'Portal' }],
        fields: {
          priority: { value: 'high', error: null },
          area: { value: 'sistema', error: null },
          problemType: { value: 'feature_request', error: null },
          computerId: { value: '', error: null },
          projectId: { value: '1', error: null },
          customSystemName: { value: '', error: null },
        },
      }),
      actions: acts,
    });

    await userEvent.click(screen.getByRole('button', { name: 'Sistema / Software' }));
    const popup = await waitFor(() => {
      const open = [...document.querySelectorAll('[data-slot="popover-content"]')].at(-1);
      expect(open).toBeTruthy();
      return open as HTMLElement;
    });
    await fireEvent.click(within(popup).getByText('(Nenhum)', { exact: true }));

    expect(acts.onChange).toHaveBeenCalledWith('projectId', '');
    expect(acts.onChange).toHaveBeenCalledWith('customSystemName', '');
  });
});


describe('machinesLabel', () => {
  // feliz
  it('names the machine, and counts the others', () => {
    expect(machinesLabel([{ name: 'COMPUTADOR - 06' }])).toBe('COMPUTADOR - 06');
    expect(machinesLabel([{ name: 'COMPUTADOR - 06' }, { name: 'COMPUTADOR - 07' }])).toBe(
      'COMPUTADOR - 06, +1',
    );
  });

  // triste
  it('invites to link when there is no machine', () => {
    expect(machinesLabel([])).toBe('Vincular máquinas');
  });
});
