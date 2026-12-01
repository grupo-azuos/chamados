import { type DisposalReason } from './inventory-stock.util';

/**
 * O DESCARTE da Infraestrutura: o que saiu de uso (máquina, peça do estoque ou item livre), o
 * motivo (cadastrável) e observações opcionais.
 *
 * **Descartar não apaga nada.** A máquina continua com histórico inteiro; a peça do estoque vira
 * linha de extrato (`disposal`) com baixa no saldo; o item livre fica registrado e pode ser
 * estornado sem sumir do banco.
 */

/** Chaves antigas preservadas apenas para ler registros gravados antes do catálogo dinâmico. */
export const DISPOSAL_TYPES = ['defect', 'scrap'] as const;

export type BuiltinDisposalType = (typeof DISPOSAL_TYPES)[number];

/** Motivo do descarte — valor cadastrado dinamicamente ou chave antiga (`defect`/`scrap`). */
export type DisposalType = string;

export const DISPOSAL_TYPE_MAX_LENGTH = 120;

/** De onde veio o item descartado: máquinas (PC), estoque (peça) ou cadastro livre. */
export const DISPOSAL_ORIGINS = ['computer', 'part', 'manual'] as const;

export type DisposalOrigin = (typeof DISPOSAL_ORIGINS)[number];

export const DISPOSAL_ORIGIN_LABELS: Record<DisposalOrigin, string> = {
  computer: 'Máquinas',
  part: 'Estoque',
  manual: 'Item livre',
};

export function disposalOriginLabel(origin: DisposalOrigin): string {
  return DISPOSAL_ORIGIN_LABELS[origin];
}

export function disposalOriginTone(origin: DisposalOrigin): 'brand' | 'warning' | 'neutral' {
  if (origin === 'computer') return 'brand';

  return origin === 'part' ? 'warning' : 'neutral';
}

/** Rótulos legíveis para as chaves antigas; motivos cadastrados já vêm prontos para a tela. */
export const DISPOSAL_TYPE_LABELS: Record<string, string> = {
  defect: 'Com defeito',
  scrap: 'Lixo',
};

export function disposalTypeLabel(type: DisposalType): string {
  return DISPOSAL_TYPE_LABELS[type] ?? type;
}

/** Explicação mantida para as chaves antigas; motivos novos dispensam legenda fixa. */
export const DISPOSAL_TYPE_HINTS: Record<string, string> = {
  defect: 'Ainda rende peça, ou volta depois de um conserto.',
  scrap: 'Não funciona mais e não rende peça.',
};

export function disposalTypeHint(type: DisposalType): string {
  return DISPOSAL_TYPE_HINTS[type] ?? '';
}

export function disposalTypeTone(type: DisposalType): 'warning' | 'neutral' {
  return type === 'scrap' ? 'neutral' : 'warning';
}

/** Converte o motivo do descarte da Infra para o motivo exigido pela tabela de movimentos do estoque. */
export function disposalReasonFromType(type: DisposalType): DisposalReason {
  return type === 'scrap' ? 'obsolete' : 'broken';
}

/** Quando um descarte nasceu num chamado (só com motivo de estoque), deduz o rótulo inicial. */
export function disposalTypeFromReason(reason: DisposalReason | null | undefined): DisposalType {
  return reason === 'broken' ? 'defect' : 'scrap';
}

/**
 * Uma máquina descartada é SÓ LEITURA.
 *
 * Editar apelido, bloquear, gerar token ou registrar manutenção numa máquina que saiu de uso
 * seria mexer no passado: o cadastro dela precisa continuar contando o que era quando saiu.
 * Para voltar a mexer, a máquina volta para Máquinas primeiro.
 */
export function isDisposed(computer: { disposedAt: string | null }): boolean {
  return computer.disposedAt !== null;
}
