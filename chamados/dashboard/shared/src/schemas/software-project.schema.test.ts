import { describe, expect, it } from 'vitest';

import {
  createSoftwareProjectDeliverableSchema,
  createSoftwareProjectSchema,
  createSoftwareProjectStatusSchema,
  softwareDeliverableSearchQuerySchema,
  softwareProjectColorSchema,
  softwareProjectDeliverableOptionPageSchema,
  softwareProjectSchema,
  softwareProjectStatusSchema,
  updateSoftwareProjectDeliverableSchema,
} from './software-project.schema';

describe('software-project.schema', () => {
  it('validates a complete software project object', () => {
    // feliz
    const valid = {
      id: 1,
      name: 'Portal Financeiro',
      description: 'Sistema legado de emissão de NF',
      repositoryUrl: 'https://github.com/acme/financeiro',
      status: 'active',
      color: 'blue',
      githubRepoOwner: 'acme',
      githubRepoName: 'financeiro',
      responsibleId: 'u-ana',
      responsibleName: 'Ana Lima',
      openTicketsCount: 3,
      pullRequestsCount: 12,
      createdAt: new Date().toISOString(),
      updatedAt: null,
      archive: null,
    };

    expect(softwareProjectSchema.parse(valid)).toMatchObject({
      id: 1,
      name: 'Portal Financeiro',
    });
  });

  it('validates creation payload and assigns defaults', () => {
    // feliz
    const input = {
      name: 'Novo ERP',
      repositoryUrl: 'acme/erp',
      status: 'Em homologação',
    };

    const parsed = createSoftwareProjectSchema.parse(input);
    expect(parsed.name).toBe('Novo ERP');
    expect(parsed.status).toBe('Em homologação');
    expect(parsed.color).toBe('blue');

    // triste - sem nome
    expect(() => createSoftwareProjectSchema.parse({ repositoryUrl: 'acme/erp' })).toThrow(
      'Informe o nome do sistema',
    );
  });
});

describe('software project messages', () => {
  // feliz
  it('accepts registered names and validates their required length', () => {
    expect(createSoftwareProjectStatusSchema.parse({ name: '  Em validação  ' })).toEqual({ name: 'Em validação' });
    expect(softwareProjectStatusSchema.parse('Aguardando aprovação')).toBe('Aguardando aprovação');
    expect(createSoftwareProjectStatusSchema.safeParse({ name: 'x'.repeat(81) }).success).toBe(false);
    expect(createSoftwareProjectStatusSchema.safeParse({ name: '' }).success).toBe(false);
  });
  // feliz
  it('accepts named colors and hexadecimal picker colors (normalized to lowercase)', () => {
    expect(softwareProjectColorSchema.parse('blue')).toBe('blue');
    expect(softwareProjectColorSchema.parse('#1D4ED8')).toBe('#1d4ed8');
    expect(
      createSoftwareProjectSchema.parse({
        name: 'Portal Hex',
        repositoryUrl: 'acme/hex',
        status: 'active',
        color: '#0EA5E9',
      }).color,
    ).toBe('#0ea5e9');
  });

  // triste
  it('explains the status and the color in Portuguese', () => {
    const status = softwareProjectStatusSchema.safeParse('  ');
    expect(status.success ? '' : status.error.issues[0]?.message).toBe(
      'Escolha ou cadastre uma situação',
    );
    const color = softwareProjectColorSchema.safeParse('roxo-escuro');
    expect(color.success ? '' : color.error.issues[0]?.message).toBe('Escolha uma cor');
    const shortHex = softwareProjectColorSchema.safeParse('#fff');
    expect(shortHex.success ? '' : shortHex.error.issues[0]?.message).toBe('Escolha uma cor');
  });

  // feliz
  it('validates targetDate, currentFocus and project deliverables with partial updates', () => {
    const createdProject = createSoftwareProjectSchema.parse({
      name: 'Portal Operacional',
      repositoryUrl: 'acme/portal',
      status: 'active',
      targetDate: '2026-12-20',
      currentFocus: 'Finalizando entregas de relatórios',
    });
    expect(createdProject.targetDate).toBe('2026-12-20');
    expect(createdProject.currentFocus).toBe('Finalizando entregas de relatórios');

    const deliverable = createSoftwareProjectDeliverableSchema.parse({
      title: 'Exportação em PDF',
      dueDate: '2026-12-10',
    });
    expect(deliverable.status).toBe('planned');
    expect(updateSoftwareProjectDeliverableSchema.parse({ status: 'in_progress' })).toEqual({
      status: 'in_progress',
    });
  });

  // triste
  it('refuses invalid deliverable title, status or dates', () => {
    expect(createSoftwareProjectDeliverableSchema.safeParse({ title: '  ' }).success).toBe(false);
    expect(
      createSoftwareProjectDeliverableSchema.safeParse({ title: 'Entrega', status: 'desconhecido' })
        .success,
    ).toBe(false);
    expect(
      createSoftwareProjectDeliverableSchema.safeParse({ title: 'Entrega', dueDate: '31/12/2026' })
        .success,
    ).toBe(false);
  });

  // feliz
  it('validates deliverable link option pages and search queries', () => {
    const query = softwareDeliverableSearchQuerySchema.parse({
      search: '  relatório  ',
      projectId: '2',
    });
    expect(query).toEqual({ search: 'relatório', projectId: 2 });

    const page = softwareProjectDeliverableOptionPageSchema.parse({
      items: [
        {
          id: 3,
          projectId: 2,
          projectName: 'paralegal',
          title: 'Painel de prazos',
          status: 'review',
          dueDate: '2026-12-10',
        },
      ],
      hasMore: true,
    });
    expect(page.hasMore).toBe(true);
    expect(page.items).toHaveLength(1);
  });

  // triste
  it('rejects oversized deliverable search terms or non-positive project ids', () => {
    expect(
      softwareDeliverableSearchQuerySchema.safeParse({ search: 'a'.repeat(121) }).success,
    ).toBe(false);
    expect(softwareDeliverableSearchQuerySchema.safeParse({ projectId: 0 }).success).toBe(false);
    expect(
      softwareProjectDeliverableOptionPageSchema.safeParse({ items: [], hasMore: 'yes' }).success,
    ).toBe(false);
  });
});
