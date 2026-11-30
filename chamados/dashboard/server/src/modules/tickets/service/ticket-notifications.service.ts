import { Injectable, Optional } from '@nestjs/common';
import {
  ticketProblemTypeLabel,
  type TicketArea,
} from '@template/shared/domain/ticket-catalog.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import {
  isClosedTicketStatus,
  ticketStatusLabel,
} from '@template/shared/domain/ticket-status.util';
import { type NotificationTopic } from '@template/shared/schemas/notification.schema';

import { type TicketHistoryRow } from '../../../lib/db/schema/ticket-histories.schema';
import { type TicketRow } from '../../../lib/db/schema/tickets.schema';
import { NotificationsService } from '../../notifications/service/notifications.service';
import { TicketAssigneesService } from './ticket-assignees.service';
import { TicketPeopleService } from './ticket-people.service';

/**
 * O pedaço do endereço de cada área no painel — o mesmo `CONTEXT_SEGMENTS` da navegação da tela
 * (`client/src/lib/navigation/navigation.ts`). Repetido aqui porque o servidor não importa o
 * client; mudou lá, muda aqui.
 */
const PANEL_SEGMENTS: Record<TicketArea, string> = {
  infra: 'infra',
  sistema: 'system',
  manutencao: 'maintenance',
};

/** Onde quem PEDIU acompanha: a consulta da Central, com os chamados dela. */
const REQUESTER_PATH = '/support/tickets';

/** O texto do aviso é um resumo: o chamado inteiro está a um clique. */
const EXCERPT_MAX = 140;

/**
 * OS AVISOS DO SININHO de um chamado — quem recebe cada fato, com que texto e para onde o
 * clique leva. Mora num serviço só porque três portas geram os mesmos fatos (abrir, editar e
 * lançar andamento), e a regra de "quem recebe" copiada em cada uma divergiria na primeira
 * correção.
 *
 * Quem recebe é sempre gente DO CHAMADO (quem atende a área, o responsável, quem abriu, os
 * vinculados), nunca quem fez a ação; o `NotificationsService` ainda confere que a pessoa tem
 * acesso ao sistema. O aviso do WhatsApp (`TicketWhatsappNotifierService`) é outro canal e
 * continua como está.
 *
 * Nada aqui lança: o `notify` não lança, e a leitura de quem atende a área, se falhar, vira
 * ninguém — o chamado já está gravado, e o aviso é um extra.
 */
@Injectable()
export class TicketNotificationsService {
  constructor(
    @Optional() private readonly notifications?: NotificationsService,
    @Optional() private readonly assignees?: TicketAssigneesService,
    @Optional() private readonly people?: TicketPeopleService,
  ) {}

  /**
   * Chamado aberto: avisa quem atende a área (`ticket.opened`) e, se quem abriu já escolheu o
   * responsável, avisa ele de que o chamado é dele (`ticket.assigned`) — uma notificação só para
   * ele, a mais específica.
   */
  async opened(ticket: TicketRow): Promise<void> {
    if (!this.notifications) return;

    const team = (await this.assignees?.listForArea(ticket.area).catch(() => [])) ?? [];
    await this.notifications.notify({
      topic: 'ticket.opened',
      recipients: team.map((person) => person.id).filter((id) => id !== ticket.assigneeId),
      exceptId: ticket.requesterId,
      title: `Chamado ${formatTicketProtocol(ticket.id)} aberto`,
      body: `${ticket.requesterName} — ${ticketProblemTypeLabel(ticket.problemType)}: ${excerpt(ticket.description)}`,
      action: { label: 'Abrir o chamado', to: panelPathOf(ticket) },
      dedupeKey: `ticket:${ticket.id}:opened`,
    });
    await this.assigned(ticket, ticket.requesterId);
  }

  /** O chamado passou a ser de alguém: avisa a pessoa, se não foi ela mesma que se escolheu. */
  async assigned(ticket: TicketRow, actorId: string | null): Promise<void> {
    if (!this.notifications || !ticket.assigneeId) return;

    await this.notifications.notify({
      topic: 'ticket.assigned',
      recipients: [ticket.assigneeId],
      exceptId: actorId,
      title: `Chamado ${formatTicketProtocol(ticket.id)} é seu`,
      body: `${ticketProblemTypeLabel(ticket.problemType)}: ${excerpt(ticket.description)}`,
      action: { label: 'Abrir o chamado', to: panelPathOf(ticket) },
      /* O instante da troca entra na chave: voltar para a mesma pessoa depois é outro fato. */
      dedupeKey: `ticket:${ticket.id}:assigned:${ticket.assigneeId}:${(ticket.updatedAt ?? ticket.createdAt).getTime()}`,
    });
  }

  /**
   * Um ANDAMENTO lançado: vira `ticket.closed` quando encerrou, `ticket.status-changed` quando
   * mudou a situação, e `ticket.commented` quando só escreveu. `before` é o chamado como estava
   * antes do andamento.
   *
   * O responsável recebe com o link do painel; quem abriu e os vinculados, com o da Central — e
   * só quando o andamento é visível para quem pediu (nota interna fica entre quem atende).
   */
  async progressed(
    before: TicketRow,
    entry: TicketHistoryRow,
    authorId: string | null,
  ): Promise<void> {
    if (!this.notifications) return;

    const topic = progressTopicOf(before, entry);
    const message = {
      topic,
      exceptId: authorId,
      title: progressTitleOf(topic, before.id, entry),
      body: `${entry.authorName}: ${excerpt(entry.description)}`,
      dedupeKey: `ticket:${before.id}:history:${entry.id}`,
    };

    await this.notifications.notify({
      ...message,
      recipients: [before.assigneeId],
      action: { label: 'Abrir o chamado', to: panelPathOf(before) },
    });
    if (!entry.isVisibleToRequester) return;

    const watchers = (await this.people?.watchersOf(before.id).catch(() => [])) ?? [];
    await this.notifications.notify({
      ...message,
      recipients: [before.requesterId, ...watchers.map((person) => person.id)],
      action: { label: 'Acompanhar o chamado', to: REQUESTER_PATH },
    });
  }
}

/** O que o andamento fez com o chamado, na régua do catálogo. */
export function progressTopicOf(
  before: Pick<TicketRow, 'status'>,
  entry: Pick<TicketHistoryRow, 'statusAfter'>,
): NotificationTopic {
  if (!isClosedTicketStatus(before.status) && isClosedTicketStatus(entry.statusAfter)) {
    return 'ticket.closed';
  }
  if (before.status !== entry.statusAfter) return 'ticket.status-changed';

  return 'ticket.commented';
}

function progressTitleOf(
  topic: NotificationTopic,
  ticketId: number,
  entry: Pick<TicketHistoryRow, 'statusAfter'>,
): string {
  const protocol = formatTicketProtocol(ticketId);
  if (topic === 'ticket.closed') return `Chamado ${protocol} concluído`;
  if (topic === 'ticket.status-changed') {
    return `Chamado ${protocol}: ${ticketStatusLabel(entry.statusAfter)}`;
  }

  return `Nova resposta no chamado ${protocol}`;
}

/** O chamado no painel da área dele: `/infra/tickets/42`. */
export function panelPathOf(ticket: Pick<TicketRow, 'id' | 'area'>): string {
  return `/${PANEL_SEGMENTS[ticket.area]}/tickets/${ticket.id}`;
}

function excerpt(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();

  return flat.length > EXCERPT_MAX ? `${flat.slice(0, EXCERPT_MAX - 1)}…` : flat;
}
