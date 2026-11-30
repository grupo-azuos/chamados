import { type NotificationSeverity } from './notification.schema';

/**
 * O QUE ESTE SISTEMA NOTIFICA — a ÚNICA lista que cada sistema edita.
 *
 * Dela saem três coisas, e por isso ela é uma só:
 *
 * 1. o catálogo que o admin-console lê pela rota de máquina
 *    (`GET /api/v1/internal/notification-catalog`), para o administrador ligar cada evento aos
 *    contextos do grupo;
 * 2. o "O que notificar" do perfil, onde o administrador do sistema liga, desliga e escolhe o
 *    nível de cada evento;
 * 3. os assuntos que `NotificationsService.notify` aceita (`NotificationTopic`).
 *
 * Duas listas — uma para o perfil, outra para o admin-console — divergiriam na primeira feature
 * nova, e o evento que o administrador ligou lá nunca chegaria aqui.
 *
 * COMO PREENCHER: a chave é `<assunto>.<fato>`, minúscula, com ponto (`ticket.opened`), até 80
 * letras, e NUNCA muda depois de publicada — os vínculos do admin-console guardam a chave. Para
 * aposentar um evento, tire a linha: o admin-console marca o vínculo como "sumiu do catálogo",
 * sem apagar a configuração. O nível é o padrão enquanto o administrador não escolhe outro
 * (`urgent` e `important` pedem atenção primeiro; `normal` é o aviso; `info` é a novidade do
 * sininho).
 *
 * Evento novo entra aqui E ganha a chamada de `NotificationsService.notify` no service da
 * feature, depois de gravar. Evento listado que o sistema não dispara é promessa falsa — cada um
 * abaixo diz onde é disparado.
 */
export const NOTIFICATION_CATALOG = {
  /* `TicketsService.create` — para quem atende a área do chamado. */
  'ticket.opened': {
    label: 'Chamado aberto',
    description: 'Chegou um chamado novo na área que você atende.',
    severity: 'important',
  },
  /* `TicketsService.create` (responsável escolhido na abertura) e `update` (troca de responsável). */
  'ticket.assigned': {
    label: 'Chamado atribuído a você',
    description: 'Você passou a ser o responsável por um chamado.',
    severity: 'important',
  },
  /* `TicketHistoriesService` — o andamento que levou o chamado para outra situação. */
  'ticket.status-changed': {
    label: 'Situação do chamado mudou',
    description: 'Um chamado de que você participa mudou de situação.',
    severity: 'normal',
  },
  /* `TicketHistoriesService` — o andamento que não mudou a situação: uma resposta, uma nota. */
  'ticket.commented': {
    label: 'Nova resposta no chamado',
    description: 'Alguém escreveu num chamado de que você participa.',
    severity: 'normal',
  },
  /* `TicketHistoriesService` — o andamento que encerrou o chamado. */
  'ticket.closed': {
    label: 'Chamado concluído',
    description: 'Um chamado de que você participa foi encerrado.',
    severity: 'info',
  },
  /* `MaintenancesService.saveSchedule` — para quem usa a máquina. */
  'maintenance.scheduled': {
    label: 'Manutenção agendada',
    description: 'Foi marcado um dia para a manutenção da sua máquina.',
    severity: 'normal',
  },
  /* `MaintenancesService.create` — para quem usa a máquina e para quem fez o serviço. */
  'maintenance.done': {
    label: 'Manutenção feita',
    description: 'A manutenção de uma máquina foi registrada.',
    severity: 'normal',
  },
  /* `ReleaseNotifierService` — ao subir uma versão nova, para quem tem acesso ao sistema. */
  'system.release': {
    label: 'Versão nova do sistema',
    description: 'O sistema foi atualizado — o que mudou.',
    severity: 'info',
  },
} as const satisfies Record<
  string,
  { label: string; description: string; severity: NotificationSeverity }
>;
