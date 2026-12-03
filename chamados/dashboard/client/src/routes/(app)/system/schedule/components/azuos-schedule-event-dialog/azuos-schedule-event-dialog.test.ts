import { fireEvent, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import ScheduleEventDialog, { SWATCHES, swatchOf } from './azuos-schedule-event-dialog.svelte';
import { type ScheduleEventTasksModel } from '$lib/hooks/use-schedule-event-tasks/use-schedule-event-tasks.svelte';
import { type SoftwareScheduleFormModel } from '$lib/hooks/use-software-schedule-form/use-software-schedule-form.svelte';

function createMockModel(
  overrides?: Partial<SoftwareScheduleFormModel>,
): SoftwareScheduleFormModel {
  return {
    data: {
      mode: 'create',
      fields: {
        kind: { value: 'appointment', error: null },
        title: { value: 'Deploy Portal v2', error: null },
        category: { value: 'deploy', error: null },
        color: { value: 'blue', error: null },
        date: { value: '2026-10-18', error: null },
        startTime: { value: '09:00', error: null },
        endTime: { value: '10:00', error: null },
        projectId: { value: '', error: null },
        note: { value: '', error: null },
      },
      ...overrides?.data,
    },
    state: {
      isSubmitting: false,
      error: null,
      ...overrides?.state,
    },
    actions: {
      onChange: vi.fn(),
      onBlur: vi.fn(),
      onSubmit: vi.fn(),
      ...overrides?.actions,
    },
  };
}

describe('AzuosScheduleEventDialog', () => {
  it('shows deletion errors inside the open dialog', () => {
    render(ScheduleEventDialog, {
      props: {
        open: true,
        model: createMockModel(),
        projects: [],
        onClose: vi.fn(),
        deleteError: 'Não foi possível excluir o compromisso.',
      },
    });
    expect(screen.getByRole('alert')).toHaveTextContent('Não foi possível excluir o compromisso.');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('renders modal when open', () => {
    const model = createMockModel();
    render(ScheduleEventDialog, {
      props: {
        open: true,
        model,
        projects: [],
        onClose: vi.fn(),
      },
    });

    expect(screen.getByText('Novo Compromisso')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /Título do compromisso/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Data' })).toHaveTextContent('18 de out. de 2026');
    expect(screen.getByLabelText(/^Início/)).toHaveValue('09:00');
    expect(screen.getByLabelText(/^Fim/)).toHaveValue('10:00');
  });

  it('calls onClose when close button is clicked', async () => {
    const onClose = vi.fn();
    const model = createMockModel();
    render(ScheduleEventDialog, {
      props: {
        open: true,
        model,
        projects: [],
        onClose,
      },
    });

    const closeBtn = screen.getByRole('button', { name: 'Fechar diálogo' });
    await userEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalled();
  });

  // feliz
  it('asks only for the time and the description when it is a record', () => {
    const model = createMockModel();
    model.data.fields.kind = { value: 'record', error: null };
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    expect(screen.getByText('Novo Registro')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Hora/)).toHaveValue('09:00');
    expect(screen.queryByLabelText(/^Fim/)).not.toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Descrição' }).tagName).toBe('TEXTAREA');
    expect(screen.getByRole('button', { name: 'Salvar registro' })).toBeInTheDocument();
  });

  // triste
  it('shows the title error and the save error so the person knows what to fix', () => {
    const model = createMockModel({
      state: { isSubmitting: false, error: 'Não foi possível falar com o servidor.' },
    });
    model.data.fields.title = { value: '', error: 'Informe o título do compromisso' };
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    expect(screen.getByText('Informe o título do compromisso')).toBeInTheDocument();
    expect(screen.getByText('Não foi possível falar com o servidor.')).toBeInTheDocument();
  });

  // feliz
  it('switches between appointment and record', async () => {
    const model = createMockModel();
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    await userEvent.click(screen.getByRole('button', { name: 'Registro' }));

    expect(model.actions.onChange).toHaveBeenCalledWith('kind', 'record');
  });
});

describe('swatchOf', () => {
  // feliz
  it('offers all eight colors, none repeated', () => {
    const dots = SWATCHES.map((swatch) => swatch.dotClass);

    expect(SWATCHES).toHaveLength(8);
    expect(new Set(dots).size).toBe(dots.length);
  });

  // feliz
  it('paints pink as pink and amber as yellow — the colors their names promise', () => {
    expect(swatchOf('rose')).toMatchObject({ label: 'Rosa', dotClass: 'bg-chart-4' });
    expect(swatchOf('rose').dotClass).not.toBe(swatchOf('red').dotClass);
    expect(swatchOf('amber')).toMatchObject({ label: 'Amarelo', dotClass: 'bg-warning' });
    expect(swatchOf('indigo').dotClass).not.toBe(swatchOf('purple').dotClass);
  });

  // triste
  it('falls back to blue for an unknown color', () => {
    expect(swatchOf('chartreuse').label).toBe('Azul');
  });
});

describe('AzuosScheduleEventDialog color', () => {
  // feliz
  it('marks the chosen swatch and names it next to the label', () => {
    const model = createMockModel();
    model.data.fields.color.value = 'rose';
    render(ScheduleEventDialog, {
      props: { open: true, model, projects: [], onClose: vi.fn() },
    });

    expect(screen.getByRole('button', { name: 'Rosa' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Amarelo' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText(/· Rosa/)).toBeInTheDocument();
  });

  // triste
  it('marks only one swatch even for a color it does not know', () => {
    const model = createMockModel();
    model.data.fields.color.value = 'chartreuse';
    render(ScheduleEventDialog, {
      props: { open: true, model, projects: [], onClose: vi.fn() },
    });

    const pressed = screen
      .getAllByRole('button')
      .filter((button) => button.getAttribute('aria-pressed') === 'true');
    expect(pressed.map((button) => button.getAttribute('aria-label'))).toContain('Azul');
  });
});

describe('AzuosScheduleEventDialog — editing the fields', () => {
  const project = {
    id: 1,
    name: 'Azuos Ticket',
    description: null,
    repositoryUrl: 'https://github.com/example/ticket',
    status: 'active' as const,
    color: 'blue' as const,
    githubRepoOwner: null,
    githubRepoName: null,
    responsibleId: null,
    responsibleName: null,
    openTicketsCount: 0,
    pullRequestsCount: 0,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: null,
    archive: null,
  };

  const pickFromCombobox = async (trigger: string, placeholder: string, label: string) => {
    await userEvent.click(screen.getByRole('button', { name: trigger }));
    const search = await screen.findByPlaceholderText(placeholder);
    const popup = search.closest('[data-slot="popover-content"]') as HTMLElement;
    await fireEvent.click(within(popup).getByText(label, { exact: true }));
  };

  // feliz
  it('reports every typed field to the model and submits the form', async () => {
    const model = createMockModel();
    render(ScheduleEventDialog, { props: { open: true, model, onClose: vi.fn() } });

    const title = screen.getByRole('textbox', { name: /Título do compromisso/ });
    await userEvent.type(title, '!');
    await userEvent.tab();
    expect(model.actions.onChange).toHaveBeenCalledWith('title', 'Deploy Portal v2!');
    expect(model.actions.onBlur).toHaveBeenCalledWith('title');

    const note = screen.getByRole('textbox', { name: 'Descrição' });
    await userEvent.type(note, 'Levar o checklist');
    await userEvent.tab();
    expect(model.actions.onChange).toHaveBeenCalledWith('note', expect.stringContaining('L'));
    expect(model.actions.onBlur).toHaveBeenCalledWith('note');

    await userEvent.click(screen.getByRole('button', { name: 'Verde' }));
    expect(model.actions.onChange).toHaveBeenCalledWith('color', 'green');

    await userEvent.click(screen.getByRole('button', { name: 'Salvar compromisso' }));
    expect(model.actions.onSubmit).toHaveBeenCalledOnce();
    /* Sem sistemas cadastrados, o campo de vínculo nem aparece. */
    expect(screen.queryByRole('button', { name: 'Sistema vinculado' })).not.toBeInTheDocument();
  });

  // feliz
  it('links a category and a project through the comboboxes', async () => {
    const model = createMockModel();
    model.data.fields.projectId = { value: null as unknown as string, error: null };
    render(ScheduleEventDialog, {
      props: { open: true, model, projects: [project], onClose: vi.fn() },
    });

    await pickFromCombobox('Categoria do compromisso', 'Buscar categoria…', 'Geral');
    expect(model.actions.onChange).toHaveBeenCalledWith('category', 'other');

    await pickFromCombobox('Sistema vinculado', 'Buscar sistema…', 'Azuos Ticket');
    expect(model.actions.onChange).toHaveBeenCalledWith('projectId', '1');
  });

  // feliz
  it('passes the chosen date and times to the model', async () => {
    const model = createMockModel();
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    await userEvent.click(screen.getByRole('button', { name: 'Data' }));
    const day = await screen.findByText('20', { selector: '[data-bits-day]' });
    await userEvent.click(day);
    expect(model.actions.onChange).toHaveBeenCalledWith('date', '2026-10-20');
    expect(model.actions.onBlur).toHaveBeenCalledWith('date');

    const start = screen.getByLabelText(/^Início/);
    await fireEvent.input(start, { target: { value: '09:30' } });
    await fireEvent.blur(start);
    expect(model.actions.onChange).toHaveBeenCalledWith('startTime', '09:30');
    expect(model.actions.onBlur).toHaveBeenCalledWith('startTime');

    const end = screen.getByLabelText(/^Fim/);
    await fireEvent.input(end, { target: { value: '10:00' } });
    await fireEvent.blur(end);
    expect(model.actions.onChange).toHaveBeenCalledWith('endTime', '10:00');
    expect(model.actions.onBlur).toHaveBeenCalledWith('endTime');
  });

  // triste
  it('announces an invalid date next to the field', () => {
    const model = createMockModel();
    model.data.fields.date = { value: '', error: 'Informe a data' };
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    expect(screen.getByRole('alert')).toHaveTextContent('Informe a data');
    expect(screen.getByRole('button', { name: 'Data' })).toHaveAttribute('aria-invalid', 'true');
  });

  // feliz
  it('offers to delete an existing appointment', async () => {
    const onDelete = vi.fn();
    const model = createMockModel({ data: { mode: 'edit' } as never });
    render(ScheduleEventDialog, {
      props: { open: true, model, projects: [], onClose: vi.fn(), onDelete },
    });

    expect(screen.getByText('Editar Compromisso')).toBeInTheDocument();
    expect(
      screen.getByText('Atualize as informações do agendamento técnico no cronograma.'),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Excluir compromisso' }));
    expect(onDelete).toHaveBeenCalledOnce();
  });

  // triste
  it('blocks the delete button while deleting or saving', () => {
    const model = createMockModel({
      data: { mode: 'edit' } as never,
      state: { isSubmitting: true, error: null },
    });
    render(ScheduleEventDialog, {
      props: {
        open: true,
        model,
        projects: [],
        onClose: vi.fn(),
        onDelete: vi.fn(),
        isDeleting: true,
      },
    });

    expect(screen.getByRole('button', { name: 'Excluindo…' })).toBeDisabled();
  });

  // triste
  it('does not offer deletion when nobody handles it', () => {
    const model = createMockModel({ data: { mode: 'edit' } as never });
    render(ScheduleEventDialog, { props: { open: true, model, projects: [], onClose: vi.fn() } });

    expect(screen.queryByRole('button', { name: /Excluir/ })).not.toBeInTheDocument();
  });

  // feliz
  it('shows linked Sistema tasks, searches new ones, links and unlinks them', async () => {
    const linkedTask = { id: 51, title: 'Validar homologação', status: 'open' as const, linkId: 12 };
    const foundTask = { id: 52, title: 'Publicar release', status: 'open' as const, linkId: null };
    const tasks: ScheduleEventTasksModel = {
      data: { linked: [linkedTask], term: '', results: [foundTask] },
      state: { isLoading: false, isSearching: false, isMutating: false, error: null },
      actions: {
        onTermChange: vi.fn(),
        onSearch: vi.fn(),
        onLink: vi.fn(),
        onUnlink: vi.fn(),
        onFlushPending: vi.fn(),
      },
    };
    render(ScheduleEventDialog, {
      props: { open: true, model: createMockModel(), projects: [], tasks, onClose: vi.fn() },
    });

    expect(screen.getByRole('link', { name: 'Validar homologação' })).toHaveAttribute(
      'href',
      '/system/tasks/51',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Desvincular Validar homologação' }));
    expect(tasks.actions.onUnlink).toHaveBeenCalledWith(linkedTask);

    await userEvent.type(screen.getByRole('textbox', { name: 'Vincular tarefa de Sistema' }), 'release{Enter}');
    expect(tasks.actions.onSearch).toHaveBeenCalled();

    await userEvent.click(screen.getByRole('button', { name: /Publicar release/ }));
    expect(tasks.actions.onLink).toHaveBeenCalledWith(foundTask);
  });

  // triste
  it('shows the task linking error inside the schedule dialog', () => {
    const tasks: ScheduleEventTasksModel = {
      data: { linked: [], term: '', results: [] },
      state: { isLoading: false, isSearching: false, isMutating: false, error: 'Falha ao vincular tarefa.' },
      actions: {
        onTermChange: vi.fn(),
        onSearch: vi.fn(),
        onLink: vi.fn(),
        onUnlink: vi.fn(),
        onFlushPending: vi.fn(),
      },
    };
    render(ScheduleEventDialog, {
      props: { open: true, model: createMockModel(), projects: [], tasks, onClose: vi.fn() },
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao vincular tarefa.');
  });
});
