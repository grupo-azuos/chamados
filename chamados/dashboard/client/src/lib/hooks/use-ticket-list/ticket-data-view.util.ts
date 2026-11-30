import {
  ticketDepartmentLabel,
  ticketProblemTypeLabel,
  type TicketDepartment,
  type TicketProblemType,
} from '@template/shared/domain/ticket-catalog.util';
import {
  TICKET_STATUS_GROUPS,
  TICKET_STATUSES,
  ticketPriorityLabel,
  ticketStatusesOfGroup,
  ticketStatusLabel,
  type TicketPriority,
  type TicketStatus,
  type TicketStatusGroup,
} from '@template/shared/domain/ticket-status.util';
import { TICKET_UNASSIGNED_FILTER, type Ticket } from '@template/shared/schemas/ticket.schema';

import {
  type DataViewConfig,
  type DataViewState,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { daysSince } from '$lib/utils/data-view-filter.util';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DA FILA DE CHAMADOS — o que a busca olha, os quatro cards, os outros
 * indicadores, o DEPARTAMENTO em destaque e os filtros do painel. Tudo sai do que o chamado JÁ TEM.
 *
 * A fila é a lista mais longa do sistema: por isso o recorte também VAI AO SERVIDOR
 * (`ticketServerScopeOf`) — o departamento, os filtros do painel e o card escolhido —, e a tela
 * recebe só o que casou (até `MAX_PAGE_SIZE`). Os mesmos recortes valem aqui de novo, sobre o que
 * veio, o que mantém a lista, a busca avançada e os indicadores coerentes.
 *
 * Regra pura: o teste confere cada recorte com um relógio fixo.
 */

/** Chamado aberto há até isso é NOVO. */
export const TICKET_RECENT_DAYS = 7;

/** Os cards principais: dois estágios e dois GRUPOS de estágios ("Aguardando", "Resolvidos"). */
export const TICKET_CARD_KEYS = ['open', 'in_progress', 'waiting', 'solved'] as const;

/** Os campos da busca: protocolo, quem abriu, o que pediu, quem atende, a solução e o contexto. */
export function ticketSearchFields(ticket: Ticket): string[] {
  return [
    ticket.protocol,
    ticket.requesterName,
    ticket.description,
    ticket.assignee ?? '',
    ticket.solution ?? '',
    ticketDepartmentLabel(ticket.department),
    ticketProblemTypeLabel(ticket.problemType),
    ticketStatusLabel(ticket.status),
    ticketPriorityLabel(ticket.priority),
    ticket.computerName ?? '',
    ticket.projectName ?? '',
  ];
}

function isInGroup(ticket: Ticket, group: TicketStatusGroup): boolean {
  return ticketStatusesOfGroup(group).includes(ticket.status);
}

/** O chamado é do responsável escolhido — ou não tem ninguém, com "(Sem responsável)". */
export function matchesAssignee(ticket: Ticket, value: string): boolean {
  if (value === TICKET_UNASSIGNED_FILTER) return !ticket.assigneeId;

  return ticket.assigneeId === value;
}

export function ticketDataViewConfig(now: number): DataViewConfig<Ticket> {
  return {
    searchFieldsOf: ticketSearchFields,
    cards: [
      { key: 'open', matches: (ticket) => ticket.status === 'open' },
      { key: 'in_progress', matches: (ticket) => ticket.status === 'in_progress' },
      { key: 'waiting', matches: (ticket) => isInGroup(ticket, 'waiting') },
      { key: 'solved', matches: (ticket) => isInGroup(ticket, 'solved') },
    ],
    indicators: [
      { key: 'unassigned', matches: (ticket) => !ticket.assigneeId },
      { key: 'high', matches: (ticket) => ticket.priority === 'high' },
      {
        key: 'recent',
        matches: (ticket) => daysSince(ticket.createdAt, now) <= TICKET_RECENT_DAYS,
      },
      { key: 'cancelled', matches: (ticket) => ticket.status === 'cancelled' },
    ],
    featuredFilter: {
      key: 'department',
      defaultValue: '',
      matches: (ticket, value) => ticket.department === value,
    },
    panelFilters: [
      { key: 'status', defaultValue: '', matches: (ticket, value) => ticket.status === value },
      { key: 'priority', defaultValue: '', matches: (ticket, value) => ticket.priority === value },
      {
        key: 'problemType',
        defaultValue: '',
        matches: (ticket, value) => ticket.problemType === value,
      },
      { key: 'assigneeId', defaultValue: '', matches: matchesAssignee },
      {
        key: 'projectId',
        defaultValue: '',
        matches: (ticket, value) => String(ticket.projectId ?? '') === value,
      },
    ],
  };
}

/** O recorte que vai ao servidor — o mesmo da tela, no formato da API. */
export type TicketServerScope = {
  search?: string;
  status?: TicketStatus;
  statusGroup?: TicketStatusGroup;
  priority?: TicketPriority;
  department?: TicketDepartment;
  problemType?: TicketProblemType;
  assigneeId?: string;
  projectId?: string;
};

/** O estágio que o card escolhido pede, quando é um estágio só. */
function cardStatusOf(cardKey: string | null): TicketStatus | undefined {
  return (TICKET_STATUSES as readonly string[]).includes(cardKey ?? '')
    ? (cardKey as TicketStatus)
    : undefined;
}

function cardGroupOf(cardKey: string | null): TicketStatusGroup | undefined {
  return (TICKET_STATUS_GROUPS as readonly string[]).includes(cardKey ?? '')
    ? (cardKey as TicketStatusGroup)
    : undefined;
}

/**
 * O recorte da tela no formato da API. O estágio do painel ganha do card: os dois juntos pediriam
 * "aberto E aguardando", e quem decide é o filtro escolhido por último no painel.
 */
export function ticketServerScopeOf(view: DataViewState, search: string): TicketServerScope {
  const panelStatus = view.panel.status || undefined;

  return {
    search: search || undefined,
    status: (panelStatus as TicketStatus | undefined) ?? cardStatusOf(view.cardKey),
    statusGroup: panelStatus ? undefined : cardGroupOf(view.cardKey),
    priority: (view.panel.priority || undefined) as TicketPriority | undefined,
    department: (view.featured || undefined) as TicketDepartment | undefined,
    problemType: (view.panel.problemType || undefined) as TicketProblemType | undefined,
    assigneeId: view.panel.assigneeId || undefined,
    projectId: view.panel.projectId || undefined,
  };
}

/** O card que o endereço pede (`?status=open`, o "Abertos" do Painel; `?statusGroup=waiting`). */
export function ticketCardFromUrl(params: URLSearchParams): string | null {
  const status = params.get('status');
  if (status === 'open' || status === 'in_progress') return status;

  return cardGroupOf(params.get('statusGroup')) ?? null;
}

/** Os filtros que o endereço pede: o estágio (fora dos cards), a urgência, o departamento… */
export function ticketFiltersFromUrl(params: URLSearchParams): Record<string, string> | null {
  const values: Record<string, string> = {};
  for (const key of ['priority', 'department', 'problemType', 'assigneeId', 'projectId']) {
    const value = params.get(key);
    if (value) values[key] = value;
  }
  const status = params.get('status');
  if (status && ticketCardFromUrl(params) === null) values.status = status;

  return Object.keys(values).length > 0 ? values : null;
}
