import { type TaskInsert, type TaskLinkRow } from '../../../server/src/lib/db/schema/tasks.schema';

type TaskLinkSeed = Omit<TaskLinkRow, 'createdAt'> & { createdAt: Date };

/**
 * Tarefas de Sistema de exemplo já ligadas a projetos, entregas e itens do cronograma.
 * Todos os dados são fictícios (autor `demo@azuos.local`) e apontam para os IDs fixos de
 * `software-projects.data.ts`.
 */
export function getSystemTasksSeed(): {
  tasks: (TaskInsert & { id: number })[];
  links: TaskLinkSeed[];
} {
  const now = new Date();
  const offsetDay = (days: number): string => {
    const date = new Date(now);
    date.setDate(now.getDate() + days);
    return date.toISOString().slice(0, 10);
  };

  const tasks: (TaskInsert & { id: number })[] = [
    {
      id: 1,
      area: 'sistema',
      title: 'DEMO · Revisar permissões de convite antes da janela de deploy',
      description: 'Validar expiração do link e retorno de auditoria com a equipe.',
      status: 'open',
      origin: 'manual',
      ticketId: null,
      computerId: null,
      stageId: null,
      ownerId: null,
      startDate: offsetDay(-1),
      dueDate: offsetDay(3),
      dueTime: null,
      finishedAt: null,
      createdBy: 'demo@azuos.local',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      area: 'sistema',
      title: 'DEMO · Preparar validação do painel de prazos e registro enviado para revisão',
      description: 'Garantir que a entrega e o registro no cronograma fiquem rastreados juntos.',
      status: 'open',
      origin: 'manual',
      ticketId: null,
      computerId: null,
      stageId: null,
      ownerId: null,
      startDate: offsetDay(0),
      dueDate: offsetDay(1),
      dueTime: null,
      finishedAt: null,
      createdBy: 'demo@azuos.local',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      area: 'sistema',
      title:
        'DEMO · Conferência estendida de regressão em entregas bloqueadas e agendamentos sem sistema vinculado',
      description: null,
      status: 'done',
      origin: 'manual',
      ticketId: null,
      computerId: null,
      stageId: null,
      ownerId: null,
      startDate: offsetDay(-5),
      dueDate: offsetDay(-2),
      dueTime: null,
      finishedAt: now,
      createdBy: 'demo@azuos.local',
      createdAt: now,
      updatedAt: now,
    },
  ];

  const links: TaskLinkSeed[] = [
    { id: 1, taskId: 1, kind: 'project', targetId: 1, createdBy: 'demo@azuos.local', createdAt: now },
    {
      id: 2,
      taskId: 1,
      kind: 'project_deliverable',
      targetId: 1,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 3,
      taskId: 1,
      kind: 'schedule_event',
      targetId: 1,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    { id: 4, taskId: 2, kind: 'project', targetId: 2, createdBy: 'demo@azuos.local', createdAt: now },
    {
      id: 5,
      taskId: 2,
      kind: 'project_deliverable',
      targetId: 3,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 6,
      taskId: 2,
      kind: 'schedule_event',
      targetId: 6,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 7,
      taskId: 3,
      kind: 'schedule_event',
      targetId: 5,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
  ];

  return { tasks, links };
}
