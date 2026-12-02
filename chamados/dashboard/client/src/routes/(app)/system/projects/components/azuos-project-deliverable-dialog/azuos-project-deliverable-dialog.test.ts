import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { type SoftwareProjectDeliverableFormModel } from '$lib/hooks/use-software-project-deliverable-form/use-software-project-deliverable-form.svelte';
import DeliverableDialog from './azuos-project-deliverable-dialog.svelte';

function makeModel(
  over: Partial<{
    mode: 'create' | 'edit';
    error: string | null;
    title: string;
  }> = {},
): SoftwareProjectDeliverableFormModel {
  return {
    data: {
      mode: over.mode ?? 'create',
      fields: {
        title: { value: over.title ?? '', error: null },
        description: { value: '', error: null },
        status: { value: 'in_progress', error: null },
        dueDate: { value: '2026-12-10', error: null },
        ownerId: { value: 'u-ana', error: null },
      },
      people: [
        { id: 'u-ana', name: 'Ana Exemplo', photo: null },
        { id: 'u-bruno', name: 'Bruno Teste', photo: null },
      ],
    },
    state: {
      isSubmitting: false,
      isDeleting: false,
      error: over.error ?? null,
    },
    actions: {
      onChange: vi.fn(),
      onBlur: vi.fn(),
      onSubmit: vi.fn(),
      onDelete: vi.fn(),
    },
  };
}

describe('AzuosProjectDeliverableDialog', () => {
  // feliz
  it('renders fields, updates title and saves a new deliverable', async () => {
    const model = makeModel();
    render(DeliverableDialog, {
      props: { open: true, projectName: 'Paralegal', model, onClose: vi.fn() },
    });

    expect(screen.getByText('Nova entrega')).toBeInTheDocument();
    expect(screen.getByText('Paralegal')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Excluir' })).not.toBeInTheDocument();

    await userEvent.type(screen.getByRole('textbox', { name: /Título da entrega/ }), 'A');
    expect(model.actions.onChange).toHaveBeenCalledWith('title', 'A');

    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }));
    expect(model.actions.onSubmit).toHaveBeenCalledOnce();
  });

  // feliz
  it('offers delete action when editing an existing deliverable', async () => {
    const model = makeModel({ mode: 'edit', title: 'Entrega pronta' });
    render(DeliverableDialog, {
      props: { open: true, projectName: 'Paralegal', model, onClose: vi.fn() },
    });

    expect(screen.getByText('Editar entrega')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Excluir' }));
    expect(model.actions.onDelete).toHaveBeenCalledOnce();
  });

  // triste
  it('displays server errors and closes on cancel', async () => {
    const onClose = vi.fn();
    render(DeliverableDialog, {
      props: { open: true, model: makeModel({ error: 'Falha ao salvar entrega.' }), onClose },
    });

    expect(screen.getByText('Falha ao salvar entrega.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onClose).toHaveBeenCalledOnce();
  });
});
