import { formatPhoneInput } from '@template/shared/domain/phone.util';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type FormFieldState } from '$lib/types/form-field.type';
import OpenTicketForm, { pastedImage, type OpenTicketField } from './azuos-open-ticket-form.svelte';

const field = (value: string, error: string | null = null): FormFieldState => ({ value, error });

const fields: Record<OpenTicketField, FormFieldState> = {
  requesterName: field('Bia Costa'),
  area: field('infra'),
  department: field('financeiro'),
  problemType: field('printer'),
  anydeskId: field(''),
  priority: field('medium'),
  contactPhone: field('62 99999-9999'),
  description: field('A impressora não puxa papel.'),
  projectId: field(''),
  customSystemName: field(''),
  assigneeId: field(''),
};

const actions = {
  onChange: vi.fn(),
  onBlur: vi.fn(),
  onNotifyChange: vi.fn(),
  onScreenshotChange: vi.fn(),
  onAttachmentsChange: vi.fn(),
  onAttachmentError: vi.fn(),
  onSubmit: vi.fn(),
  onOpenAnother: vi.fn(),
};

function setup(props: Record<string, unknown> = {}) {
  return render(OpenTicketForm, {
    props: {
      data: { fields, notifyWhatsapp: false, screenshotName: null, attachments: [], opened: null },
      state: {},
      actions,
      ...props,
    },
  });
}

/** Vai da etapa de área até a de índice `index` (0 = área, 1 = "Quem é você"), clicando Avançar. */
async function advanceTo(user: ReturnType<typeof userEvent.setup>, index: number) {
  for (let step = 0; step < index; step += 1) {
    await user.click(screen.getByRole('button', { name: /avançar/i }));
  }
}

describe('AzuosOpenTicketForm', () => {
  // feliz
  /* Quem chegou pelo link do WhatsApp vê com quem está abrindo o chamado, e só as áreas dele. */
  it('says who the ticket is being opened with and offers only the areas that person attends', () => {
    setup({
      data: {
        fields,
        notifyWhatsapp: true,
        screenshotName: null,
        attachments: [],
        opened: null,
        invite: { assigneeName: 'Ana Lima', areas: ['infra', 'manutencao'] },
      },
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Você está abrindo um chamado com Ana Lima.',
    );
    expect(screen.getByText('Infraestrutura')).toBeInTheDocument();
    expect(screen.getByText('Manutenção')).toBeInTheDocument();
    expect(screen.queryByText('Sistema')).not.toBeInTheDocument();
  });

  it('offers who attends the area on the last step, as an optional choice', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        assignees: [
          { value: 'u-ana', label: 'Ana Lima' },
          { value: 'u-bia', label: 'Bia Costa' },
        ],
      },
    });

    await advanceTo(user, 4);

    expect(screen.getByText('Quem vai te atender?')).toBeInTheDocument();
    // Sem escolha, fica com quem estiver livre — e dá para voltar a isso depois de escolher.
    const field = screen.getByRole('combobox', { name: /responsável pelo chamado/i });
    expect(field).toHaveTextContent('Quem estiver livre');
    await user.click(field);
    await user.click(await screen.findByRole('option', { name: /ana lima/i }));
    expect(actions.onChange).toHaveBeenCalledWith('assigneeId', 'u-ana');
  });

  // feliz
  it('says whose WhatsApp the notice comes from, right next to who attends', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields: { ...fields, assigneeId: { ...fields.assigneeId, value: 'u-ana' } },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        assignees: [{ value: 'u-ana', label: 'Ana Lima' }],
      },
    });

    await advanceTo(user, 4);
    await user.click(screen.getByRole('switch', { name: /receber avisos no whatsapp/i }));

    expect(screen.getByText(/chegam do WhatsApp de Ana Lima/)).toBeInTheDocument();
    expect(actions.onNotifyChange).toHaveBeenCalledWith(true);
  });

  // triste
  it('picks one of many attendants in the person field, with search', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        assignees: ['Ana', 'Bia', 'Caio', 'Dani', 'Edu'].map((name) => ({
          value: `u-${name}`,
          label: name,
        })),
      },
    });

    await advanceTo(user, 4);

    expect(screen.queryByRole('radio')).toBeNull();
    await user.click(screen.getByRole('combobox', { name: /responsável pelo chamado/i }));
    await user.type(await screen.findByPlaceholderText(/pesquisar|buscar/i), 'dan');
    await user.click(await screen.findByRole('option', { name: /Dani/ }));
    expect(actions.onChange).toHaveBeenCalledWith('assigneeId', 'u-Dani');
  });

  it('opens on the area step, with the three cards to choose from', () => {
    setup();

    expect(screen.getByText('Infraestrutura')).toBeInTheDocument();
    expect(screen.getByText('Sistema')).toBeInTheDocument();
    expect(screen.getByText('Manutenção')).toBeInTheDocument();
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
    expect(screen.getByText(/etapa 1 de 5/i)).toBeInTheDocument();
    expect(screen.getByText('Rede, impressora, computador, acesso remoto')).toBeInTheDocument();
    expect(screen.getByText('Erro, pedido de melhoria, acesso a uma tela')).toBeInTheDocument();
    expect(
      screen.getByText('Ar-condicionado, mobiliário, iluminação, estrutura'),
    ).toBeInTheDocument();

    const infraCard = screen.getByRole('group', { name: 'Infraestrutura' });
    const sistemaCard = screen.getByRole('group', { name: 'Sistema' });
    const manutencaoCard = screen.getByRole('group', { name: 'Manutenção' });

    expect(infraCard.querySelector('.bg-hue-blue')).toBeInTheDocument();
    expect(sistemaCard.querySelector('.bg-hue-plum')).toBeInTheDocument();
    expect(manutencaoCard.querySelector('.bg-hue-copper')).toBeInTheDocument();
  });

  it('chooses the area by clicking its card, and moves on to who is filing the ticket', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    setup({ actions: { ...actions, onChange } });

    await user.click(screen.getByText('Manutenção'));

    /* Trocar de área também corrige o tipo de problema, para não sobrar um tipo de outra
       área escolhido por padrão. */
    expect(onChange).toHaveBeenCalledWith('area', 'manutencao');
    expect(onChange).toHaveBeenCalledWith('problemType', expect.any(String));
  });

  /* AnyDesk é sobre uma MÁQUINA — perguntar isso pra quem veio reportar o ar-condicionado
     pingando seria confundir, não ajudar (#13). */
  it('hides the AnyDesk field outside the infra area', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields: { ...fields, area: field('manutencao') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
    });

    await advanceTo(user, 2);

    expect(screen.queryByPlaceholderText(/123 456 789/i)).not.toBeInTheDocument();
  });

  it('shows the AnyDesk field for the infra area', async () => {
    const user = userEvent.setup();
    setup();

    await advanceTo(user, 2);

    expect(screen.getByPlaceholderText(/123 456 789/i)).toBeInTheDocument();
  });

  it('offers searchable systems for a system ticket', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    setup({
      data: {
        fields: { ...fields, area: field('sistema') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        systemProjects: ['admin-console', 'paralegal', 'api-publica', 'gestao-rh'].map(
          (name, index) => ({ value: String(index + 1), label: name }),
        ),
      },
      actions: { ...actions, onChange },
    });

    await advanceTo(user, 2);
    await user.click(screen.getByRole('button', { name: 'Sistema relacionado' }));
    await user.type(screen.getByPlaceholderText('Busque ou digite o nome do sistema'), 'paralegal');
    await user.click(screen.getByText('paralegal'));

    expect(onChange).toHaveBeenCalledWith('projectId', '2');
  });

  /* O sistema pode não estar na lista: a pessoa digita, e o id da lista é limpo. */
  it('takes a typed system that is not on the list', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    setup({
      data: {
        fields: { ...fields, area: field('sistema') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        systemProjects: [{ value: '1', label: 'paralegal' }],
      },
      actions: { ...actions, onChange },
    });

    await advanceTo(user, 2);
    await user.click(screen.getByRole('button', { name: 'Sistema relacionado' }));
    await user.type(screen.getByPlaceholderText('Busque ou digite o nome do sistema'), 'Planilha');
    await user.click(screen.getByRole('button', { name: 'Usar “Planilha”' }));

    expect(onChange).toHaveBeenCalledWith('projectId', '');
    expect(onChange).toHaveBeenCalledWith('customSystemName', 'Planilha');
  });

  it('moves past the problem step of a system ticket with no system chosen', async () => {
    const user = userEvent.setup();
    const onBlur = vi.fn();
    setup({
      data: {
        fields: { ...fields, area: field('sistema'), problemType: field('bug') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        systemProjects: [{ value: '1', label: 'paralegal' }],
      },
      actions: { ...actions, onBlur },
    });

    await advanceTo(user, 3);

    expect(screen.getByText('Descrição do problema')).toBeInTheDocument();
    expect(onBlur).not.toHaveBeenCalledWith('projectId');
  });

  // feliz
  it('picks the department from the HR list by searching', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    setup({
      data: {
        fields: { ...fields, department: field('') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        departmentOptions: [
          { value: 'Fiscal', label: 'Fiscal' },
          { value: 'Societário', label: 'Societário' },
        ],
      },
      actions: { ...actions, onChange },
    });

    await advanceTo(user, 2);
    await user.click(screen.getByRole('button', { name: 'Departamento' }));
    await user.type(screen.getByPlaceholderText('Buscar departamento…'), 'Soci');
    await user.click(screen.getByText('Societário'));

    expect(onChange).toHaveBeenCalledWith('department', 'Societário');
  });

  // triste
  it('never offers a typed department that HR does not have', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields: { ...fields, department: field('') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        departmentOptions: [{ value: 'Fiscal', label: 'Fiscal' }],
      },
    });

    await advanceTo(user, 2);
    await user.click(screen.getByRole('button', { name: 'Departamento' }));
    await user.type(screen.getByPlaceholderText('Buscar departamento…'), 'Inventado');

    expect(screen.queryByText(/^Usar/)).not.toBeInTheDocument();
  });

  // feliz
  it('moves forward and back between steps without losing what was typed elsewhere', async () => {
    const user = userEvent.setup();
    setup();

    await advanceTo(user, 3);
    expect(screen.getByLabelText(/descrição do problema/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /voltar/i }));
    expect(screen.getByText(/sobre o problema/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/descrição do problema/i)).not.toBeInTheDocument();
  });

  /* Reproduz o hook de verdade (`useOpenTicketModel`): cada `onChange` recalcula o campo e
     renderiza de novo, como o TanStack Form faz a cada tecla. É o que garante que o telefone
     acaba mascarado NA TELA, e não só no dado interno. */
  it('masks the WhatsApp number as the person types digits, and drops any letter', async () => {
    const user = userEvent.setup();
    let currentFields = { ...fields, contactPhone: field('') };

    function handleChange(name: OpenTicketField, value: string) {
      const nextValue = name === 'contactPhone' ? formatPhoneInput(value) : value;
      currentFields = { ...currentFields, [name]: field(nextValue) };
      rendered.rerender({
        data: {
          fields: currentFields,
          notifyWhatsapp: false,
          screenshotName: null,
          attachments: [],
          opened: null,
        },
        state: {},
        actions: { ...actions, onChange: handleChange },
      });
    }

    const rendered = render(OpenTicketForm, {
      props: {
        data: {
          fields: currentFields,
          notifyWhatsapp: false,
          screenshotName: null,
          attachments: [],
          opened: null,
        },
        state: {},
        actions: { ...actions, onChange: handleChange },
      },
    });

    /* A área já vem escolhida neste fixture — só precisa sair da etapa de cards. */
    await user.click(screen.getByRole('button', { name: /avançar/i }));

    const phoneInput = screen.getByLabelText(/seu whatsapp/i);
    await user.type(phoneInput, 'abc62999999999xyz');

    expect(phoneInput).toHaveValue('62 99999-9999');
  });

  it('reports the chosen screenshot on its own step, so the person can check what will be attached', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: 'erro.png',
        attachments: [],
        opened: null,
      },
    });

    await advanceTo(user, 3);

    expect(screen.getByText(/erro\.png/)).toBeInTheDocument();
  });

  it('lets the person remove the screenshot they chose', async () => {
    const user = userEvent.setup();
    const onScreenshotChange = vi.fn();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: 'erro.png',
        attachments: [],
        opened: null,
      },
      actions: { ...actions, onScreenshotChange },
    });

    await advanceTo(user, 3);
    await user.click(screen.getByRole('button', { name: /remover o print/i }));

    expect(onScreenshotChange).toHaveBeenCalledWith(null);
  });

  /* Quem tira print com PrtSc já tem a imagem copiada: Ctrl+V na etapa da descrição anexa. */
  it('attaches a screenshot pasted with Ctrl+V on the description step', async () => {
    const user = userEvent.setup();
    const onScreenshotChange = vi.fn();
    setup({ actions: { ...actions, onScreenshotChange } });

    await advanceTo(user, 3);
    window.dispatchEvent(pasteEvent([new File(['x'], 'image.png', { type: 'image/png' })]));

    expect(onScreenshotChange).toHaveBeenCalledWith(expect.any(File));
    expect(onScreenshotChange.mock.calls[0]?.[0].name).toMatch(/^print-colado-.+\.png$/);
  });

  // triste
  it('leaves pasted text alone and ignores a paste outside the description step', async () => {
    const user = userEvent.setup();
    const onScreenshotChange = vi.fn();
    setup({ actions: { ...actions, onScreenshotChange } });

    window.dispatchEvent(pasteEvent([new File(['x'], 'image.png', { type: 'image/png' })]));
    await advanceTo(user, 3);
    window.dispatchEvent(pasteEvent([]));

    expect(onScreenshotChange).not.toHaveBeenCalled();
  });

  it('asks to submit only from the last step', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    setup({ actions: { ...actions, onSubmit } });

    expect(screen.queryByRole('button', { name: /abrir chamado/i })).not.toBeInTheDocument();

    await advanceTo(user, 4);
    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  /* O protocolo é o único dado que a pessoa precisa levar daqui. */
  it('replaces the form with the protocol once the ticket was opened', () => {
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: { protocol: 'CH-0013', whatsAppLink: null },
      },
    });

    expect(screen.getByText('CH-0013')).toBeInTheDocument();
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
  });

  it('offers the WhatsApp link when the person asked to be notified', () => {
    setup({
      data: {
        fields,
        notifyWhatsapp: true,
        screenshotName: null,
        attachments: [],
        opened: { protocol: 'CH-0013', whatsAppLink: 'https://wa.me/5562999999999?text=oi' },
      },
    });

    expect(screen.getByRole('link', { name: /receber o protocolo no whatsapp/i })).toHaveAttribute(
      'href',
      'https://wa.me/5562999999999?text=oi',
    );
  });

  /* O bot já mandou: a tela avisa, e não oferece o link para a pessoa mandar a si mesma. */
  it('says the protocol was sent to WhatsApp instead of offering the link, when the bot sent it', () => {
    setup({
      data: {
        fields,
        notifyWhatsapp: true,
        screenshotName: null,
        attachments: [],
        opened: {
          protocol: 'CH-0013',
          whatsAppLink: 'https://wa.me/5562999999999?text=oi',
          isNoticeSent: true,
        },
      },
    });

    expect(screen.getByRole('status')).toHaveTextContent(
      'O protocolo e o link de acompanhamento vão chegar no seu WhatsApp.',
    );
    expect(screen.queryByRole('link', { name: /receber o protocolo/i })).not.toBeInTheDocument();
  });

  // triste
  it('shows each validation error next to its own field, never as a summary on top', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields: {
          ...fields,
          requesterName: field('', 'Informe seu nome'),
          contactPhone: field('99999', 'Informe o WhatsApp com DDD'),
        },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
    });

    await user.click(screen.getByRole('button', { name: /avançar/i }));

    expect(screen.getByText('Informe seu nome')).toBeInTheDocument();
    expect(screen.getByText('Informe o WhatsApp com DDD')).toBeInTheDocument();
  });

  /* Sem isso, a recusa só aparece na última etapa, sem dizer que o problema está lá atrás. */
  it('jumps back to the first step with an error after a failed submit attempt', async () => {
    const user = userEvent.setup();
    const { rerender } = setup();

    await advanceTo(user, 4);
    await user.click(screen.getByRole('button', { name: /abrir chamado/i }));

    /* Simula o hook de verdade devolvendo o erro depois da tentativa de envio. */
    await rerender({
      data: {
        fields: { ...fields, requesterName: field('', 'Informe seu nome') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
      state: {},
      actions,
    });

    expect(screen.getByLabelText(/seu nome/i)).toBeInTheDocument();
    expect(screen.getByText('Informe seu nome')).toBeInTheDocument();
  });

  /* Link vencido não trava ninguém: um aviso, e o formulário de sempre, com as três áreas. */
  it('warns that the WhatsApp link is no longer valid and keeps the normal form', () => {
    setup({ state: { inviteError: 'Este link não vale mais. Peça outro pelo WhatsApp.' } });

    expect(screen.getByRole('status')).toHaveTextContent(
      'Este link não vale mais. Peça outro pelo WhatsApp. Você ainda pode abrir o chamado por aqui.',
    );
    expect(screen.getByText('Sistema')).toBeInTheDocument();
  });

  it('offers to link other people on the last step', async () => {
    const user = userEvent.setup();
    const onWatchersChange = vi.fn();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        watcherIds: ['u-caio'],
        peopleOptions: [
          { id: 'u-caio', name: 'Caio Reis' },
          { id: 'u-dani', name: 'Dani Alves' },
        ],
      },
      actions: { ...actions, onWatchersChange },
    });

    await advanceTo(user, 4);
    // Já tem alguém vinculado: o campo vem aberto, sem precisar pedir.
    expect(screen.getByText('Quem mais acompanha')).toBeInTheDocument();
    const field = screen.getByRole('button', { name: /Pessoas vinculadas/ });
    expect(field).toHaveTextContent('Caio Reis');
    await user.click(field);
    await user.click(await screen.findByRole('checkbox', { name: /Caio Reis/ }));

    expect(onWatchersChange).toHaveBeenCalledWith([]);
  });

  // feliz
  it('keeps the link field closed until the person asks for it', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        watcherIds: [],
        peopleOptions: [{ id: 'u-caio', name: 'Caio Reis' }],
      },
      actions: { ...actions, onWatchersChange: vi.fn() },
    });

    await advanceTo(user, 4);
    expect(screen.queryByText('Quem mais acompanha')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Vincular outras pessoas' }));

    expect(screen.getByText('Quem mais acompanha')).toBeInTheDocument();
  });

  it('hides the link field when there is nobody to offer', async () => {
    const user = userEvent.setup();
    setup();

    await advanceTo(user, 4);

    expect(screen.queryByText('Vincular outras pessoas')).not.toBeInTheDocument();
  });

  /* Escolher com quem falar é opcional: sem opções para a área, o campo nem aparece. */
  it('hides the assignee choice when nobody is offered for the area', async () => {
    const user = userEvent.setup();
    setup();

    await advanceTo(user, 4);

    expect(screen.queryByText('Com quem você quer falar?')).not.toBeInTheDocument();
  });

  it('shows the server refusal on the last step without throwing away what was typed', async () => {
    const user = userEvent.setup();
    setup({ state: { error: 'O print precisa ser uma imagem (PNG, JPG ou WEBP).' } });

    await advanceTo(user, 4);

    expect(screen.getByText(/o print precisa ser uma imagem/i)).toBeInTheDocument();

    /* Voltar não é reiniciar: o que foi digitado numa etapa anterior continua lá. */
    await user.click(screen.getByRole('button', { name: /voltar/i }));
    expect(screen.getByLabelText(/descrição do problema/i)).toHaveValue(
      'A impressora não puxa papel.',
    );
  });

  it('blocks the fields while submitting, so two clicks do not open two tickets', () => {
    setup({ state: { isSubmitting: true } });

    expect(screen.getByRole('button', { name: 'Infraestrutura' })).toBeDisabled();
  });

  /* Trocar de área nasce vazia de propósito (ver `use-open-ticket`): é a primeira escolha de
     verdade, não um padrão escondido. */
  it('does not move past the area step until a card is chosen', async () => {
    const user = userEvent.setup();
    const onBlur = vi.fn();
    setup({
      data: {
        fields: { ...fields, area: field('', 'Escolha a área do chamado') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
      actions: { ...actions, onBlur },
    });

    await user.click(screen.getByRole('button', { name: /avançar/i }));

    expect(onBlur).toHaveBeenCalledWith('area');
    expect(screen.getByText('Escolha a área do chamado')).toBeInTheDocument();
    expect(screen.queryByLabelText(/seu nome/i)).not.toBeInTheDocument();
  });

  // feliz
  /* Outro chamado é um formulário novo: começa da escolha da área, não da última etapa. */
  it('starts another ticket from the area step, not from the last one', async () => {
    const user = userEvent.setup();
    const onOpenAnother = vi.fn();
    const base = { notifyWhatsapp: false, screenshotName: null, attachments: [] };
    const { rerender } = setup({ actions: { ...actions, onOpenAnother } });
    await advanceTo(user, 4);

    await rerender({
      data: { ...base, fields, opened: { protocol: 'CH-0013', whatsAppLink: null } },
    });
    await user.click(screen.getByRole('button', { name: /abrir outro chamado/i }));
    await rerender({ data: { ...base, fields: { ...fields, area: field('') }, opened: null } });

    expect(onOpenAnother).toHaveBeenCalledOnce();
    expect(screen.getByText('Etapa 1 de 5')).toBeInTheDocument();
  });

  // triste
  /* O formulário zerado não tem área: a tela não pode quebrar ao montar a etapa do problema. */
  it('does not break the problem step when the area is cleared', async () => {
    const user = userEvent.setup();
    const base = { notifyWhatsapp: false, screenshotName: null, attachments: [], opened: null };
    const { rerender } = setup();
    await advanceTo(user, 2);

    await rerender({ data: { ...base, fields: { ...fields, area: field('') } } });

    expect(screen.getByText('Etapa 3 de 5')).toBeInTheDocument();
  });

  /* Sem o link, o botão não aparece: ter o telefone não é autorização para usá-lo. */
  it('hides the WhatsApp button when there is no link to offer', () => {
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: { protocol: 'CH-0013', whatsAppLink: null },
      },
    });

    expect(screen.queryByRole('link', { name: /whatsapp/i })).not.toBeInTheDocument();
  });
});

function pasteEvent(files: File[]): Event {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files } });
  return event;
}

describe('pastedImage', () => {
  // feliz
  it('names the pasted image after the time it was pasted', () => {
    const image = pastedImage(
      { files: [new File(['x'], 'image.png', { type: 'image/png' })] } as unknown as DataTransfer,
      new Date(2026, 9, 27, 14, 5, 9),
    );

    expect(image?.name).toBe('print-colado-14-05-09.png');
    expect(image?.type).toBe('image/png');
  });

  // triste
  it('finds no image in a clipboard with only a document or nothing at all', () => {
    const pdf = new File(['x'], 'nota.pdf', { type: 'application/pdf' });

    expect(pastedImage({ files: [pdf] } as unknown as DataTransfer)).toBeNull();
    expect(pastedImage(null)).toBeNull();
  });
});

describe('AzuosOpenTicketForm — every field reports to the model', () => {
  /* No jsdom o balão existe mas fica oculto: a lista aberta é a última com campo de busca. */
  const pickOption = async (trigger: RegExp | string, label: string) => {
    await userEvent.click(screen.getByRole('button', { name: trigger }));
    const popup = await waitFor(() => {
      const open = [...document.querySelectorAll('[data-slot="popover-content"]')].at(-1);
      expect(open).toBeTruthy();
      return open as HTMLElement;
    });
    await fireEvent.click(within(popup).getByText(label, { exact: true }));
  };

  // feliz
  it('types the name, the phone and the AnyDesk id, and picks type and urgency', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onChange).mockClear();
    vi.mocked(actions.onBlur).mockClear();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        departmentOptions: [{ value: 'financeiro', label: 'Financeiro' }],
      },
    });

    await advanceTo(user, 1);
    await user.type(screen.getByRole('textbox', { name: /Seu nome/ }), '!');
    await user.tab();
    expect(actions.onChange).toHaveBeenCalledWith('requesterName', expect.any(String));
    expect(actions.onBlur).toHaveBeenCalledWith('requesterName');
    await user.type(screen.getByRole('textbox', { name: /Seu WhatsApp/ }), '1');
    await user.tab();
    expect(actions.onChange).toHaveBeenCalledWith(
      'contactPhone',
      expect.stringContaining('62 99999-9999'),
    );
    expect(actions.onBlur).toHaveBeenCalledWith('contactPhone');

    await advanceTo(user, 1);
    await user.click(screen.getByRole('button', { name: 'Alta' }));
    expect(actions.onChange).toHaveBeenCalledWith('priority', 'high');
    await pickOption('Tipo de problema', 'Internet / Rede');
    expect(actions.onChange).toHaveBeenCalledWith('problemType', expect.any(String));
    await pickOption('Departamento', 'Financeiro');
    expect(actions.onChange).toHaveBeenCalledWith('department', 'financeiro');
    await user.type(screen.getByRole('textbox', { name: /AnyDesk/ }), '1');
    await user.tab();
    expect(actions.onChange).toHaveBeenCalledWith('anydeskId', '1');
    expect(actions.onBlur).toHaveBeenCalledWith('anydeskId');
  });

  // feliz
  it('types the description and chooses the screenshot through the file field', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onChange).mockClear();
    vi.mocked(actions.onScreenshotChange).mockClear();
    setup({ state: { screenshotError: 'A imagem é grande demais.' } });

    await advanceTo(user, 3);
    await user.type(screen.getByRole('textbox', { name: /Descrição do problema/ }), '!');
    await user.tab();
    expect(actions.onChange).toHaveBeenCalledWith('description', 'A impressora não puxa papel.!');
    expect(actions.onBlur).toHaveBeenCalledWith('description');
    expect(screen.getByRole('alert')).toHaveTextContent('A imagem é grande demais.');

    const input = document.getElementById('screenshot') as HTMLInputElement;
    const file = new File(['x'], 'erro.png', { type: 'image/png' });
    await user.upload(input, file);
    expect(actions.onScreenshotChange).toHaveBeenCalledWith(file);
    expect(input.value).toBe('');
  });

  // feliz
  it('clears the chosen system and explains the link to the issue', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onChange).mockClear();
    setup({
      data: {
        fields: { ...fields, area: field('sistema'), projectId: field('1') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        systemProjects: [{ value: '1', label: 'Portal' }],
      },
    });

    await advanceTo(user, 2);
    expect(screen.getByText(/será vinculado a uma Issue/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Deixar sem sistema' }));
    expect(actions.onChange).toHaveBeenCalledWith('projectId', '');
    expect(actions.onChange).toHaveBeenCalledWith('customSystemName', '');
  });

  // triste
  it('shows the system error, then the loading failure of the list', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields: {
          ...fields,
          area: field('sistema'),
          customSystemName: field('Planilha', 'Nome grande demais'),
        },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
      state: { systemProjectsError: 'Não consegui carregar os sistemas.' },
    });
    await advanceTo(user, 2);
    expect(screen.getByText('Nome grande demais')).toBeInTheDocument();
    expect(screen.queryByText('Não consegui carregar os sistemas.')).not.toBeInTheDocument();

    cleanup();
    setup({
      data: {
        fields: { ...fields, area: field('sistema') },
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
      },
      state: {
        systemProjectsError: 'Não consegui carregar os sistemas.',
        systemProjectsLoading: true,
      },
    });
    await advanceTo(user, 2);
    expect(screen.getByText('Não consegui carregar os sistemas.')).toBeInTheDocument();
  });

  // feliz
  it('keeps the name locked when it came from the account and picks an attendant from the list', async () => {
    const user = userEvent.setup();
    vi.mocked(actions.onChange).mockClear();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        assignees: ['Ana', 'Bia', 'Caio', 'Dani', 'Edu'].map((name) => ({
          value: `u-${name}`,
          label: name,
        })),
      },
      state: { isNameLocked: true },
    });
    await advanceTo(user, 1);
    expect(screen.getByRole('textbox', { name: /Seu nome/ })).toBeDisabled();
    await advanceTo(user, 3);
    await user.click(screen.getByRole('combobox', { name: /responsável pelo chamado/i }));
    await user.click(await screen.findByRole('option', { name: /Caio/ }));
    expect(actions.onChange).toHaveBeenCalledWith('assigneeId', 'u-Caio');
  });
});

describe('AzuosOpenTicketForm — the system card, Enter on the last step and the notice toggle', () => {
  // feliz
  it('keeps the chosen system when the area picked is Sistema', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    setup({ actions: { ...actions, onChange } });

    await user.click(screen.getByRole('button', { name: /^Sistema/ }));

    expect(onChange).toHaveBeenCalledWith('area', 'sistema');
    expect(onChange).not.toHaveBeenCalledWith('projectId', '');
  });

  it('submits with Enter on the last step and shows the notice switched on', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    setup({
      data: { fields, notifyWhatsapp: true, screenshotName: null, attachments: [], opened: null },
      actions: { ...actions, onSubmit },
    });

    await advanceTo(user, 4);
    const toggle = screen.getByRole('switch');
    expect(toggle).toHaveAttribute('aria-checked', 'true');
    await fireEvent.submit(toggle.closest('form')!);

    expect(onSubmit).toHaveBeenCalledOnce();
  });

  // triste
  it('hands over no screenshot when the file dialog is closed empty', async () => {
    const user = userEvent.setup();
    const onScreenshotChange = vi.fn();
    setup({ actions: { ...actions, onScreenshotChange } });

    await advanceTo(user, 3);
    await fireEvent.change(document.getElementById('screenshot') as HTMLInputElement);

    expect(onScreenshotChange).toHaveBeenCalledWith(null);
  });
});

describe('AzuosOpenTicketForm — linking people before anyone was linked', () => {
  // feliz
  it('opens the link field with nobody chosen yet', async () => {
    const user = userEvent.setup();
    setup({
      data: {
        fields,
        notifyWhatsapp: false,
        screenshotName: null,
        attachments: [],
        opened: null,
        peopleOptions: [{ id: 'u-caio', name: 'Caio Reis' }],
      },
      actions: { ...actions, onWatchersChange: vi.fn() },
    });

    await advanceTo(user, 4);
    await user.click(screen.getByRole('button', { name: 'Vincular outras pessoas' }));

    expect(screen.getByText('Quem mais acompanha')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pessoas vinculadas/ })).toHaveTextContent(
      'Escolha as pessoas',
    );
  });
});
