import type { LucideIcon } from '@lucide/svelte';
import BellRing from '@lucide/svelte/icons/bell-ring';
import MessageCircle from '@lucide/svelte/icons/message-circle';
import Siren from '@lucide/svelte/icons/siren';
import Sparkles from '@lucide/svelte/icons/sparkles';
import { type NotificationSeverity } from '@template/shared/schemas/notification.schema';

import { type AzuosCardHue, cardToneClasses, type AzuosCardToneClasses } from './card-tone.util';

/**
 * A CARA DE CADA NÍVEL DE NOTIFICAÇÃO — o mesmo desenho no sininho e no "O que notificar" do
 * perfil, para a pessoa aprender a ler o nível pela cor e pelo ícone antes do texto. É o mesmo
 * do Paralegal.
 *
 * A cor é só sotaque (o ícone cheio), dos tons do `tokens.css`: nunca borda colorida nem fundo
 * cheio no tom.
 */
export type NotificationLook = {
  label: string;
  icon: LucideIcon;
  hue: AzuosCardHue;
  tone: AzuosCardToneClasses;
};

const LOOKS: Record<NotificationSeverity, Omit<NotificationLook, 'tone'>> = {
  urgent: { label: 'Urgente', icon: Siren, hue: 'red' },
  important: { label: 'Importante', icon: BellRing, hue: 'yellow' },
  normal: { label: 'Aviso', icon: MessageCircle, hue: 'blue' },
  info: { label: 'Novidade', icon: Sparkles, hue: 'green' },
};

export function notificationLook(severity: NotificationSeverity): NotificationLook {
  const look = LOOKS[severity];

  return { ...look, tone: cardToneClasses(look.hue) };
}

/** A ordem de atenção: no sininho, a urgente vem primeiro, e dentro do nível a mais nova. */
const PRIORITY: Record<NotificationSeverity, number> = {
  urgent: 0,
  important: 1,
  normal: 2,
  info: 3,
};

export function byAttention<T extends { severity: NotificationSeverity; createdAt: string }>(
  items: readonly T[],
): T[] {
  return [...items].sort(
    (a, b) => PRIORITY[a.severity] - PRIORITY[b.severity] || b.createdAt.localeCompare(a.createdAt),
  );
}

/** "agora", "há 5 min", "há 3 h", "ontem", "há 4 dias" — e a data, depois de uma semana. */
export function timeAgo(iso: string, now: Date = new Date()): string {
  const minutes = Math.floor((now.getTime() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return 'agora';
  if (minutes < 60) return `há ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `há ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'ontem';
  if (days < 7) return `há ${days} dias`;

  return new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
}

/** O número do selo: passa de 99 como "99+", para o selo não empurrar o menu. */
export function unreadBadgeOf(unread: number): string | null {
  if (unread <= 0) return null;

  return unread > 99 ? '99+' : String(unread);
}
