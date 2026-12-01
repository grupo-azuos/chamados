import { z } from 'zod';

import { ALERT_METRICS } from '../domain/computer-alert.util';
import { COMPUTER_KINDS } from '../domain/computer-kind.util';
import { DISPOSAL_TYPE_MAX_LENGTH } from '../domain/disposal.util';
import { HEALTH_STATUSES } from '../domain/computer-health.util';
import { RESOURCE_CONDITIONS } from '../domain/computer-resource.util';
import { COMPUTER_UPGRADE_FILTERS } from '../domain/computer-upgrade.util';
import { PREVENTIVE_STATUSES } from '../domain/maintenance.util';
import { boardDrillParamSchema } from './board-drill.schema';
import { departmentIdSchema, departmentNameSchema } from './department.schema';
import { MAX_PAGE_SIZE, paginatedSchema, paginationQuerySchema } from './pagination.schema';
import { reportFormatSchema } from './report.schema';

/**
 * O CONTRATO do computador. Um schema, duas pontas: a API o usa como DTO e Swagger e a web o
 * usa para validar o formulário.
 *
 * As mensagens são TEXTO DE TELA — por isso em português (CONTRIBUTING §1).
 */
export const COMPUTER_NAME_MAX_LENGTH = 120;
export const DISPLAY_NAME_MAX_LENGTH = 120;
export const RESPONSIBLE_ID_MAX_LENGTH = 120;
export const COMPUTER_NOTES_MAX_LENGTH = 2000;
export const BLOCK_REASON_MAX_LENGTH = 300;
export const DISPOSAL_REASON_MAX_LENGTH = 300;

/** Motivo cadastrável do descarte (dinâmico — sem lista fixa). */
export const disposalTypeSchema = z
  .string({ error: 'Escolha ou cadastre um motivo' })
  .trim()
  .min(1, 'Escolha ou cadastre um motivo')
  .max(
    DISPOSAL_TYPE_MAX_LENGTH,
    `O motivo pode ter até ${DISPOSAL_TYPE_MAX_LENGTH} caracteres`,
  );

export const healthStatusSchema = z.enum(HEALTH_STATUSES, {
  error: 'Escolha uma situação de saúde da lista',
});

export const computerKindSchema = z.enum(COMPUTER_KINDS, {
  error: 'Escolha se é desktop ou notebook',
});

/**
 * O filtro de alertas da lista: qualquer alerta aberto, ou só o de uma peça. "CPU elevada" é
 * a máquina com o alerta de processador ABERTO agora — a mesma régua da ficha, para a lista
 * e a ficha nunca discordarem.
 */
export const COMPUTER_ALERT_FILTERS = ['any', ...ALERT_METRICS] as const;

export type ComputerAlertFilter = (typeof COMPUTER_ALERT_FILTERS)[number];

/**
 * O filtro da PREVENTIVA: a mesma situação do selo da tela (em dia, vencida, nunca feita), mais
 * "precisa de manutenção" — vencida OU nunca feita, que pedem a mesma visita e é o atalho do
 * painel.
 */
export const COMPUTER_PREVENTIVE_FILTERS = ['needed', 'due', 'never', 'ok'] as const;

export type ComputerPreventiveFilter = (typeof COMPUTER_PREVENTIVE_FILTERS)[number];

/**
 * O NOME do departamento, como a tela o mostra. No computador ele não é gravado: a máquina
 * guarda o ID do RH (`departmentId`), e o servidor escreve o nome na resposta. Os contratos
 * de leitura (manutenção, painel, orçamento) continuam recebendo o nome.
 */
export const departmentSchema = departmentNameSchema('Escolha um departamento da lista');

const computerNameSchema = z
  .string({ error: 'Informe o nome da máquina' })
  .trim()
  .min(1, 'Informe o nome da máquina')
  .max(COMPUTER_NAME_MAX_LENGTH, `O nome pode ter até ${COMPUTER_NAME_MAX_LENGTH} caracteres`);

const optionalText = (max: number, tooLong: string) =>
  z
    .string()
    .trim()
    .max(max, tooLong)
    .transform((value) => (value === '' ? null : value))
    .nullable();

const displayNameSchema = optionalText(
  DISPLAY_NAME_MAX_LENGTH,
  `O nome do dispositivo pode ter até ${DISPLAY_NAME_MAX_LENGTH} caracteres`,
);

/**
 * O RESPONSÁVEL é uma PESSOA do diretório do escritório (admin-console), pelo ID — nunca um nome
 * digitado. O servidor confere que o id existe lá antes de gravar.
 */
const responsibleIdSchema = z
  .string({ error: 'Escolha o responsável na lista de pessoas' })
  .trim()
  .min(1, 'Escolha o responsável na lista de pessoas')
  .max(RESPONSIBLE_ID_MAX_LENGTH, 'Escolha o responsável na lista de pessoas');

/** A observação livre do TI sobre a máquina — é também onde a migração guardou os nomes antigos. */
const notesSchema = optionalText(
  COMPUTER_NOTES_MAX_LENGTH,
  `A observação pode ter até ${COMPUTER_NOTES_MAX_LENGTH} caracteres`,
);

const blockReasonSchema = optionalText(
  BLOCK_REASON_MAX_LENGTH,
  `O motivo pode ter até ${BLOCK_REASON_MAX_LENGTH} caracteres`,
);

/** Um aviso que baixou a nota de saúde, como a tela o recebe. */
export const healthWarningSchema = z.object({
  severity: z.enum(['attention', 'critical']),
  message: z.string(),
});

/**
 * Os fatos de hardware da máquina, do último envio do agente.
 *
 * Tudo é nulo até a primeira conexão: um computador é cadastrado no dashboard ANTES de o
 * agente ser instalado nele, e durante esse intervalo não há o que mostrar. Nulo diz "ainda
 * não sei"; zero diria "medi e deu zero", que é outra coisa.
 */
export const computerHardwareSchema = z.object({
  hostname: z.string().nullable().optional(),
  os: z.string().nullable(),
  platform: z.string().nullable(),
  platformVersion: z.string().nullable(),
  kernelVersion: z.string().nullable(),
  arch: z.string().nullable(),
  cpuModel: z.string().nullable(),
  logicalCpus: z.number().int().nullable(),
  physicalCpus: z.number().int().nullable(),
  totalMemoryBytes: z.number().nullable(),
  macAddress: z.string().nullable(),
  localIp: z.string().nullable(),
  totalDiskBytes: z.number().nullable(),
  freeDiskBytes: z.number().nullable(),
  uptimeSeconds: z.number().nullable(),
  bootTime: z.iso.datetime().nullable(),
});

export const computerSchema = z.object({
  id: z.number().int(),
  /** Nome técnico atual informado pelo agente; antes da primeira coleta, usa o nome do cadastro. */
  name: z.string(),
  /** O apelido que o TI deu. Quando existe, é ele que aparece nas listas. */
  displayName: z.string().nullable(),
  /** A pessoa do diretório responsável pela máquina — o que é GRAVADO. */
  responsibleId: z.string().nullable(),
  /**
   * O nome e a foto dessa pessoa, lidos do diretório na hora da resposta. Nulos quando não há
   * responsável, quando o id não existe mais lá ou quando o diretório não respondeu: a tela
   * mostra "(Sem responsável)".
   */
  responsibleName: z.string().nullable(),
  responsibleAvatarUrl: z.string().nullable(),
  /** O departamento OFICIAL, pelo id do RH — o que é GRAVADO. */
  departmentId: z.number().int().nullable(),
  /** O nome atual desse departamento no RH. Nulo sem departamento ou com o RH sem resposta. */
  departmentName: z.string().nullable(),
  /**
   * A observação do TI. É onde ficaram o responsável, o departamento e o local antigos, nas
   * linhas "… anterior: <nome>" que as migrations escreveram.
   */
  notes: z.string().nullable(),
  kind: computerKindSchema,

  hardware: computerHardwareSchema,

  healthScore: z.number().int().min(0).max(100),
  healthStatus: healthStatusSchema,
  warnings: z.array(healthWarningSchema),

  /**
   * Se existe uma conexão do agente ABERTA agora. Não é coluna do banco: é a conexão viva.
   * Como campo salvo, uma máquina ficaria presa em "online" depois de queda de energia.
   */
  isOnline: z.boolean(),
  lastSeenAt: z.iso.datetime().nullable(),
  agentVersion: z.string().nullable(),

  /** Arquivada sai das listas, mas não do banco — nada do histórico é destruído. */
  isArchived: z.boolean(),

  /**
   * DESCARTADA: saiu de uso de vez, com motivo e data. Também não some do banco.
   *
   * `disposedAt` nulo é o que diz que a máquina está em uso — não existe um booleano à parte
   * para isso, porque dois campos dizendo a mesma coisa acabam discordando.
   */
  disposedAt: z.iso.datetime().nullable(),
  disposalType: disposalTypeSchema.nullable(),
  disposalReason: z.string().nullable(),

  /** Bloqueada tem a conexão recusada, mesmo com token válido. */
  isBlocked: z.boolean(),
  blockReason: z.string().nullable(),

  createdAt: z.iso.datetime(),
  createdBy: z.string(),
  updatedAt: z.iso.datetime().nullable(),
  updatedBy: z.string().nullable(),
});

export type Computer = z.infer<typeof computerSchema>;

/**
 * A máquina COMO A LISTA do inventário a mostra: com quantos chamados ela deu no mês.
 *
 * O número não entra no `computerSchema` de propósito. Ele é uma conta da LISTA — cadastrar,
 * bloquear ou descartar uma máquina não sabem esse número, e colocá-lo no contrato de todas
 * as respostas obrigaria cada uma delas a inventar um zero. Zero e "não contei" são coisas
 * diferentes, e a tela erraria a leitura.
 */
export const computerListItemSchema = computerSchema.extend({
  ticketsThisMonth: z.number().int().nonnegative(),
  /** Nulo para máquinas fora de uso; calculado pela mesma régua do quadro de preventivas. */
  preventiveStatus: z.enum(PREVENTIVE_STATUSES).nullable(),
  lastPreventiveAt: z.iso.datetime().nullable(),
  activeAlerts: z.number().int().nonnegative(),
  /** De QUAIS peças são os alertas abertos — é o que conta "CPU elevada" no topo da lista. */
  activeAlertMetrics: z.array(z.enum(ALERT_METRICS)),
});

export type ComputerListItem = z.infer<typeof computerListItemSchema>;

/**
 * Cadastrar um computador. Só o nome — o resto chega quando o agente conectar pela primeira
 * vez.
 *
 * O cadastro vem ANTES da instalação de propósito: é ele que gera o token. Sem isso, qualquer
 * máquina que descobrisse o endereço do servidor entraria sozinha no inventário.
 */
export const createComputerSchema = z.object({
  name: computerNameSchema,
  kind: computerKindSchema,
  displayName: displayNameSchema.optional(),
  responsibleId: responsibleIdSchema.nullable().optional(),
  departmentId: departmentIdSchema.nullable().optional(),
  notes: notesSchema.optional(),
});

export type CreateComputerInput = z.input<typeof createComputerSchema>;

/**
 * A resposta do cadastro: o computador e o TOKEN, em texto puro.
 *
 * É a ÚNICA vez que o token existe legível. O banco guarda só o hash dele, como senha — se
 * esta resposta se perder, não há como recuperá-lo, só gerar outro.
 */
export const createdComputerSchema = z.object({
  computer: computerSchema,
  token: z.string(),
});

export type CreatedComputer = z.infer<typeof createdComputerSchema>;

/**
 * O que o TI altera. Nada de hardware entra aqui: aquilo é medido, não digitado — corrigir à
 * mão faria a ficha discordar da máquina de verdade na próxima conexão.
 */
export const updateComputerSchema = z.object({
  kind: computerKindSchema.optional(),
  displayName: displayNameSchema.optional(),
  responsibleId: responsibleIdSchema.nullable().optional(),
  departmentId: departmentIdSchema.nullable().optional(),
  notes: notesSchema.optional(),
  isArchived: z.boolean().optional(),
  isBlocked: z.boolean().optional(),
  blockReason: blockReasonSchema.optional(),
});

export type UpdateComputerInput = z.input<typeof updateComputerSchema>;

/** A forma do formulário de identificação, no painel. */
export const computerFormSchema = z.object({
  displayName: z.string().max(DISPLAY_NAME_MAX_LENGTH, `Até ${DISPLAY_NAME_MAX_LENGTH} caracteres`),
  /* O id da pessoa escolhida na lista; vazio é "sem responsável". Não há campo de digitar nome. */
  responsibleId: z
    .string()
    .max(RESPONSIBLE_ID_MAX_LENGTH, 'Escolha o responsável na lista de pessoas'),
  /* O id do departamento do RH, como texto do seletor (`'12'`); vazio é "sem departamento". */
  departmentId: z.union([
    z.string().regex(/^[1-9]\d*$/, 'Escolha um departamento da lista'),
    z.literal(''),
  ]),
  notes: z.string().max(COMPUTER_NOTES_MAX_LENGTH, `Até ${COMPUTER_NOTES_MAX_LENGTH} caracteres`),
  /* Vazio é o cadastro recém-aberto: a pessoa ESCOLHE, o formulário não presume desktop. */
  kind: z
    .union([computerKindSchema, z.literal('')])
    .refine((kind) => kind !== '', 'Escolha se é desktop ou notebook'),
});

export type ComputerFormValues = z.input<typeof computerFormSchema>;

/**
 * A forma do formulário de CADASTRO.
 *
 * É o de identificação mais o nome da máquina, que só existe aqui: depois de cadastrada, o
 * nome é o que o agente informa, e digitá-lo à mão faria a ficha discordar da máquina de
 * verdade na primeira conexão.
 */
export const computerCreateFormSchema = computerFormSchema.extend({
  name: computerNameSchema,
});

export type ComputerCreateFormValues = z.input<typeof computerCreateFormSchema>;

const queryBooleanSchema = z.union([
  z.boolean(),
  z.enum(['true', 'false']).transform((value) => value === 'true'),
]);

/**
 * O valor do filtro "Responsável" que pede as máquinas SEM ninguém — e não uma pessoa. Não
 * colide com id do diretório, que é UUID.
 */
export const COMPUTER_NO_RESPONSIBLE_FILTER = 'none';

/**
 * O valor do filtro "Departamento" que pede as máquinas SEM departamento — as que ninguém pôs em
 * departamento nenhum e as que estão no "Não informado" do RH. Não colide com id do RH, que é
 * número.
 */
export const COMPUTER_NO_DEPARTMENT_FILTER = 'none';

export const computerListQuerySchema = paginationQuerySchema.extend({
  search: z.string().trim().optional(),
  /**
   * A pessoa do diretório (o id, que é o que o cadastro guarda) ou
   * `COMPUTER_NO_RESPONSIBLE_FILTER`.
   */
  responsibleId: z.string().trim().min(1).max(RESPONSIBLE_ID_MAX_LENGTH).optional(),
  /** O departamento oficial pelo id do RH, ou `COMPUTER_NO_DEPARTMENT_FILTER`. */
  departmentId: z
    .union([z.literal(COMPUTER_NO_DEPARTMENT_FILTER), z.coerce.number<number>().int().positive()])
    .optional(),
  healthStatus: healthStatusSchema.optional(),
  kind: computerKindSchema.optional(),
  /** Query strings precisam distinguir "false" de true; Boolean("false") não serve. */
  onlyOnline: queryBooleanSchema.optional(),
  onlyOffline: queryBooleanSchema.optional(),
  alert: z.enum(COMPUTER_ALERT_FILTERS).optional(),
  /** Qual recurso está pedindo atenção (disco, memória, tempo sem reiniciar) — `computer-resource.util`. */
  resourceCondition: z.enum(RESOURCE_CONDITIONS).optional(),
  preventive: z.enum(COMPUTER_PREVENTIVE_FILTERS).optional(),
  /** Quem precisa de upgrade: qualquer motivo, ou um só (`computer-upgrade.util`). */
  upgrade: z.enum(COMPUTER_UPGRADE_FILTERS).optional(),
  /** Por padrão as arquivadas NÃO vêm: elas saíram de uso e só atrapalhariam a lista. */
  includeArchived: z.coerce.boolean<boolean>().optional(),
  /**
   * As DESCARTADAS também ficam de fora por padrão, e esta chave as traz SOZINHAS: é a
   * consulta da tela de Descarte, que é uma lista de quem saiu, não do parque.
   */
  onlyDisposed: z.coerce.boolean<boolean>().optional(),
  disposalType: disposalTypeSchema.optional(),
  /** O recorte de um clique no painel (`board-drill.schema`): estreita a lista ao item clicado. */
  drill: boardDrillParamSchema.optional(),
});

/**
 * Descartar uma máquina: escolher ou cadastrar o motivo e, se quiser, deixar uma observação.
 *
 * A data não entra no corpo — ela é o instante em que a decisão foi registrada, carimbado
 * pelo servidor. Deixar digitar faria o histórico aceitar uma saída "de ontem" lançada por
 * quem quisesse ajustar o passado.
 */
export const disposeComputerSchema = z.object({
  type: disposalTypeSchema,
  reason: optionalText(
    DISPOSAL_REASON_MAX_LENGTH,
    `A observação pode ter até ${DISPOSAL_REASON_MAX_LENGTH} caracteres`,
  ).optional(),
});

export type DisposeComputerInput = z.input<typeof disposeComputerSchema>;

/** A forma do formulário de descarte. */
export const disposalFormSchema = z.object({
  type: disposalTypeSchema,
  reason: z
    .string()
    .trim()
    .max(DISPOSAL_REASON_MAX_LENGTH, `Até ${DISPOSAL_REASON_MAX_LENGTH} caracteres`)
    .optional(),
});

export type DisposalFormValues = z.input<typeof disposalFormSchema>;

export type ComputerListQuery = z.infer<typeof computerListQuerySchema>;

/**
 * Baixar o relatório do inventário: os MESMOS filtros da lista, sem página — o arquivo sai
 * com todo o parque que casou com o filtro, não só a página aberta na tela.
 */
export const computerReportQuerySchema = computerListQuerySchema
  .omit({ page: true, pageSize: true })
  .extend({ format: reportFormatSchema });

export type ComputerReportQuery = z.infer<typeof computerReportQuerySchema>;

/** Uma amostra da série temporal de uso, para o gráfico das últimas horas. */
export const computerSampleSchema = z.object({
  sampledAt: z.iso.datetime(),
  cpuPercent: z.number(),
  memoryPercent: z.number(),
  diskPercent: z.number(),
  networkBytesPerSec: z.number(),
});

export type ComputerSample = z.infer<typeof computerSampleSchema>;

/**
 * Um EPISÓDIO de alerta, como a tela o recebe.
 *
 * É um período, não um instante: abre quando a medida passa do limite e fecha quando ela
 * volta (ver `computer-alert.util`). `recoveredAt` nulo é problema acontecendo agora — é essa
 * diferença que a ficha da máquina mostra em vermelho.
 */
export const computerAlertSchema = z.object({
  id: z.number().int(),
  computerId: z.number().int(),
  metric: z.enum(ALERT_METRICS),
  /** O pior valor visto no episódio, não o que o disparou: é ele que diz o tamanho. */
  peakValue: z.number(),
  threshold: z.number(),
  status: z.enum(['active', 'recovered']),
  startedAt: z.iso.datetime(),
  recoveredAt: z.iso.datetime().nullable(),
  /** O programa que mais consumia a medida no estouro. Palpite honesto, não acusação. */
  causeProcess: z.string().nullable(),
});

export type ComputerAlert = z.infer<typeof computerAlertSchema>;

/**
 * Quantos alertas por página na ficha da máquina.
 *
 * Vinte e cinco, e não os cinquenta do resto do sistema: uma máquina ruim acumula centenas de
 * episódios, e a lista fica ENTRE o painel ao vivo e os chamados. Página grande demais aqui
 * empurra o resto da ficha para fora da tela.
 */
export const ALERT_PAGE_SIZE = 25;

export const computerAlertListQuerySchema = paginationQuerySchema.extend({
  pageSize: z.coerce.number<number>().int().min(1).max(MAX_PAGE_SIZE).default(ALERT_PAGE_SIZE),
});

export type ComputerAlertListQuery = z.infer<typeof computerAlertListQuerySchema>;

/**
 * A página de alertas, COM O TOTAL.
 *
 * O total não é enfeite: sem ele a tela não sabe quantas páginas existem, e a lista voltaria
 * a ser truncada em silêncio — exatamente o que a trava do CONTRIBUTING §15 proíbe.
 */
export const paginatedComputerAlertSchema = paginatedSchema(computerAlertSchema);

export type PaginatedComputerAlerts = z.infer<typeof paginatedComputerAlertSchema>;

/** Somente os dados necessários para escolher o responsável no cadastro do dispositivo. */
export const computerResponsibleSchema = z.object({
  id: z.string(),
  name: z.string(),
  /** A foto no admin-console — o campo de pessoa mostra a foto ou as iniciais. */
  avatarUrl: z.string().nullable(),
});
export type ComputerResponsible = z.infer<typeof computerResponsibleSchema>;
