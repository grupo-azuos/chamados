import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { type SoftwareProject } from '@template/shared/schemas/software-project.schema';
import { describe, expect, it, vi } from 'vitest';

import ProjectSearchField, { filterProjects } from './azuos-schedule-project-search-field.svelte';

function projectOf(overrides: Partial<SoftwareProject>): SoftwareProject {
  return {
    id: 1,
    name: 'Sistema Exemplo',
    description: null,
    repositoryUrl: 'https://github.com/example/sample',
    status: 'active',
    color: 'blue',
    githubRepoOwner: null,
    githubRepoName: null,
    responsibleId: null,
    responsibleName: null,
    openTicketsCount: 0,
    pullRequestsCount: 0,
    createdAt: '2026-10-01T00:00:00Z',
    updatedAt: null,
    archive: null,
    ...overrides,
  };
}

const PROJECTS: SoftwareProject[] = [
  projectOf({
    id: 1,
    name: 'Painel de currículos com filtro por candidato e abertura da ficha completa ao clicar',
    description: 'Tela de recrutamento',
    responsibleId: 'u-ana',
    responsibleName: 'Ana Exemplo',
  }),
  projectOf({
    id: 2,
    name: 'Criar serviço de IA',
    status: 'maintenance',
    responsibleId: 'u-bruno',
    responsibleName: 'Bruno Teste',
  }),
];

describe('AzuosScheduleProjectSearchField', () => {
  // feliz
  it('filters projects by text, status and responsible, then applies the selection', async () => {
    expect(filterProjects(PROJECTS, 'recrutamento')).toHaveLength(1);
    expect(filterProjects(PROJECTS, '', 'maintenance')).toEqual([PROJECTS[1]]);
    expect(filterProjects(PROJECTS, '', '', 'u-ana')).toEqual([PROJECTS[0]]);

    const onChange = vi.fn();
    const user = userEvent.setup();
    render(ProjectSearchField, {
      props: {
        data: { value: '', projects: PROJECTS, extraOption: { value: '', label: '(Nenhum)' } },
        ui: { ariaLabel: 'Sistema vinculado' },
        actions: { onChange },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Sistema vinculado' }));
    await user.type(screen.getByLabelText('Buscar'), 'IA');
    expect(screen.queryByText(/Painel de currículos/)).not.toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: /Criar serviço de IA/ }));
    expect(screen.getByText('1 sistema selecionado')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Aplicar' }));
    expect(onChange).toHaveBeenCalledWith('2');
  });

  // triste
  it('shows the empty state when nothing matches and keeps the value on cancel', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(ProjectSearchField, {
      props: {
        data: { value: '1', projects: PROJECTS },
        ui: { ariaLabel: 'Sistema vinculado' },
        actions: { onChange },
      },
    });

    expect(screen.getByRole('button', { name: 'Sistema vinculado' })).toHaveTextContent(
      /Painel de currículos/,
    );
    await user.click(screen.getByRole('button', { name: 'Sistema vinculado' }));
    await user.type(screen.getByLabelText('Buscar'), 'inexistente-xyz');
    expect(screen.getByText('Nenhum sistema encontrado')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    expect(onChange).not.toHaveBeenCalled();
  });

  // triste
  it('does not open while disabled', async () => {
    const user = userEvent.setup();
    render(ProjectSearchField, {
      props: {
        data: { value: '', projects: PROJECTS },
        ui: { ariaLabel: 'Sistema vinculado' },
        state: { isDisabled: true },
        actions: { onChange: vi.fn() },
      },
    });

    await user.click(screen.getByRole('button', { name: 'Sistema vinculado' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
