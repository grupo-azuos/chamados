import { z } from 'zod';

import { COMPUTER_KINDS } from '../domain/computer-kind.util';
import { DISPOSAL_ORIGINS, DISPOSAL_TYPE_MAX_LENGTH } from '../domain/disposal.util';
import { PART_CONDITIONS } from '../domain/part-catalog.util';
import { TICKET_PRIORITIES, TICKET_STATUSES } from '../domain/ticket-status.util';
import { archivedFilterSchema, archiveSchema } from './archive.schema';
import { disposalTypeSchema } from './computer.schema';
import { partCategorySchema } from './part.schema';

/**
 * O CONTRATO do Descarte da Infraestrutura.
 *
 * Reúne numa lista só tudo o que saiu de uso: computadores de Máquinas, peças baixadas do Estoque
 * (direto ou via chamado) e itens livres cadastrados na própria tela de Descarte.
 */
export const DISPOSAL_ITEM_NAME_MAX_LENGTH = 200;
export const DISPOSAL_ITEM_REASON_MAX_LENGTH = 500;
export const DISPOSAL_MAX_QUANTITY = 999;

export { DISPOSAL_TYPE_MAX_LENGTH, disposalTypeSchema };

export const disposalOriginSchema = z.enum(DISPOSAL_ORIGINS, {
  error: 'Escolha de onde vem o item descartado',
});

export const disposalReasonOptionSchema = z.object({
  value: disposalTypeSchema,
  label: z.string().trim().min(1),
});

export type DisposalReasonOption = z.infer<typeof disposalReasonOptionSchema>;

export const createDisposalReasonSchema = z.object({
  name: disposalTypeSchema,
});

export type CreateDisposalReasonInput = z.input<typeof createDisposalReasonSchema>;

const disposalCategorySchema = partCategorySchema;

/** Observação opcional do descarte; texto vazio vira nulo. */
const disposalNoteSchema = z
  .string()
  .trim()
  .max(
    DISPOSAL_ITEM_REASON_MAX_LENGTH,
    `A observação pode ter até ${DISPOSAL_ITEM_REASON_MAX_LENGTH} caracteres`,
  )
  .transform((value) => (value === '' ? null : value))
  .nullable()
  .optional();

const optionalPositiveId = z.coerce.number<number>().int().positive().nullable().optional();

const disposalQuantitySchema = z.coerce
  .number<number>({ error: 'A quantidade precisa ser um número' })
  .int('A quantidade precisa ser um número inteiro')
  .min(1, 'A quantidade precisa ser pelo menos 1')
  .max(DISPOSAL_MAX_QUANTITY, `A quantidade pode ir até ${DISPOSAL_MAX_QUANTITY}`);

const optionalItemNameSchema = z
  .string()
  .trim()
  .max(
    DISPOSAL_ITEM_NAME_MAX_LENGTH,
    `O nome pode ter até ${DISPOSAL_ITEM_NAME_MAX_LENGTH} caracteres`,
  )
  .optional();

/** Metadados completos da máquina descartada ou vinculada ao descarte. */
export const disposalComputerMetaSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  displayName: z.string().nullable(),
  kind: z.enum(COMPUTER_KINDS).nullable(),
  department: z.string().nullable(),
  responsibleId: z.string().nullable(),
  responsibleName: z.string().nullable(),
  os: z.string().nullable(),
  platform: z.string().nullable(),
  cpuModel: z.string().nullable(),
  totalMemoryBytes: z.number().nullable(),
  totalDiskBytes: z.number().nullable(),
  localIp: z.string().nullable(),
  macAddress: z.string().nullable(),
  agentVersion: z.string().nullable(),
  lastSeenAt: z.iso.datetime().nullable(),
  notes: z.string().nullable(),
});

export type DisposalComputerMeta = z.infer<typeof disposalComputerMetaSchema>;

/** Metadados completos da peça do Estoque descartada ou vinculada ao descarte. */
export const disposalPartMetaSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  category: disposalCategorySchema,
  condition: z.enum(PART_CONDITIONS),
  balance: z.number().int().min(0),
  balanceAfter: z.number().int().min(0).nullable(),
  handledBy: z.string().nullable(),
});

export type DisposalPartMeta = z.infer<typeof disposalPartMetaSchema>;

/** Metadados completos do chamado vinculado ao descarte. */
export const disposalTicketMetaSchema = z.object({
  id: z.number().int().positive(),
  protocol: z.string(),
  status: z.enum(TICKET_STATUSES),
  priority: z.enum(TICKET_PRIORITIES),
  problemType: z.string(),
  requesterName: z.string(),
  assignee: z.string().nullable(),
  department: z.string(),
  description: z.string(),
  createdAt: z.iso.datetime(),
});

export type DisposalTicketMeta = z.infer<typeof disposalTicketMetaSchema>;

/** Um item na lista unificada do Descarte (máquina, peça do estoque ou item livre). */
export const disposalEntrySchema = z.object({
  /** Chave estável na grade ("computer:4", "part:12", "manual:7"). */
  key: z.string(),
  origin: disposalOriginSchema,
  /** Identificador real na tabela de origem (computerId, partMovementId ou disposalItemId). */
  recordId: z.number().int().positive(),
  name: z.string(),
  code: z.string().nullable(),
  category: disposalCategorySchema.nullable(),
  quantity: z.number().int().positive(),
  /** Motivo do descarte (dinâmico, ou chave antiga `defect`/`scrap`). */
  type: disposalTypeSchema,
  /** Observação livre opcional sobre o descarte. */
  reason: z.string().nullable(),
  department: z.string().nullable(),
  responsibleId: z.string().nullable(),
  responsibleName: z.string().nullable(),
  computerKind: z.enum(COMPUTER_KINDS).nullable(),
  computerId: z.number().int().positive().nullable(),
  computerLabel: z.string().nullable(),
  partId: z.number().int().positive().nullable(),
  partName: z.string().nullable(),
  ticketId: z.number().int().positive().nullable(),
  ticketProtocol: z.string().nullable(),
  /** Se o descarte pode ser estornado direto pela tela de Descarte. */
  canRevert: z.boolean(),
  disposedAt: z.iso.datetime(),
  createdBy: z.string().nullable(),
  updatedAt: z.iso.datetime().nullable().optional(),
  updatedBy: z.string().nullable().optional(),
  computerMeta: disposalComputerMetaSchema.nullable().optional(),
  partMeta: disposalPartMetaSchema.nullable().optional(),
  ticketMeta: disposalTicketMetaSchema.nullable().optional(),
  /** Nulo em uso; preenchido quando estornado (peça do estoque ou item livre), para o "Desfazer". */
  archive: archiveSchema.optional(),
});

export type DisposalEntry = z.infer<typeof disposalEntrySchema>;

/** Cadastrar um descarte a partir de Máquinas (PC), do Estoque (peça) ou como item livre. */
export const createDisposalSchema = z
  .object({
    origin: disposalOriginSchema,
    type: disposalTypeSchema,
    reason: disposalNoteSchema,
    computerId: optionalPositiveId,
    partId: optionalPositiveId,
    ticketId: optionalPositiveId,
    name: optionalItemNameSchema,
    category: disposalCategorySchema.optional(),
    quantity: disposalQuantitySchema.optional(),
  })
  .superRefine((value, context) => {
    if (value.origin === 'computer' && !value.computerId) {
      context.addIssue({
        code: 'custom',
        path: ['computerId'],
        message: 'Escolha a máquina para descartar',
      });
    }
    if (value.origin === 'part' && !value.partId) {
      context.addIssue({
        code: 'custom',
        path: ['partId'],
        message: 'Escolha a peça do estoque',
      });
    }
    if (value.origin === 'manual' && !value.name?.trim()) {
      context.addIssue({
        code: 'custom',
        path: ['name'],
        message: 'Informe o nome do item descartado',
      });
    }
  });

export type CreateDisposalInput = z.input<typeof createDisposalSchema>;
export type ParsedCreateDisposalInput = z.output<typeof createDisposalSchema>;

/** Corrigir um item livre do Descarte (nome, categoria, quantidade, motivo, observação e vínculos). */
export const updateManualDisposalSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Informe o nome do item descartado')
    .max(
      DISPOSAL_ITEM_NAME_MAX_LENGTH,
      `O nome pode ter até ${DISPOSAL_ITEM_NAME_MAX_LENGTH} caracteres`,
    )
    .optional(),
  category: disposalCategorySchema.optional(),
  quantity: disposalQuantitySchema.optional(),
  type: disposalTypeSchema.optional(),
  reason: disposalNoteSchema,
  computerId: optionalPositiveId,
  partId: optionalPositiveId,
  ticketId: optionalPositiveId,
});

export type UpdateManualDisposalInput = z.input<typeof updateManualDisposalSchema>;
export type ParsedUpdateManualDisposalInput = z.output<typeof updateManualDisposalSchema>;

export const disposalListQuerySchema = z.object({
  search: z.string().trim().optional(),
  origin: disposalOriginSchema.optional(),
  type: disposalTypeSchema.optional(),
  ticketId: optionalPositiveId,
  archived: archivedFilterSchema,
});

export type DisposalListQuery = z.infer<typeof disposalListQuerySchema>;
