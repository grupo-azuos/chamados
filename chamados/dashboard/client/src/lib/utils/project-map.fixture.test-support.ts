import { type ProjectMapEntry } from '@template/shared/schemas/project-map.schema';

/**
 * Um sistema de exemplo para testes e stories do mapa: tem entregas com prazos variados
 * (atrasada, em andamento, bloqueada e concluída), issue ligada a chamado e tarefa, PR em revisão
 * citando a issue e um compromisso no cronograma.
 */
export function projectMapEntryFixture(id = 1, name = 'Paralegal'): ProjectMapEntry {
  const event = (
    eventId: number,
    type: 'pr' | 'issue' | 'merge',
    externalId: string,
    title: string,
    status: 'open' | 'merged' | 'closed',
  ) => ({
    id: eventId,
    type,
    externalId,
    title,
    status,
    url: `https://github.com/org/x/${eventId}`,
    author: 'Ana Exemplo',
    eventDate: '2026-11-28T10:00:00.000Z',
  });

  return {
    project: {
      id,
      name,
      repositoryUrl: `org/${name.toLowerCase()}`,
      status: 'active',
      color: id % 2 === 0 ? 'green' : 'blue',
      responsibleId: 'u-ana',
      responsibleName: 'Ana Exemplo',
      targetDate: '2026-12-12',
      currentFocus: 'Finalizando o novo mapa em Clusters e Timeline para o gestor',
    },
    deliverables: [
      {
        id: id * 10 + 1,
        title: 'Entrega atrasada de integração',
        description: 'Sincronizar webhook com fila de eventos',
        status: 'in_progress',
        dueDate: '2026-11-25',
        ownerId: 'u-ana',
        ownerName: 'Ana Exemplo',
        position: 0,
        updatedAt: '2026-11-29T10:00:00.000Z',
      },
      {
        id: id * 10 + 2,
        title: 'Visão de prazos por projeto',
        description: 'Clusters e Timeline Fluxo',
        status: 'review',
        dueDate: '2026-12-03',
        ownerId: 'u-bruno',
        ownerName: 'Bruno Teste',
        position: 1,
        updatedAt: '2026-11-30T14:00:00.000Z',
      },
      {
        id: id * 10 + 3,
        title: 'Exportação de relatório mensal',
        description: null,
        status: 'blocked',
        dueDate: '2026-12-18',
        ownerId: 'u-caio',
        ownerName: 'Caio Silva',
        position: 2,
        updatedAt: null,
      },
      {
        id: id * 10 + 4,
        title: 'Cadastro inicial de entregas',
        description: null,
        status: 'done',
        dueDate: '2026-11-20',
        ownerId: 'u-ana',
        ownerName: 'Ana Exemplo',
        position: 3,
        updatedAt: '2026-11-20T18:00:00.000Z',
      },
    ],
    events: [
      event(id * 10, 'issue', '#12', 'Tela não abre no filtro', 'open'),
      event(id * 10 + 1, 'pr', '#13', 'Corrige a tela (#12)', 'open'),
      event(id * 10 + 2, 'merge', 'a1b2c3d', '[merge](web): Tela', 'merged'),
    ],
    hiddenEvents: 2,
    tickets: [
      {
        id: id * 100,
        status: 'in_progress',
        isClosed: false,
        description: 'A tela não abre ao filtrar por período',
        githubIssueNumber: 12,
        priority: 'high',
        requesterName: 'Dora Souza',
        assigneeId: 'u-ana',
        assignee: 'Ana Exemplo',
        createdAt: '2026-11-27T09:00:00.000Z',
        closedAt: null,
      },
    ],
    tasks: [
      {
        id: id * 1000,
        title: 'Ajustar filtro do mapa',
        status: 'open',
        ticketId: id * 100,
        startDate: '2026-11-29',
        dueDate: '2026-12-04',
        ownerId: 'u-ana',
        ownerName: 'Ana Exemplo',
        stageLabel: 'Em desenvolvimento',
        progress: { done: 2, total: 4 },
      },
    ],
    schedule: [
      {
        id: id * 50,
        kind: 'appointment',
        title: 'Janela de publicação v2.4',
        category: 'deploy',
        date: '2026-12-05',
        startTime: '17:00',
        endTime: '18:00',
        createdById: 'u-ana',
        createdByName: 'Ana Exemplo',
      },
    ],
    commits: [
      {
        sha: 'm2c4e6a8',
        parents: ['b1a2c3d4', 'f9e8d7c6'],
        message: '[merge](web): Tela',
        authorLogin: 'victor',
        authorName: 'Victor Gomes',
        committedAt: '2026-11-21T10:00:00.000Z',
      },
      {
        sha: 'f9e8d7c6',
        parents: ['b1a2c3d4'],
        message: '[feat](web): Tela',
        authorLogin: 'victor',
        authorName: 'Victor Gomes',
        committedAt: '2026-11-20T10:00:00.000Z',
      },
      {
        sha: 'b1a2c3d4',
        parents: [],
        message: '[feat](web): Início',
        authorLogin: 'victor',
        authorName: 'Victor Gomes',
        committedAt: '2026-11-18T10:00:00.000Z',
      },
    ],
    branches: [
      {
        name: 'develop',
        headSha: 'm2c4e6a8',
        firstSeenAt: '2026-01-01T00:00:00.000Z',
        lastPushAt: null,
      },
      {
        name: 'feature/mapa',
        headSha: 'f9e8d7c6',
        firstSeenAt: '2026-11-22T00:00:00.000Z',
        lastPushAt: null,
      },
    ],
    tags: [{ name: 'v1.0.0', sha: 'b1a2c3d4' }],
  };
}
