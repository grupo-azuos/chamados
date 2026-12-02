import { drillParam } from '@template/shared/schemas/board-drill.schema';
import { type TicketArea } from '@template/shared/domain/ticket-catalog.util';
import { type TicketInvite } from '@template/shared/domain/ticket-invite.util';
import { type TicketStockSource } from '@template/shared/domain/ticket-stock.util';
import { type TicketAttachment } from '@template/shared/schemas/ticket-attachment.schema';
import { type Paginated } from '@template/shared/schemas/pagination.schema';
import { type StagedFile } from '@template/shared/schemas/staged-file.schema';
import { type ReportFormat } from '@template/shared/schemas/report.schema';
import { type PublicServiceOrder } from '@template/shared/schemas/service-order.schema';
import { type RequesterTicketHistoryType } from '@template/shared/domain/ticket-history.util';
import {
  type PublicTicketHistory,
  type RequesterHistoryFormValues,
  type TicketHistory,
  type TicketHistoryFormValues,
} from '@template/shared/schemas/ticket-history.schema';
import { type TicketPeople, type TicketPerson } from '@template/shared/schemas/ticket-person.schema';
import { type TicketRelation } from '@template/shared/schemas/ticket-relation.schema';
import {
  type TicketRemovedItem,
  type TicketRemovedKind,
} from '@template/shared/schemas/ticket-removed.schema';
import {
  type MyTicket,
  type OpenedTicket,
  type PublicTicket,
  type RequesterDefaults,
  type Ticket,
  type TicketAssigneeOption,
  type TicketNotice,
  type TicketFormValues,
  type TicketProblemTypeOption,
  type TicketListQuery,
  type UpdateTicketInput,
} from '@template/shared/schemas/ticket.schema';
import {
  type CreateTicketStockItemInput,
  type TicketStockItem,
  type TicketStockOption,
} from '@template/shared/schemas/ticket-stock-item.schema';
import { type WhatsappNotice } from '@template/shared/schemas/whatsapp-notice.schema';

import { apiDownload, apiRequest, type Downloaded, uploadFile } from './http-client';

/** Os indicadores do painel, como a API os devolve. */
export type TicketDashboard = {
  total: number;
  open: number;
  inProgress: number;
  /** Parados, esperando alguém de fora do TI — os dois estágios de espera somados. */
  waiting: number;
  /** Encerrados com o problema tratado — com e sem ressalva. */
  resolved: number;
  cancelled: number;
  averageResolutionHours: number | null;
  byProblemType: { key: string; count: number }[];
  byDepartment: { key: string; count: number }[];
};

/**
 * Chamadas da API de chamados. Nada aqui decide nada — é a tradução de uma intenção em uma
 * requisição, para que os view-models não montem URL à mão.
 */
export const ticketsApi = {
  /** Lista pública e mínima dos sistemas válidos para vincular um chamado a uma Issue. */
  /** O chamado de um link de consulta — o link assinado que vai nas mensagens de WhatsApp. */
  findByAccessToken: (token: string) =>
    apiRequest<PublicTicket>(`/tickets/access/${encodeURIComponent(token)}`),

  /**
   * O convite de chamado: o link assinado que o bot de WhatsApp manda a quem escreve `/chamado`.
   * Devolve com quem a pessoa quer falar e o telefone dela, para o formulário abrir preenchido.
   */
  /** O que o formulário já traz preenchido: os dados da pessoa logada no admin-console. */
  requesterDefaults: () => apiRequest<RequesterDefaults>('/tickets/requester-defaults'),
  /** Os chamados que a pessoa logada abriu, mais recentes primeiro. */
  mine: () => apiRequest<MyTicket[]>('/tickets/mine'),
  invite: (token: string) =>
    apiRequest<TicketInvite>(`/tickets/invites/${encodeURIComponent(token)}`),

  /** Quem pode ser o responsável por um chamado desta área — público, para o formulário. */
  /** Os tipos de problema da área: a lista fixa mais os cadastrados na hora. */
  problemTypeOptions: (area: TicketArea) =>
    apiRequest<TicketProblemTypeOption[]>('/tickets/problem-type-options', { query: { area } }),

  /** Cadastra na hora o tipo digitado na busca; devolve a opção, já na lista de todos. */
  registerProblemType: (area: TicketArea, name: string) =>
    apiRequest<TicketProblemTypeOption>('/tickets/problem-types', {
      method: 'POST',
      body: { area, name },
    }),

  /** Troca as máquinas do chamado pela lista escolhida (vazia desvincula todas). */
  updateComputers: (id: number, computerIds: number[]) =>
    apiRequest<Ticket>(`/tickets/${id}/computers`, { method: 'PUT', body: { computerIds } }),

  /** Os itens de um depósito que podem entrar num chamado, com a sobra de cada um. */
  stockOptions: (source: TicketStockSource) =>
    apiRequest<TicketStockOption[]>('/tickets/stock-options', { query: { source } }),

  /** Os itens de estoque do chamado, das duas prateleiras. */
  stockItems: (id: number) => apiRequest<TicketStockItem[]>(`/tickets/${id}/stock-items`),

  /** Vincula um item do depósito ao chamado — reservado até o encerramento. */
  addStockItem: (id: number, input: CreateTicketStockItemInput) =>
    apiRequest<TicketStockItem>(`/tickets/${id}/stock-items`, { method: 'POST', body: input }),

  /** Tira o item do chamado (só com o chamado aberto). */
  removeStockItem: (id: number, itemId: number) =>
    apiRequest<void>(`/tickets/${id}/stock-items/${itemId}`, { method: 'DELETE' }),

  assigneeOptions: (area: TicketArea) =>
    apiRequest<TicketAssigneeOption[]>('/tickets/assignee-options', { query: { area } }),

  /**
   * Avisa pelo WhatsApp que o chamado ficou pronto, pelo número do responsável. Devolve o
   * desfecho: quando não é `sent`, a tela oferece o link manual.
   */
  notifyReady: (id: number) =>
    apiRequest<TicketNotice>(`/tickets/${id}/whatsapp-notice`, { method: 'POST' }),

  whatsappNotices: (id: number) => apiRequest<WhatsappNotice[]>(`/tickets/${id}/whatsapp-notices`),

  retryWhatsappNotice: (id: number, noticeId: number) =>
    apiRequest<WhatsappNotice>(`/tickets/${id}/whatsapp-notices/${noticeId}/retry`, {
      method: 'POST',
    }),

  systemProjectOptions: () =>
    apiRequest<{ id: number; name: string }[]>('/tickets/system-project-options'),

  list: (query: Partial<TicketListQuery>) =>
    apiRequest<Paginated<Ticket>>('/tickets', {
      query: {
        drill: query.drill ? drillParam(query.drill) : undefined,
        page: query.page,
        pageSize: query.pageSize,
        search: query.search,
        status: query.status,
        statusGroup: query.statusGroup,
        priority: query.priority,
        area: query.area,
        department: query.department,
        problemType: query.problemType,
        projectId: query.projectId,
        assigneeId: query.assigneeId,
        /* Sem isto a ficha da máquina pedia "os chamados DESTA máquina" e recebia os da fila
           inteira — inclusive os de Sistema. */
        computerId: query.computerId,
      },
    }),

  /**
   * Os indicadores da fila. `area` é o contexto do menu (#13): sem ela, os números seriam a
   * soma das três áreas enquanto a lista logo abaixo mostra uma só.
   */
  dashboard: (area?: TicketArea) =>
    apiRequest<TicketDashboard>('/tickets/dashboard', { query: { area } }),

  /** As áreas que esta pessoa atende — alimenta o seletor de contexto do menu (#13). */
  myAreas: () => apiRequest<TicketArea[]>('/tickets/areas/mine'),

  /** Baixa o relatório com os MESMOS filtros da fila — sem página, é a lista inteira. */
  exportReport: (query: Partial<TicketListQuery>, format: ReportFormat): Promise<Downloaded> =>
    apiDownload('/tickets/export', {
      query: {
        format,
        drill: query.drill ? drillParam(query.drill) : undefined,
        search: query.search,
        status: query.status,
        statusGroup: query.statusGroup,
        priority: query.priority,
        area: query.area,
        department: query.department,
        problemType: query.problemType,
        projectId: query.projectId,
        assigneeId: query.assigneeId,
        computerId: query.computerId,
      },
    }),

  findById: (id: number) => apiRequest<Ticket>(`/tickets/${id}`),

  update: (id: number, body: UpdateTicketInput) =>
    apiRequest<Ticket>(`/tickets/${id}`, { method: 'PATCH', body }),

  /** Soma uma área PARTICIPANTE ao chamado (#13) — a área original não muda. */
  addArea: (id: number, area: TicketArea) =>
    apiRequest<Ticket>(`/tickets/${id}/areas`, { method: 'POST', body: { area } }),

  /** Tira uma área participante. A área original nunca sai por aqui. */
  removeArea: (id: number, area: TicketArea) =>
    apiRequest<Ticket>(`/tickets/${id}/areas/${area}`, { method: 'DELETE' }),

  /**
   * Abre um chamado.
   *
   * O print e os anexos vão primeiro, direto para o storage (link assinado); só então o chamado
   * é gravado, levando a chave de cada arquivo. Se um envio falhar, nada é gravado — e o que já
   * subiu fica na área temporária, que o servidor limpa no dia seguinte.
   */
  create: async (
    values: TicketFormValues,
    screenshot: File | null,
    attachments: readonly File[] = [],
  ) => {
    const sentScreenshot = screenshot
      ? await uploadFile('/tickets/upload-url', screenshot)
      : undefined;
    const sentAttachments = await Promise.all(
      attachments.map((file) => uploadFile('/tickets/upload-url', file)),
    );

    return apiRequest<OpenedTicket>('/tickets', {
      method: 'POST',
      body: toTicketBody(values, sentScreenshot, sentAttachments),
    });
  },

  /** Os arquivos de um chamado, pelo painel. */
  attachments: (ticketId: number) =>
    apiRequest<TicketAttachment[]>(`/tickets/${ticketId}/attachments`),

  /**
   * Junta arquivos a um chamado já aberto.
   *
   * Cada arquivo vai direto para o storage; depois, um registro só com todos: a API confere a
   * leva inteira antes de guardar qualquer um, e registrar de um em um deixaria o chamado num
   * meio-termo quando o terceiro fosse recusado.
   */
  attach: async (ticketId: number, files: readonly File[]) => {
    const attachments = await uploadAll(ticketId, files);

    return apiRequest<TicketAttachment[]>(`/tickets/${ticketId}/attachments`, {
      method: 'POST',
      body: { attachments },
    });
  },

  removeAttachment: (ticketId: number, attachmentId: number) =>
    apiRequest<void>(`/tickets/${ticketId}/attachments/${attachmentId}`, { method: 'DELETE' }),

  /** A linha do tempo de um chamado — a ordem de serviço. */
  histories: (ticketId: number) => apiRequest<TicketHistory[]>(`/tickets/${ticketId}/histories`),

  /**
   * Lança um histórico — é o que muda o estágio do chamado.
   *
   * Os arquivos vão primeiro, direto para o storage; o histórico é gravado levando a chave de
   * cada um. Ou existe o histórico COM os anexos dele, ou não existe histórico nenhum.
   */
  createHistory: async (
    ticketId: number,
    values: TicketHistoryFormValues,
    files: readonly File[] = [],
  ) => {
    const attachments = await uploadAll(ticketId, files);

    return apiRequest<TicketHistory>(`/tickets/${ticketId}/histories`, {
      method: 'POST',
      body: {
        type: values.type,
        description: values.description,
        isVisibleToRequester: values.isVisibleToRequester,
        minutesSpent: values.minutesSpent.trim(),
        attachments,
        notifyUserIds: values.notifyUserIds,
      },
    });
  },

  /** Todas as pessoas ativas do admin-console — quem pode ser vinculado a um chamado. */
  peopleOptions: () => apiRequest<TicketPerson[]>('/tickets/people-options'),

  /** Todas as pessoas com a foto: o diretório de onde o rosto de qualquer tela tira a foto. */
  peopleDirectory: () => apiRequest<TicketPerson[]>('/tickets/people-directory'),

  /**
   * Quem tem acesso a um módulo (com `area`) ou a algum (sem ela), com a foto — o "Responsável" e
   * os "Participantes" da tarefa e o filtro de responsável. Não é o diretório inteiro.
   */
  teamOptions: (area?: TicketArea) =>
    apiRequest<TicketAssigneeOption[]>(
      area ? `/tickets/team-options?area=${encodeURIComponent(area)}` : '/tickets/team-options',
    ),

  /** A equipe do sistema: gestores e administradores com módulo — o "Quem fez" da manutenção. */
  staffOptions: () => apiRequest<TicketAssigneeOption[]>('/tickets/staff-options'),

  /** As pessoas do chamado, no painel: os vinculados e quem pode ser avisado de um andamento. */
  people: (ticketId: number) => apiRequest<TicketPeople>(`/tickets/${ticketId}/people`),

  /** Troca a lista inteira de vinculados — pelo painel ou pela Central. */
  updateWatchers: (ticketId: number, userIds: readonly string[]) =>
    apiRequest<TicketPerson[]>(`/tickets/${ticketId}/watchers`, {
      method: 'PUT',
      body: { userIds },
    }),

  /** Chamados relacionados a este chamado. */
  relations: (ticketId: number) =>
    apiRequest<TicketRelation[]>(`/tickets/${ticketId}/relations`),

  /** Vincula outro chamado a este. */
  addRelation: (ticketId: number, relatedTicketId: number) =>
    apiRequest<TicketRelation[]>(`/tickets/${ticketId}/relations`, {
      method: 'POST',
      body: { relatedTicketId },
    }),

  /** Remove o vínculo com outro chamado. */
  removeRelation: (ticketId: number, relatedTicketId: number) =>
    apiRequest<TicketRelation[]>(`/tickets/${ticketId}/relations/${relatedTicketId}`, {
      method: 'DELETE',
    }),

  /** O que foi tirado do chamado — anexos, máquinas, pessoas, itens, vínculos e áreas. */
  removed: (ticketId: number) => apiRequest<TicketRemovedItem[]>(`/tickets/${ticketId}/removed`),

  /** Desfaz a remoção de um deles. */
  restoreRemoved: (ticketId: number, kind: TicketRemovedKind, itemId: number) =>
    apiRequest<void>(`/tickets/${ticketId}/removed/${kind}/${itemId}/restore`, { method: 'POST' }),

  /**
   * Quem pediu (ou alguém vinculado) escreve no chamado pela Central: responder ou reabrir.
   * Os arquivos sobem pelo link da ABERTURA — quem pede não tem o link de quem atende.
   */
  createRequesterHistory: async (
    ticketId: number,
    type: RequesterTicketHistoryType,
    values: RequesterHistoryFormValues,
    files: readonly File[] = [],
  ) => {
    const attachments = await Promise.all(
      files.map((file) => uploadFile('/tickets/upload-url', file)),
    );

    return apiRequest<PublicTicketHistory>(`/tickets/${ticketId}/requester-histories`, {
      method: 'POST',
      body: {
        type,
        description: values.description,
        attachments,
        notifyUserIds: values.notifyUserIds,
      },
    });
  },

  /**
   * EMITE a ordem de serviço do chamado, em PDF.
   *
   * `POST`, e não `GET`: a emissão registra a impressão digital do arquivo, para ele poder ser
   * conferido depois. Sem mudança no chamado desde a última, volta o mesmo documento.
   */
  serviceOrder: (ticketId: number): Promise<Downloaded> =>
    apiDownload(`/tickets/${ticketId}/service-order`, { method: 'POST' }),

  /** A conferência PÚBLICA de uma ordem de serviço emitida — pelo código inteiro ou o curto. */
  verifyServiceOrder: (reference: string) =>
    apiRequest<PublicServiceOrder>(`/service-orders/${encodeURIComponent(reference)}`),

  /** Consulta pública pelo protocolo. Devolve menos campos que o painel, de propósito. */
  findByProtocol: (protocol: string) =>
    apiRequest<PublicTicket>(`/tickets/protocol/${encodeURIComponent(protocol)}`),
};

/** Envia os arquivos de um chamado já aberto pelo link de quem atende. */
function uploadAll(ticketId: number, files: readonly File[]): Promise<StagedFile[]> {
  return Promise.all(
    files.map((file) => uploadFile(`/tickets/${ticketId}/attachments/upload-url`, file)),
  );
}

/** O corpo da abertura: os campos e as chaves dos arquivos já enviados. Vazio não vai. */
function toTicketBody(
  values: TicketFormValues,
  screenshot: StagedFile | undefined,
  attachments: StagedFile[],
): Record<string, unknown> {
  return {
    requesterName: values.requesterName,
    area: values.area,
    department: values.department,
    problemType: values.problemType,
    priority: values.priority,
    contactPhone: values.contactPhone,
    description: values.description,
    notifyWhatsapp: values.notifyWhatsapp,
    anydeskId: values.anydeskId || undefined,
    projectId: values.projectId || undefined,
    customSystemName: values.customSystemName || undefined,
    assigneeId: values.assigneeId || undefined,
    watcherIds: values.watcherIds ?? [],
    screenshot,
    attachments,
  };
}
