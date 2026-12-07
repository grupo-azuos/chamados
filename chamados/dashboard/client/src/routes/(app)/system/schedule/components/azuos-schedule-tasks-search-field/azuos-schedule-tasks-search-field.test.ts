import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import TasksSearchField, {
  filterTasks,
  selectedCountLabel,
} from './azuos-schedule-tasks-search-field.svelte';

const TASKS = [
  {
    id: 51,
    title:
      'Colocar painel de currículos com filtro dentro da aba e abrir a ficha completa do candidato ao clicar',
    status: 'open' as const,
    linkId: null,
  },
  { id: 52, title: 'Criar serviço de IA', status: 'done' as const, linkId: null },
  { id: 53, title: 'Revisar relatório de produtividade', status: 'reopened' as const, linkId: null },
];

describe('AzuosScheduleTasksSearchField', () => {
  // feliz
  it('filters tasks by title and status, marks several and applies them together', async () => {
    expect(filterTasks(TASKS, 'ia')).toHaveLength(1);
    expect(filterTasks(TASKS, '', 'done')).toEqual([TASKS[1]]);
    expect(selectedCountLabel(2)).toBe('2 tarefas selecionadas');

    const onChange = vi.fn();
    const user = userEvent.setup();
    render(TasksSearchField, {
      props: {
        data: { values: ['51'], tasks: TASKS },
        ui: { ariaLabel: 'Tarefas de Sistema vinculadas' },
        actions: { onChange },
      },
    });

    const trigger = screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' });
    expect(trigger).toHaveTextContent('1 tarefa selecionada');
    await user.click(trigger);

    /* A linha de apoio faz a linha crescer com o título longo, sem vazar na de baixo. */
    expect(screen.getByText('Tarefa #51')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Criar serviço de IA' }));
    await user.type(screen.getByLabelText('Buscar'), 'relatório');
    expect(screen.queryByText('Criar serviço de IA')).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /Revisar relatório/ }));
    expect(screen.getByRole('status')).toHaveTextContent('3 tarefas selecionadas');

    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).toHaveBeenCalledWith(['51', '52', '53']);
  });

  // triste
  it('shows the empty state, keeps the selection on cancel and unmarks with Limpar', async () => {
    const onChange = vi.fn();
    /* O diálogo fechado deixa `pointer-events: none` no body por um instante no jsdom. */
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(TasksSearchField, {
      props: {
        data: { values: ['52'], tasks: TASKS },
        ui: { ariaLabel: 'Tarefas de Sistema vinculadas' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' }));
    await user.type(screen.getByLabelText('Buscar'), 'inexistente-xyz');
    expect(screen.getByText('Nenhuma tarefa encontrada')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' }));
    await user.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(screen.getByRole('status')).toHaveTextContent('Nenhuma tarefa selecionada');
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).toHaveBeenCalledWith([]);
  });

  // triste
  it('does not open while disabled and applies nothing when the selection did not change', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(TasksSearchField, {
      props: {
        data: { values: [], tasks: TASKS },
        ui: { ariaLabel: 'Tarefas de Sistema vinculadas', placeholder: 'Selecionar tarefas' },
        state: { isDisabled: true },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await rerender({ state: { isDisabled: false } });
    await user.click(screen.getByRole('button', { name: 'Tarefas de Sistema vinculadas' }));
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
