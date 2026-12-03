import { type TaskLinkKind } from '@template/shared/domain/task-flow.util';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TaskFormDialog from './azuos-task-form-dialog.svelte';

const empty = { value: '', error: null };

function setup(over: { titleError?: string; kinds?: readonly TaskLinkKind[] } = {}) {
  const actions = {
    onChange: vi.fn(),
    onPeopleChange: vi.fn(),
    onAddStep: vi.fn(),
    onRenameStep: vi.fn(),
    onRemoveStep: vi.fn(),
    onAddLink: vi.fn(),
    onRemoveLink: vi.fn(),
    searchLinkOptions: vi.fn().mockResolvedValue([{ id: 56, label: 'CH-0056 · Marta' }]),
    onSubmit: vi.fn(),
    onClose: vi.fn(),
  };
  render(TaskFormDialog, {
    props: {
      data: {
        mode: 'create',
        fields: {
          title: { value: '', error: over.titleError ?? null },
          description: empty,
          ownerId: { value: 'person-ana', error: null },
          startDate: { value: '2026-11-23', error: null },
          dueDate: empty,
          dueTime: empty,
        },
        people: [{ id: 'person-ana', name: 'Ana Prado', photo: null }],
        peopleIds: [],
        steps: [],
        links: [],
        kinds: over.kinds,
      },
      state: { isOpen: true },
      actions,
    },
  });
  return actions;
}

describe('AzuosTaskFormDialog', () => {
  // feliz
  it('adds a step with Enter, finds something to link and submits', async () => {
    const actions = setup();

    await userEvent.type(screen.getByRole('textbox', { name: 'Nova etapa' }), 'Comprar{Enter}');
    expect(actions.onAddStep).toHaveBeenCalledWith('Comprar');

    await userEvent.type(
      screen.getByRole('textbox', { name: 'Buscar o item para vincular' }),
      'marta{Enter}',
    );
    await userEvent.click(await screen.findByRole('button', { name: 'CH-0056 · Marta' }));
    expect(actions.onAddLink).toHaveBeenCalledWith({
      kind: 'ticket',
      targetId: 56,
      label: 'CH-0056 · Marta',
    });

    await userEvent.click(screen.getByRole('button', { name: 'Criar tarefa' }));
    expect(actions.onSubmit).toHaveBeenCalled();
  });

  // triste
  it('shows the field error that comes ready from the model', () => {
    setup({ titleError: 'Dê um título à tarefa' });

    expect(screen.getByText('Dê um título à tarefa')).toBeInTheDocument();
  });

  // feliz
  it('uses the computer dialog and adds its draft links only after applying', async () => {
    const actions = setup();
    actions.searchLinkOptions.mockResolvedValue([{ id: 3, label: 'Máquina da recepção' }]);
    await userEvent.click(screen.getByRole('button', { name: 'Tipo de vínculo' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Computador' }));
    await userEvent.click(screen.getByRole('button', { name: 'Escolher computadores' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Máquina da recepção' }));
    expect(actions.onAddLink).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(actions.onAddLink).toHaveBeenCalledWith({ kind: 'computer', targetId: 3, label: 'Máquina da recepção' });
  });

  // feliz
  it('offers date-only quick deadline presets without a dueTime field', async () => {
    const actions = setup();

    expect(screen.queryByLabelText('Hora do prazo')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Amanhã' }));
    expect(actions.onChange).toHaveBeenCalledWith(
      'dueDate',
      expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
    );
  });

  // feliz
  it('lets system module tasks link schedule events, projects and deliverables and signals truncated results', async () => {
    const actions = setup({
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
    });
    actions.searchLinkOptions.mockResolvedValue({
      options: [{ id: 14, label: '10/12/2026 · Janela de deploy (Paralegal)' }],
      hasMore: true,
    });

    expect(
      screen.getByText('Vincule a chamados, itens do cronograma, projetos e entregas.'),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tipo de vínculo' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cronograma' }));
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }));
    await userEvent.click(
      await screen.findByRole('button', { name: '10/12/2026 · Janela de deploy (Paralegal)' }),
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mostrando os primeiros resultados. Refine a busca para encontrar outros itens.',
    );

    expect(actions.onAddLink).toHaveBeenCalledWith({
      kind: 'schedule_event',
      targetId: 14,
      label: '10/12/2026 · Janela de deploy (Paralegal)',
    });
  });
});
