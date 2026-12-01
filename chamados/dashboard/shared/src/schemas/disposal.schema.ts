import { z } from 'zod';

import { COMPUTER_KINDS } from '../domain/computer-kind.util';
import { DISPOSAL_ORIGINS, DISPOSAL_TYPES } from '../domain/disposal.util';
import { PART_CATEGORIES } from '../domain/part-catalog.util';
import { archivedFilterSchema, archiveSchema } from './archive.schema';

/**
 * O CONTRATO do Descarte da Infraestrutura.
 *
 * Reúne numa lista só tudo o que saiu de uso: computadores do inventário, peças baixadas do
 * depósito (direto ou via chamado) e itens livres cadastrados na própria tela de Descarte.
 */
export const DISPOSAL_ITEM_NAME_MAX_LENGTH = 200;
export const DISPOSAL_ITEM_REASON_MAX_LENGTH = 500;
export const DISPOSAL_MAX_QUANTITY = 999;

export const disposalOriginSchema = z.enum(DISPOSAL_ORIGINS, {
  error: 'Escolha de onde vem o item descartado',
});

export const disposalTypeSchema = z.enum(DISPOSAL_TYPES, {
  error: 'Escolha se o item está com defeito ou virou lixo',
});

const disposalCategorySchema = z.enum(PART_CATEGORIES, {
  error: 'Escolha uma categoria da lista',
});

const disposalReasonSchema = z
  .string({ error: 'Diga por que o item saiu de uso' })
  .trim()
  .min(1, 'Diga por que o item saiu de uso')
  .max(
    DISPOSAL_ITEM_REASON_MAX_LENGTH,
    `O motivo pode ter até ${DISPOSAL_ITEM_REASON_MAX_LENGTH} caracteres`,
  );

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

/** Um item na lista unificada do Descarte (computador, peça do depósito ou item livre). */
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
  type: disposalTypeSchema,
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
  /** Nulo em uso; preenchido quando estornado (peça do depósito ou item livre), para o "Desfazer". */
  archive: archiveSchema.optional(),
});

export type DisposalEntry = z.infer<typeof disposalEntrySchema>;

/** Cadastrar um descarte a partir do inventário (PC), do depósito (peça) ou como item livre. */
export const createDisposalSchema = z
  .object({
    origin: disposalOriginSchema,
    type: disposalTypeSchema,
    reason: disposalReasonSchema,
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
        message: 'Escolha a peça do depósito',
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

/** Corrigir um item livre do Descarte (nome, categoria, quantidade, tipo, motivo e vínculos). */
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
  reason: disposalReasonSchema.optional(),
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
