import { type DisposalReason } from './inventory-stock.util';

/**
 * O DESCARTE da Infraestrutura: o que saiu de uso (computador do inventário, peça do depósito ou
 * item livre), e por quê.
 *
 * Dois tipos, e a diferença é prática, não burocrática: um item **com defeito** ainda rende peça
 * ou pode voltar depois de um conserto; um que virou **lixo** não serve mais e só ocupa espaço.
 *
 * **Descartar não apaga nada.** O computador continua com histórico inteiro; a peça do depósito
 * vira linha de extrato (`disposal`) com baixa no saldo; o item livre fica registrado e pode ser
 * estornado sem sumir do banco.
 */

export const DISPOSAL_TYPES = ['defect', 'scrap'] as const;

export type DisposalType = (typeof DISPOSAL_TYPES)[number];

/** De onde veio o item descartado: inventário (PC), depósito (peça) ou cadastro livre. */
export const DISPOSAL_ORIGINS = ['computer', 'part', 'manual'] as const;

export type DisposalOrigin = (typeof DISPOSAL_ORIGINS)[number];

export const DISPOSAL_ORIGIN_LABELS: Record<DisposalOrigin, string> = {
  computer: 'Inventário',
  part: 'Depósito',
  manual: 'Item livre',
};

export function disposalOriginLabel(origin: DisposalOrigin): string {
  return DISPOSAL_ORIGIN_LABELS[origin];
}

export function disposalOriginTone(origin: DisposalOrigin): 'brand' | 'warning' | 'neutral' {
  if (origin === 'computer') return 'brand';

  return origin === 'part' ? 'warning' : 'neutral';
}

/** A chave é inglês (o usuário não vê); o rótulo é português (vê). */
export const DISPOSAL_TYPE_LABELS: Record<DisposalType, string> = {
  defect: 'Com defeito',
  scrap: 'Lixo',
};

export function disposalTypeLabel(type: DisposalType): string {
  return DISPOSAL_TYPE_LABELS[type];
}

/** A frase que explica o tipo, para quem nunca viu a tela antes. */
export const DISPOSAL_TYPE_HINTS: Record<DisposalType, string> = {
  defect: 'Ainda rende peça, ou volta depois de um conserto.',
  scrap: 'Não funciona mais e não rende peça.',
};

export function disposalTypeHint(type: DisposalType): string {
  return DISPOSAL_TYPE_HINTS[type];
}

export function disposalTypeTone(type: DisposalType): 'warning' | 'neutral' {
  return type === 'defect' ? 'warning' : 'neutral';
}

/** Converte o tipo do descarte da Infra para o motivo exigido pela tabela de movimentos do depósito. */
export function disposalReasonFromType(type: DisposalType): DisposalReason {
  return type === 'defect' ? 'broken' : 'obsolete';
}

/** Quando um descarte nasceu num chamado (só com motivo de estoque), deduz se é defeito ou lixo. */
export function disposalTypeFromReason(reason: DisposalReason | null | undefined): DisposalType {
  return reason === 'broken' ? 'defect' : 'scrap';
}

/**
 * Uma máquina descartada é SÓ LEITURA.
 *
 * Editar apelido, bloquear, gerar token ou registrar manutenção numa máquina que saiu de uso
 * seria mexer no passado: o cadastro dela precisa continuar contando o que era quando saiu.
 * Para voltar a mexer, a máquina volta ao inventário primeiro.
 */
export function isDisposed(computer: { disposedAt: string | null }): boolean {
  return computer.disposedAt !== null;
}
