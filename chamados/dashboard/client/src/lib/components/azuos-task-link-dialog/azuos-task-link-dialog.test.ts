import { type TaskLinkKind } from '@template/shared/domain/task-flow.util';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TaskLinkDialog from './azuos-task-link-dialog.svelte';

function setup(
  over: {
    kind?: TaskLinkKind;
    selectedIds?: number[];
    options?: { id: number; label: string }[];
    hasMoreOptions?: boolean;
    isSearching?: boolean;
    kinds?: readonly TaskLinkKind[];
  } = {},
) {
  const actions = {
    onKindChange: vi.fn(),
    onSearch: vi.fn(),
    onToggle: vi.fn(),
    onConfirm: vi.fn(),
    onClose: vi.fn(),
  };
  render(TaskLinkDialog, {
    props: {
      data: {
        kind: over.kind ?? 'computer',
        term: '',
        options: over.options ?? [
          { id: 2, label: 'Computador 02' },
          { id: 3, label: 'Computador 03' },
        ],
        hasMoreOptions: over.hasMoreOptions,
        selectedIds: over.selectedIds ?? [],
        kinds: over.kinds,
      },
      state: { isOpen: true, isSearching: over.isSearching },
      actions,
    },
  });
  return actions;
}

describe('AzuosTaskLinkDialog', () => {
  // feliz
  it('switches the kind, searches, marks several and links them', async () => {
    const actions = setup({ selectedIds: [2] });

    await userEvent.click(screen.getByRole('button', { name: 'Chamado' }));
    expect(actions.onKindChange).toHaveBeenCalledWith('ticket');
    await userEvent.type(screen.getByLabelText('Buscar'), 'x');
    expect(actions.onSearch).toHaveBeenCalledWith('x');
    await userEvent.click(screen.getByLabelText('Computador 03'));
    expect(actions.onToggle).toHaveBeenCalledWith(3);
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(actions.onConfirm).toHaveBeenCalled();
  });

  // triste
  it('does not link with nothing marked, and says when the search finds nothing', () => {
    setup({ options: [] });

    expect(screen.getByRole('button', { name: 'Aplicar' })).toBeDisabled();
    expect(screen.getByText('Nenhuma máquina encontrada')).toBeInTheDocument();
  });

  // feliz
  it('in the system module, offers ticket, schedule event, project and deliverable with truncation notice', async () => {
    const actions = setup({
      kind: 'ticket',
      kinds: ['ticket', 'schedule_event', 'project', 'project_deliverable'],
      options: [{ id: 7, label: '10/12/2026 · Janela de deploy' }],
      hasMoreOptions: true,
    });

    expect(screen.getByRole('button', { name: 'Chamado' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cronograma' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Projeto' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Entrega do projeto' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Computador' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Peça' })).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mostrando os primeiros resultados. Refine a busca para encontrar outros itens.',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Cronograma' }));
    expect(actions.onKindChange).toHaveBeenCalledWith('schedule_event');
  });
});
