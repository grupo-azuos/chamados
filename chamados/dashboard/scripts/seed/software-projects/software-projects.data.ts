import { type SoftwareProjectDeliverableInsert } from '../../../server/src/lib/db/schema/software-project-deliverables.schema';
import { type SoftwareProjectInsert } from '../../../server/src/lib/db/schema/software-projects.schema';

/** Repositórios visíveis em `gh repo list grupo-azuos` em 2026-10-08. */
const ORGANIZATION_REPOSITORIES = [
  {
    name: 'admin-console',
    description: 'Gerenciador de usuário, seria uma tela de login e registro para usuários, com auth-forward.',
  },
  { name: 'paralegal', description: 'Versão 2.0 do paralegal.' },
  { name: 'api-publica', description: 'Api de dados publicos.' },
  {
    name: 'transferencia-fiscal',
    description: 'Sistema de recebimento de arquivos para contabilidade.',
  },
  { name: 'gestao-rh', description: 'Sistema de gestão do RH.' },
  { name: 'gestao-contabil', description: 'Sistema de gestão contábil.' },
  { name: 'controle-taxa-fiscal', description: 'Sistema de controle tributário.' },
  { name: 'certmonitor', description: 'Migração do certmonitor para um código limpo.' },
  { name: '.github-private', description: 'Repositório privado de configurações da organização.' },
  { name: 'template', description: 'Template padrão de Nest, React, SAP e ferramentas de desenvolvimento.' },
  {
    name: 'checklist-analise',
    description: 'Acompanhamento de tarefas por empresa e período.',
  },
  { name: 'controle-folha-pagamento', description: 'Sistema de controle de folha de pagamento.' },
  { name: 'infra-docs', description: 'Documentação da infraestrutura.' },
];

const COLORS = ['blue', 'green', 'amber', 'purple', 'rose', 'indigo'] as const;

export const SOFTWARE_PROJECTS_SEED: SoftwareProjectInsert[] = ORGANIZATION_REPOSITORIES.map(
  (repository, index) => ({
    id: index + 1,
    name: repository.name,
    description: repository.description,
    repositoryUrl: `grupo-azuos/${repository.name}`,
    githubRepoOwner: 'grupo-azuos',
    githubRepoName: repository.name,
    status: 'active',
    color: COLORS[index % COLORS.length]!,
    currentFocus:
      index === 0
        ? 'Ajustes de permissões e autenticação'
        : index === 1
          ? 'Fluxo de acompanhamento de prazos'
          : null,
    createdBy: 'demo@azuos.local',
  }),
);

export function getDeliverablesSeed(): SoftwareProjectDeliverableInsert[] {
  const now = new Date();
  const offsetDay = (days: number): string => {
    const date = new Date(now);
    date.setDate(now.getDate() + days);
    return date.toISOString().slice(0, 10);
  };

  return [
    {
      id: 1,
      projectId: 1,
      title: 'DEMO · Revisão do fluxo de convites',
      description: 'Validar envio de convite e expiração do link.',
      status: 'in_progress',
      dueDate: offsetDay(3),
      position: 0,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 2,
      projectId: 1,
      title: 'DEMO · Auditoria de acessos por módulo',
      description: 'Garantir registro de concessões no histórico.',
      status: 'done',
      dueDate: offsetDay(-2),
      position: 1,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 3,
      projectId: 2,
      title: 'DEMO · Painel de prazos por empresa',
      description: 'Exibir entregas vencendo na semana.',
      status: 'review',
      dueDate: offsetDay(1),
      position: 0,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
    {
      id: 4,
      projectId: 2,
      title: 'DEMO · Exportação de relatório mensal',
      description: 'Aguardando definição do modelo de colunas.',
      status: 'blocked',
      dueDate: offsetDay(-1),
      position: 1,
      createdBy: 'demo@azuos.local',
      createdAt: now,
    },
  ];
}

/** A timeline é preenchida somente pela sincronização com o GitHub. */
export const SOFTWARE_TIMELINE_SEED: never[] = [];

export function getScheduleSeed() {
  const now = new Date();
  const dayOfWeek = now.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(now);
  monday.setDate(now.getDate() + mondayOffset);

  function dateAt(days: number): string {
    const date = new Date(monday);
    date.setDate(monday.getDate() + days);
    return date.toISOString().slice(0, 10);
  }

  const events = [
    {
      title: 'DEMO · Planejamento da sprint',
      note: 'Revisar prioridades e distribuir tarefas da semana.',
      projectId: 1,
      startTime: '09:00',
      endTime: '10:00',
      color: 'blue' as const,
      category: 'standup' as const,
    },
    {
      title: 'DEMO · Revisão do portal Paralegal',
      note: 'Validar a entrega com a equipe.',
      projectId: 2,
      startTime: '10:30',
      endTime: '11:30',
      color: 'green' as const,
      category: 'review' as const,
    },
    {
      title: 'DEMO · Deploy da API pública',
      note: 'Janela de publicação de demonstração.',
      projectId: 3,
      startTime: '14:00',
      endTime: '15:00',
      color: 'purple' as const,
      category: 'deploy' as const,
    },
    {
      title: 'DEMO · Refinamento de demandas do RH',
      note: 'Organizar melhorias e critérios de aceite.',
      projectId: 5,
      startTime: '09:30',
      endTime: '10:30',
      color: 'amber' as const,
      category: 'review' as const,
    },
    {
      title: 'DEMO · Revisão técnica de infraestrutura',
      note: 'Exemplo de compromisso sem vínculo com repositório.',
      projectId: null,
      startTime: '15:00',
      endTime: '16:00',
      color: 'neutral' as const,
      category: 'maintenance' as const,
    },
    {
      kind: 'record' as const,
      title: 'DEMO · Sistema enviado para revisão',
      note: 'Exemplo de registro: algo que foi feito, com só a data e a hora.',
      projectId: 2,
      startTime: '16:00',
      endTime: null,
      color: 'rose' as const,
      category: 'review' as const,
    },
  ];

  return events.map((event, index) => ({
    ...event,
    id: index + 1,
    date: dateAt(index),
    createdBy: 'demo@azuos.local',
    createdAt: now,
    updatedAt: now,
  }));
}
