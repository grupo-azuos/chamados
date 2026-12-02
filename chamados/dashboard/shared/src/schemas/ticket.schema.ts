import { z } from 'zod';

import { anydeskFormSchema, anydeskSchema } from '../domain/anydesk.util';
import { contactPhoneSchema } from '../domain/phone.util';
import {
  problemTypeFitsArea,
  TICKET_AREAS,
  TICKET_PROBLEM_TYPE_NAME_MAX_LENGTH,
} from '../domain/ticket-catalog.util';
import {
  DEFAULT_TICKET_PRIORITY,
  TICKET_PRIORITIES,
  TICKET_STATUS_GROUPS,
  TICKET_STATUSES,
} from '../domain/ticket-status.util';
import { boardDrillParamSchema } from './board-drill.schema';
import { paginationQuerySchema } from './pagination.schema';
import { reportFormatSchema } from './report.schema';
import { ticketAttachmentSchema } from './ticket-attachment.schema';
import { MAX_STAGED_FILES, stagedFileSchema } from './staged-file.schema';
import { publicTicketHistorySchema } from './ticket-history.schema';
import { departmentNameSchema } from './department.schema';
import { ticketPersonSchema, watcherIdsSchema } from './ticket-person.schema';

/**
 * O CONTRATO do chamado. Um schema, duas pontas: a API o usa como DTO e Swagger (via
 * `createZodDto`) e a web o usa para validar o formulário. É o que garante que a mensagem
 * embaixo do campo seja a mesma que a API devolveria.
 *
 * As mensagens são TEXTO DE TELA — por isso em português (CONTRIBUTING §1).
 */
export const REQUESTER_NAME_MAX_LENGTH = 200;
export const DESCRIPTION_MAX_LENGTH = 5000;
export const SOLUTION_MAX_LENGTH = 5000;

export { CONTACT_PHONE_MAX_LENGTH } from '../domain/phone.util';
export { ANYDESK_MIN_DIGITS, ANYDESK_MAX_DIGITS } from '../domain/anydesk.util';

/**
 * A mensagem de lista fechada, em português.
 *
 * O Zod recusa um valor fora da lista com um texto em inglês que enumera as opções internas
 * ("Invalid enum value. Expected 'analyze' | ..."). Esse texto chega ao rodapé do campo, e a
 * régua do projeto é clara: o usuário vê, é português (CONTRIBUTING §1). Aqui ele é trocado
 * por uma frase que diz o que fazer — as opções a pessoa já está vendo no próprio `select`.
 */
const chooseFrom = (what: string) => ({ error: () => ({ message: `Escolha ${what}` }) });

export const ticketStatusSchema = z.enum(TICKET_STATUSES, chooseFrom('uma situação da lista'));
export const ticketPrioritySchema = z.enum(TICKET_PRIORITIES, chooseFrom('a urgência'));
export const ticketDepartmentSchema = departmentNameSchema('Escolha seu departamento');
export const ticketAreaSchema = z.enum(TICKET_AREAS, chooseFrom('a área do chamado'));
/**
 * O tipo de problema é a CHAVE da lista fixa (`printer`) ou o NOME de um tipo cadastrado na
 * hora ("Leitor de código de barras"). Por isso é texto, e não `enum`: a lista cresce sem
 * migration. Quem garante que o valor existe na área é o servidor.
 */
export const ticketProblemTypeSchema = z
  .string({ error: 'Escolha o tipo de problema' })
  .trim()
  .min(1, 'Escolha o tipo de problema')
  .max(
    TICKET_PROBLEM_TYPE_NAME_MAX_LENGTH,
    `O tipo de problema pode ter até ${TICKET_PROBLEM_TYPE_NAME_MAX_LENGTH} caracteres`,
  );

/**
 * O tipo de problema precisa COMBINAR com a área: "ar-condicionado" não existe em Infra, e
 * "rede caiu" não existe em Manutenção. A checagem de enum sozinha não garante isso — ela só
 * sabe que o valor existe em ALGUMA área (é a união das três). Por isso vai num `superRefine`,
 * de quem é dono dos dois campos ao mesmo tempo.
 */
function checkProblemTypeMatchesArea(
  value: { area: string; problemType: string },
  ctx: z.RefinementCtx,
): void {
  if (problemTypeFitsArea(value.area as never, value.problemType)) return;

  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    message: 'Escolha um tipo de problema da área selecionada',
    path: ['problemType'],
  });
}

/** O nome do sistema que a pessoa DIGITOU por não achá-lo na lista — texto livre, curto. */
export const CUSTOM_SYSTEM_NAME_MAX_LENGTH = 120;

const customSystemNameSchema = z
  .string()
  .trim()
  .max(
    CUSTOM_SYSTEM_NAME_MAX_LENGTH,
    `O nome do sistema pode ter até ${CUSTOM_SYSTEM_NAME_MAX_LENGTH} caracteres`,
  );

const requesterNameSchema = z
  .string({ error: 'Informe seu nome' })
  .trim()
  .min(1, 'Informe seu nome')
  .max(REQUESTER_NAME_MAX_LENGTH, `O nome pode ter até ${REQUESTER_NAME_MAX_LENGTH} caracteres`);

const descriptionSchema = z
  .string({ error: 'Descreva o problema' })
  .trim()
  .min(1, 'Descreva o problema')
  .max(DESCRIPTION_MAX_LENGTH, `A descrição pode ter até ${DESCRIPTION_MAX_LENGTH} caracteres`);

/**
 * O chamado como o PAINEL do TI o enxerga — tudo.
 *
 * `protocol` é derivado do `id` e vem pronto do servidor: se cada tela formatasse por conta
 * própria, o número no aviso sairia diferente do número na tela.
 *
 * `screenshotUrl` é um link ASSINADO e temporário para o print no storage, gerado a cada leitura.
 * Não é endereço fixo de propósito — endereço fixo vazado vira acesso permanente à imagem.
 */
export const ticketSchema = z.object({
  id: z.number().int(),
  protocol: z.string(),
  status: ticketStatusSchema,
  priority: ticketPrioritySchema,
  requesterName: z.string(),
  /**
   * A ÁREA de quem atende (Infra, Sistema ou Manutenção) — escolhida por quem abre, pelo que
   * PARECE o problema (#13). É dela que depende quem enxerga o chamado: só quem tem cargo
   * nesta área (ou nalguma das `participantAreas`) consegue ler e atender.
   */
  area: ticketAreaSchema,
  department: ticketDepartmentSchema,
  problemType: ticketProblemTypeSchema,
  /**
   * Áreas ADICIONAIS, somadas à área original depois que o chamado já existe — ex.: um
   * chamado de Infra que também precisa de Manutenção. Quem gerencia alguma área do chamado
   * pode somar outra; a área original nunca entra aqui, só as que vieram depois.
   */
  participantAreas: z.array(ticketAreaSchema),
  anydeskId: z.string().nullable(),
  contactPhone: z.string().nullable(),
  notifyWhatsapp: z.boolean(),
  description: z.string(),
  screenshotUrl: z.string().nullable(),

  /**
   * A MÁQUINA em que o problema aconteceu — quem preenche é o TI, atendendo.
   *
   * Nulo é o normal no começo: todo chamado nasce sem máquina, porque quem abre descreve o
   * problema e não sabe (nem precisa saber) qual computador o sistema conhece por qual nome.
   * O nome vem junto para a lista não precisar de uma segunda consulta só para mostrá-lo.
   */
  computerId: z.number().int().nullable(),
  computerName: z.string().nullable(),
  /**
   * TODAS as máquinas do chamado — um atendimento pode passar por várias (o monitor trocado
   * em duas mesas). `computerId` acima é a primeira delas, mantida para quem lê uma só.
   */
  computers: z.array(z.object({ id: z.number().int(), name: z.string() })).optional(),

  /** O sistema/projeto vinculado ao chamado (quando aplicável, ex: área de Sistema). */
  projectId: z.number().int().nullable().optional(),
  projectName: z.string().nullable().optional(),
  /**
   * O sistema que quem abriu DIGITOU, por não estar na lista. Sem vínculo com o cadastro de
   * sistemas, e por isso sem Issue no GitHub — só o nome, para quem atende saber do que se trata.
   */
  customSystemName: z.string().nullable().optional(),
  githubIssueNumber: z.number().int().nullable().optional(),
  githubIssueUrl: z.string().nullable().optional(),

  assignee: z.string().nullable(),
  /**
   * O id de quem é o responsável. O `assignee` de cima é o NOME, para mostrar; este é quem ele
   * é de fato — é por este id que o sistema acha o WhatsApp vinculado do responsável. Nulo em
   * chamado sem responsável e nos antigos, de antes de o id existir.
   */
  assigneeId: z.string().nullable().optional(),
  solution: z.string().nullable(),
  createdAt: z.iso.datetime(),
  startedAt: z.iso.datetime().nullable(),
  resolvedAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
  updatedBy: z.string().nullable(),
});

export type Ticket = z.infer<typeof ticketSchema>;

/**
 * O chamado como QUEM ABRIU o enxerga na consulta por protocolo — de propósito, menos.
 *
 * A consulta é pública: basta o protocolo, e protocolo é sequencial. Por isso o telefone de
 * contato, o responsável e o que foi feito NÃO saem daqui. Quem consulta confere a situação
 * do que pediu; não vira uma porta para ler o cadastro dos outros.
 */
export const publicTicketSchema = ticketSchema
  .pick({
    id: true,
    protocol: true,
    status: true,
    priority: true,
    requesterName: true,
    area: true,
    department: true,
    problemType: true,
    anydeskId: true,
    description: true,
    screenshotUrl: true,
    createdAt: true,
    /* O sistema do chamado de Sistema: a Central leva quem pediu ao mapa dele. */
    projectId: true,
    projectName: true,
  })
  .extend({
    /**
     * Os arquivos que ACOMPANHARAM o chamado.
     *
     * Saem na consulta pública porque são de quem abriu: ela precisa conferir que a nota
     * fiscal chegou, e rever o vídeo que mandou. Mexer neles é outra história — excluir só
     * pelo painel, com identidade (ver o controller de anexos).
     */
    attachments: z.array(ticketAttachmentSchema),
    /**
     * A LINHA DO TEMPO que quem abriu pode ver: só os históricos marcados como visíveis, e
     * sem o bastidor (identidade de quem escreveu, tempo gasto). É por ela que a pessoa
     * acompanha o pedido — "aguardando a peça chegar" responde mais do que uma situação.
     */
    histories: z.array(publicTicketHistorySchema),
    /**
     * As PESSOAS VINCULADAS ao chamado — gente do admin-console que acompanha e escreve nele
     * junto de quem abriu (a "OS com envolvidos" do Tasy). Só nome e id: e-mail e telefone
     * ficam fora da consulta.
     */
    watchers: z.array(ticketPersonSchema),
    /** Quem pode receber aviso de um andamento escrito por quem está olhando. */
    notifiable: z.array(ticketPersonSchema),
    /**
     * Quem está olhando pode ESCREVER aqui pela Central (responder, anexar, reabrir)? Só quem
     * abriu e quem está vinculado; o TI escreve pelo painel, onde fica o bastidor.
     */
    canReply: z.boolean(),
  });

export type PublicTicket = z.infer<typeof publicTicketSchema>;

/**
 * Um chamado na lista "Meus chamados" — o que a pessoa abriu, logada. Só o resumo: o detalhe
 * (linha do tempo, arquivos) sai pela consulta do número, que devolve o `PublicTicket`.
 */
export const myTicketSchema = ticketSchema
  .pick({
    id: true,
    protocol: true,
    status: true,
    priority: true,
    area: true,
    problemType: true,
    description: true,
    createdAt: true,
  })
  .extend({
    /** Está na lista porque a pessoa foi VINCULADA (e não porque abriu). */
    isWatching: z.boolean(),
  });

export type MyTicket = z.infer<typeof myTicketSchema>;

/**
 * O que o formulário de abrir chamado já traz preenchido — os dados da pessoa no
 * admin-console (`GET /api/v1/me/profile`).
 *
 * O NOME é da identidade e não se muda aqui. Telefone e departamento vêm sugeridos e a pessoa
 * corrige; `department` é `null` quando o texto do admin-console não bate com um único
 * departamento da lista.
 */
export const requesterDefaultsSchema = z.object({
  name: z.string(),
  email: z.email(),
  phone: z.string().nullable(),
  department: ticketDepartmentSchema.nullable(),
  jobTitle: z.string().nullable(),
});

export type RequesterDefaults = z.infer<typeof requesterDefaultsSchema>;

/** O id que o autenticador entrega é curto; o teto existe só para o campo não aceitar um texto qualquer. */
const ASSIGNEE_ID_MAX_LENGTH = 128;

/** O valor do filtro de responsável que pede os chamados SEM responsável. */
export const TICKET_UNASSIGNED_FILTER = 'none';

/** Uma pessoa que pode ser escolhida como responsável: só o que a tela pública precisa mostrar. */
export const ticketAssigneeOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** A foto do admin-console — o filtro de responsável mostra quem é pelo rosto. */
  avatarUrl: z.string().nullable().optional(),
});
export type TicketAssigneeOption = z.infer<typeof ticketAssigneeOptionSchema>;

/** O convite de chamado, como a tela pública o recebe ao abrir o link do WhatsApp. */
export const ticketInviteSchema = z.object({
  assignee: ticketAssigneeOptionSchema,
  areas: z.array(ticketAreaSchema),
  phone: z.string().nullable(),
});

/** Uma opção de tipo de problema: a chave (ou o nome, no cadastrado) e o rótulo. */
export const ticketProblemTypeOptionSchema = z.object({
  value: z.string(),
  label: z.string(),
});
export type TicketProblemTypeOption = z.infer<typeof ticketProblemTypeOptionSchema>;

/** De qual área são os tipos de problema pedidos. */
export const ticketProblemTypeOptionsQuerySchema = z.object({ area: ticketAreaSchema });

/**
 * CADASTRAR um tipo de problema na hora — pela busca do campo, quando o que a pessoa procura
 * não está na lista. Grava na hora, e o tipo passa a aparecer para todos daquela área.
 */
export const createTicketProblemTypeSchema = z.object({
  area: ticketAreaSchema,
  name: ticketProblemTypeSchema,
});
export type CreateTicketProblemTypeInput = z.infer<typeof createTicketProblemTypeSchema>;

/** De qual área são os responsáveis pedidos. */
export const ticketAssigneeOptionsQuerySchema = z.object({ area: ticketAreaSchema });

/**
 * A equipe de um módulo (o "Responsável" e os "Participantes" da tarefa, o filtro de responsável):
 * com `area`, quem tem aquele módulo liberado; sem ela, quem tem algum.
 */
export const ticketTeamOptionsQuerySchema = z.object({ area: ticketAreaSchema.optional() });

/**
 * O desfecho de um aviso por WhatsApp. `queued` é o caminho feliz: o aviso entrou na fila de
 * saída e o servidor o entrega em seguida (ver `whatsapp-notice.schema`). `sent` sobra para a
 * mensagem que saiu na hora. Os demais dizem por que nem entrou na fila — e a tela oferece o
 * link manual no lugar.
 */
export const TICKET_NOTICE_OUTCOMES = [
  'queued',
  'sent',
  'not_configured',
  'not_connected',
  'not_linked',
  'recipient_not_found',
  'limit_reached',
  'no_assignee',
  'not_wanted',
  'failed',
] as const;
export type TicketNoticeOutcome = (typeof TICKET_NOTICE_OUTCOMES)[number];

export const ticketNoticeSchema = z.object({ outcome: z.enum(TICKET_NOTICE_OUTCOMES) });

/**
 * O que ABRIR um chamado devolve: o chamado, mais o que aconteceu com o aviso de WhatsApp —
 * a tela diz "enviamos o protocolo para o seu WhatsApp" só quando ele de fato saiu.
 */
export const openedTicketSchema = ticketSchema.extend({
  openingNotice: z.enum(TICKET_NOTICE_OUTCOMES),
});
export type OpenedTicket = z.infer<typeof openedTicketSchema>;
export type TicketNotice = z.infer<typeof ticketNoticeSchema>;

/** Por que o aviso não saiu, em palavras de gente — o que a tela mostra junto do link manual. */
export const TICKET_NOTICE_MESSAGES: Record<
  Exclude<TicketNoticeOutcome, 'sent' | 'queued'>,
  string
> = {
  not_configured: 'O WhatsApp não está configurado nesta instalação.',
  not_connected: 'O WhatsApp do responsável está desconectado.',
  not_linked: 'O responsável ainda não vinculou o WhatsApp.',
  recipient_not_found: 'O telefone informado no chamado não tem WhatsApp.',
  limit_reached: 'O responsável já atingiu o limite de mensagens de hoje.',
  no_assignee: 'O chamado ainda não tem responsável.',
  not_wanted: 'Quem abriu o chamado não pediu aviso por WhatsApp.',
  failed: 'Não consegui enviar pelo WhatsApp agora.',
};

/**
 * Abrir chamado. É público — quem envia não tem identidade, então tudo que identifica a
 * pessoa vem daqui mesmo (nome, telefone). O que NÃO vem do corpo: a situação (todo chamado
 * nasce aberto) e a solução — esses são do TI, e aceitá-los aqui deixaria qualquer um abrir
 * um chamado já resolvido por outra pessoa. O responsável pode ser ESCOLHIDO (`assigneeId`),
 * mas só entre os que atendem a área; o nome dele nunca vem do corpo.
 *
 * O print e os anexos NÃO viajam aqui: o navegador já os enviou direto para o storage, por link
 * assinado (ver `staged-file.schema`), e o corpo leva só a chave de cada um. Quem confere o
 * arquivo de verdade (formato, tamanho) é o servidor, com o que o storage mediu.
 */
export const createTicketSchema = z
  .object({
    requesterName: requesterNameSchema,
    area: ticketAreaSchema,
    department: ticketDepartmentSchema,
    problemType: ticketProblemTypeSchema,
    anydeskId: anydeskSchema.optional(),
    priority: ticketPrioritySchema.default(DEFAULT_TICKET_PRIORITY),
    contactPhone: contactPhoneSchema,
    /**
     * Vem de uma caixa de seleção, e num formulário multipart todo campo chega como texto:
     * `"true"` e `true` precisam significar a mesma coisa. Qualquer outro valor é "não" —
     * ninguém é inscrito em aviso por engano de digitação.
     */
    notifyWhatsapp: z
      .preprocess((value) => value === true || value === 'true', z.boolean())
      .default(false),
    description: descriptionSchema,
    projectId: z
      .preprocess(
        (value) => (value === '' ? null : value),
        z.coerce.number<number>().int().positive().nullable(),
      )
      .optional(),
    /**
     * O sistema é OPCIONAL: quem abre pode não saber qual é, ou o sistema não estar na lista.
     * Neste caso a pessoa digita o nome, e ele vem aqui — vale só quando não há `projectId`.
     */
    customSystemName: z.preprocess(
      (value) => (value === '' ? undefined : value),
      customSystemNameSchema.optional(),
    ),
    /**
     * O responsável que quem abre ESCOLHEU, entre os que atendem aquela área. Opcional: sem
     * escolha, o chamado nasce sem responsável, como sempre. O servidor confere se o escolhido
     * de fato atende a área — o id vem de uma tela pública e não é de confiança.
     */
    assigneeId: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().trim().min(1).max(ASSIGNEE_ID_MAX_LENGTH).optional(),
    ),
    /**
     * As pessoas do admin-console VINCULADAS na abertura — acompanham e escrevem no chamado
     * junto de quem abriu. O servidor confere cada id no diretório: vem de uma tela, não é de
     * confiança.
     */
    watcherIds: watcherIdsSchema.default([]),
    /** O print do erro, já enviado. */
    screenshot: stagedFileSchema.optional(),
    /** Os demais anexos, já enviados. O teto de verdade é por formato, e é do domínio. */
    attachments: z.array(stagedFileSchema).max(MAX_STAGED_FILES).default([]),
  })
  .superRefine(checkProblemTypeMatchesArea);

export type CreateTicketInput = z.input<typeof createTicketSchema>;

/**
 * O MESMO contrato, na forma do FORMULÁRIO: na tela todo campo é texto, e texto vazio é "".
 *
 * As regras e as mensagens são as de cima — por isso o erro embaixo do campo é o mesmo que a
 * API devolveria. O que muda é só a forma: o servidor transforma "" em nulo; o formulário
 * não precisa saber disso.
 */
export const ticketFormSchema = z
  .object({
    requesterName: requesterNameSchema,
    area: ticketAreaSchema,
    department: ticketDepartmentSchema,
    problemType: ticketProblemTypeSchema,
    anydeskId: anydeskFormSchema,
    priority: ticketPrioritySchema,
    contactPhone: contactPhoneSchema,
    notifyWhatsapp: z.boolean(),
    description: descriptionSchema,
    projectId: z.string().default(''),
    customSystemName: customSystemNameSchema.default(''),
    assigneeId: z.string().default(''),
    watcherIds: watcherIdsSchema.default([]),
  })
  .superRefine(checkProblemTypeMatchesArea);

export type TicketFormValues = z.input<typeof ticketFormSchema>;

/**
 * Os DADOS do chamado que o TI corrige no painel. Campo AUSENTE não mexe; campo NULO limpa.
 *
 * Nada que identifique quem abriu entra aqui: corrigir o nome ou o telefone de um chamado
 * alheio apagaria o que a pessoa de fato escreveu.
 *
 * **O estágio e a solução NÃO entram aqui, de propósito.** Eles só mudam por um HISTÓRICO
 * lançado na ordem de serviço (`createTicketHistorySchema`): é o que garante que toda mudança
 * de estágio tenha quem, quando e por quê na linha do tempo. Aceitar `status` aqui seria uma
 * porta lateral para encerrar um chamado sem deixar rastro.
 *
 * Cada alteração feita por aqui vira, sozinha, um histórico de "Alteração de dados".
 */
export const updateTicketSchema = z.object({
  priority: ticketPrioritySchema.optional(),
  /**
   * Reclassificar a área — quem abriu escolheu pelo que parecia; quem atende descobre que
   * era de outra área. Só quem gerencia (cargo de gestor+) numa das áreas atuais do chamado
   * pode mudar isto (ver `TicketsService.update`).
   */
  area: ticketAreaSchema.optional(),
  /**
   * O tipo do problema É corrigível pelo painel: quem abre escolhe pelo que parece, e quem
   * atende descobre o que era. Sem isso, o mapa de "o que mais dá problema" fica torto para
   * sempre — ele é somado justamente por este campo.
   */
  problemType: ticketProblemTypeSchema.optional(),
  /** A máquina do chamado. Nulo DESVINCULA — é como se corrige um vínculo errado. */
  computerId: z.number().int().positive().nullable().optional(),
  /** O sistema do chamado. Nulo DESVINCULA. */
  projectId: z.number().int().positive().nullable().optional(),
  /** O sistema digitado por não estar na lista. Nulo limpa o nome digitado. */
  customSystemName: z
    .preprocess((value) => (value === '' ? null : value), customSystemNameSchema.nullable())
    .optional(),
  /**
   * TROCAR O RESPONSÁVEL — só o super admin. Para os demais o campo é recusado pelo servidor:
   * quem assume um chamado vira responsável ao lançar o primeiro histórico (`toTicketMove`), e
   * não escolhendo o próprio nome. O NOME (`assignee`) nunca vem do corpo: sai do cadastro de
   * quem tem este id.
   */
  assigneeId: z.string().trim().min(1).max(ASSIGNEE_ID_MAX_LENGTH).optional(),
});

export type UpdateTicketInput = z.input<typeof updateTicketSchema>;

/**
 * A forma do formulário de DADOS do chamado, no painel.
 *
 * `area` entra aqui porque reclassificar é parte de atender: quem pegou o chamado é quem
 * percebe que ele é de outra área. A API decide se quem está atendendo PODE mudar — o
 * formulário só manda o valor escolhido.
 */
export const ticketDataFormSchema = z
  .object({
    priority: ticketPrioritySchema,
    area: ticketAreaSchema,
    problemType: ticketProblemTypeSchema,
    /**
     * No formulário a máquina é TEXTO, como todo campo de `select`: vazio quer dizer "nenhuma".
     * Quem traduz para número (ou nulo) é o view-model, na hora de enviar.
     */
    computerId: z.string(),
    /** O sistema de software selecionado no select. */
    projectId: z.string().optional(),
    /** O sistema digitado por não estar na lista. */
    customSystemName: customSystemNameSchema.default(''),
    /**
     * O responsável escolhido no select — só o super admin vê o campo. Vazio ou igual ao atual
     * quer dizer "não trocar": o view-model só manda o campo quando ele de fato mudou.
     */
    assigneeId: z.string().optional(),
  })
  .superRefine(checkProblemTypeMatchesArea);

export type TicketDataFormValues = z.input<typeof ticketDataFormSchema>;

/** Até quantas máquinas um chamado vincula — mais que isso é inventário, não atendimento. */
export const MAX_TICKET_COMPUTERS = 50;

/**
 * As MÁQUINAS do chamado, de uma vez: a lista inteira escolhida no diálogo. Lista vazia
 * desvincula todas. A repetição some, não vira erro.
 */
export const updateTicketComputersSchema = z.object({
  computerIds: z
    .array(z.number().int().positive())
    .max(MAX_TICKET_COMPUTERS, `Escolha até ${MAX_TICKET_COMPUTERS} máquinas`)
    .transform((ids) => [...new Set(ids)]),
});
export type UpdateTicketComputersInput = z.input<typeof updateTicketComputersSchema>;

/**
 * Somar uma área PARTICIPANTE a um chamado já aberto (#13) — ex.: um chamado de Infra que
 * também precisa de Manutenção. A área original não entra aqui: ela já está em `area`.
 */
export const addTicketAreaSchema = z.object({
  area: ticketAreaSchema,
});

export type AddTicketAreaInput = z.infer<typeof addTicketAreaSchema>;

export const ticketListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  /** Os chamados DESTA máquina — é a consulta da ficha do computador. */
  computerId: z.coerce.number<number>().int().positive().optional(),
  /** Os chamados DESTE sistema de software. */
  projectId: z.coerce.number<number>().int().positive().optional(),
  /**
   * Os chamados DESTE responsável, pelo id — ou `TICKET_UNASSIGNED_FILTER` para os que ainda
   * não têm ninguém, a fila de quem precisa ser pego.
   */
  assigneeId: z.string().trim().min(1).max(ASSIGNEE_ID_MAX_LENGTH).optional(),
  status: ticketStatusSchema.optional(),
  /**
   * Um GRUPO de estágios de uma vez — "aguardando" (os dois) ou "resolvidos" (com e sem
   * ressalva). É o filtro dos cartões do topo, que contam o grupo inteiro.
   */
  statusGroup: z.enum(TICKET_STATUS_GROUPS, chooseFrom('um grupo de estágios')).optional(),
  priority: ticketPrioritySchema.optional(),
  area: ticketAreaSchema.optional(),
  department: ticketDepartmentSchema.optional(),
  problemType: ticketProblemTypeSchema.optional(),
  /** O recorte de um clique no painel (`board-drill.schema`): estreita a lista ao item clicado. */
  drill: boardDrillParamSchema.optional(),
});

export type TicketListQuery = z.infer<typeof ticketListQuerySchema>;

/**
 * Os INDICADORES da fila: os cartões de cima e os dois gráficos.
 *
 * `area` é o CONTEXTO em que a pessoa está (#13), e não um filtro que ela escolhe. Sem ele os
 * números seriam a soma das três áreas enquanto a lista logo abaixo mostra uma só — e o
 * "98 abertos" de Infraestrutura apareceria em Manutenção, onde não existe nenhum.
 *
 * Continua opcional: sem área, os indicadores são de tudo o que a pessoa enxerga (é o que a
 * ficha do computador e qualquer leitura futura sem contexto precisam).
 */
export const ticketDashboardQuerySchema = z.object({
  area: ticketAreaSchema.optional(),
});

export type TicketDashboardQuery = z.infer<typeof ticketDashboardQuerySchema>;

/**
 * Baixar o relatório: os MESMOS filtros da lista, sem página — o arquivo sai com tudo que
 * casou, não só a página aberta na tela.
 */
export const ticketReportQuerySchema = ticketListQuerySchema
  .omit({ page: true, pageSize: true })
  .extend({ format: reportFormatSchema });

export type TicketReportQuery = z.infer<typeof ticketReportQuerySchema>;
