import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TasksSection from './azuos-schedule-event-tasks-section.svelte';

describe('AzuosScheduleEventTasksSection', () => {
  // feliz
  it('selects tasks through the search dialog, shows clickable links and unlinks on click', async () => {
    const linked = [
      { id: 51, title: 'Validar homologação', status: 'open' as const, linkId: 12 },
    ];
    const available = [
      ...linked,
      { id: 52, title: 'Publicar release', status: 'open' as const, linkId: null },
    ];
    const actions = { onSelectionChange: vi.fn(), onUnlink: vi.fn() };

    render(TasksSection, {
      props: {
        data: { linked, available, selectedIds: ['51'], hasMoreAvailable: true },
        state: { isLoading: false, isMutating: false, error: null },
        actions,
      },
    });

    expect(screen.getByRole('link', { name: 'Validar homologação' })).toHaveAttribute(
      'href',
      '/system/tasks/51',
    );
    expect(screen.getByRole('status')).toHaveTextContent(
      'Mostrando as primeiras tarefas de Sistema carregadas.',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' }));
    await userEvent.click(await screen.findByRole('checkbox', { name: 'Publicar release' }));
    await userEvent.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(actions.onSelectionChange).toHaveBeenCalledWith(['51', '52']);

    /* O diálogo fechado deixa `pointer-events: none` no body por um instante no jsdom. */
    await userEvent.setup({ pointerEventsCheck: 0 }).click(
      screen.getByRole('button', { name: 'Desvincular Validar homologação' }),
    );
    expect(actions.onUnlink).toHaveBeenCalledWith(linked[0]);
  });

  // triste
  it('shows errors inline and disables actions while mutating', () => {
    const linked = [
      { id: 51, title: 'Validar homologação', status: 'open' as const, linkId: 12 },
    ];

    render(TasksSection, {
      props: {
        data: { linked, available: linked, selectedIds: ['51'] },
        state: { isLoading: false, isMutating: true, error: 'Falha ao vincular tarefa.' },
        actions: { onSelectionChange: vi.fn(), onUnlink: vi.fn() },
      },
    });

    expect(screen.getByRole('alert')).toHaveTextContent('Falha ao vincular tarefa.');
    expect(screen.getByRole('button', { name: 'Desvincular Validar homologação' })).toBeDisabled();
  });
});
