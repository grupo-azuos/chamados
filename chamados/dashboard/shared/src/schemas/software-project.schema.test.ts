import { describe, expect, it } from 'vitest';

import {
  createSoftwareProjectSchema,
  softwareProjectColorSchema,
  softwareProjectStatusSchema,
  softwareProjectSchema,
  createSoftwareProjectStatusSchema,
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
  // triste
  it('explains the status and the color in Portuguese', () => {
    const status = softwareProjectStatusSchema.safeParse('  ');
    expect(status.success ? '' : status.error.issues[0]?.message).toBe(
      'Escolha ou cadastre uma situação',
    );
    const color = softwareProjectColorSchema.safeParse('roxo-escuro');
    expect(color.success ? '' : color.error.issues[0]?.message).toBe('Escolha uma cor');
  });
});
