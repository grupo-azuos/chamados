import { Inject, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { type Paginated } from '@template/shared/schemas/pagination.schema';
import {
  type Notification,
  type NotificationQuery,
  type NotificationSetting,
  type NotificationTopic,
  type UpdateNotificationSettingsInput,
} from '@template/shared/schemas/notification.schema';

import { type RequestUser } from '../../../lib/auth/request-user.type';
import { USER_DIRECTORY_PROVIDER } from '../../../lib/auth/user-directory.token';
import { type UserDirectoryProvider } from '../../../lib/auth/user-directory.type';
import { assertCanManageNotifications } from '../../../lib/policy/policy-assert.util';
import { toNotification, toSettings } from '../mapper/notifications.mapper';
import { NotificationsRepository } from '../repository/notifications.repository';

/** O que quem gera uma notificação informa. Se notifica e com que nível é do administrador. */
export type NotifyInput = {
  topic: NotificationTopic;
  /**
   * Para quem: os ids das pessoas (vazio e repetido são descartados) ou `everyone` — todas as
   * pessoas com acesso ao sistema.
   */
  recipients: readonly (string | null | undefined)[] | 'everyone';
  /** Quem causou o fato não é avisado do que acabou de fazer. */
  exceptId?: string | null;
  title: string;
  body: string;
  /** Para onde o clique leva: a tela do assunto, sempre um caminho deste sistema. */
  action?: { label: string; to: string } | null;
  /** O FATO, sem a pessoa: o mesmo fato para a mesma pessoa vira uma notificação só. */
  dedupeKey: string;
};

/** Quanto tempo a escolha do administrador fica lembrada — mudar vale em até isso. */
const SETTINGS_TTL_MS = 30_000;

/**
 * AS NOTIFICAÇÕES DO SISTEMA — o único caminho de escrita delas.
 *
 * Quem gera (o service do chamado, da manutenção) chama `notify` DEPOIS de gravar o fato. Quem
 * lê é sempre a própria pessoa: nenhuma rota recebe de quem são.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private cachedSettings: { value: NotificationSetting[]; at: number } | null = null;

  constructor(
    private readonly repository: NotificationsRepository,
    @Inject(USER_DIRECTORY_PROVIDER) private readonly directory: UserDirectoryProvider,
  ) {}

  /**
   * Gera a notificação — se o administrador deixou o assunto ligado, com o nível que ele
   * escolheu — para as pessoas que TÊM ACESSO ao sistema: um id que saiu da lista de acesso (ou
   * nunca esteve nela) não recebe aviso sobre o que não pode mais ver.
   *
   * NÃO lança: quem notifica está no meio de outra coisa (abrir um chamado, registrar uma
   * manutenção), e a notificação não pode derrubar o trabalho que a originou. A falha vai para
   * o log, e devolve quantas foram gravadas.
   */
  async notify(input: NotifyInput): Promise<number> {
    try {
      const setting = (await this.settingsCached()).find((item) => item.topic === input.topic);
      if (!setting?.isEnabled) return 0;

      const recipients = await this.reachable(input.recipients, input.exceptId);
      const inserted = await this.repository.insertMany(
        recipients.map((recipientId) => ({
          recipientId,
          topic: input.topic,
          severity: setting.severity,
          title: input.title,
          body: input.body,
          actionLabel: input.action?.label ?? null,
          actionTo: input.action?.to ?? null,
          dedupeKey: input.dedupeKey,
        })),
      );

      return inserted.length;
    } catch (error) {
      this.logger.error(
        `Notification ${input.topic} (${input.dedupeKey}) failed: ${error instanceof Error ? error.message : String(error)}`,
      );

      return 0;
    }
  }

  async inbox(user: RequestUser): Promise<{ items: Notification[]; unread: number }> {
    const { rows, unread } = await this.repository.inbox(user.id);

    return { items: rows.map(toNotification), unread };
  }

  async page(user: RequestUser, query: NotificationQuery): Promise<Paginated<Notification>> {
    const { rows, total } = await this.repository.page(user.id, query);

    return { items: rows.map(toNotification), total, page: query.page, pageSize: query.pageSize };
  }

  /** Cada pessoa lê só as suas: a de outra pessoa responde como inexistente. */
  async markRead(user: RequestUser, id: string): Promise<Notification> {
    const row = await this.repository.markRead(user.id, id);
    if (!row) throw new NotFoundException('Notificação não encontrada.');

    return toNotification(row);
  }

  markManyRead(user: RequestUser, ids: readonly string[]): Promise<number> {
    return this.repository.markManyRead(user.id, ids);
  }

  markAllRead(user: RequestUser): Promise<number> {
    return this.repository.markAllRead(user.id);
  }

  async settings(user: RequestUser): Promise<NotificationSetting[]> {
    assertCanManageNotifications(user.role);

    return toSettings(await this.repository.settings());
  }

  async saveSettings(
    user: RequestUser,
    input: UpdateNotificationSettingsInput,
  ): Promise<NotificationSetting[]> {
    assertCanManageNotifications(user.role);

    await this.repository.saveSettings(input.settings, user.id);
    this.cachedSettings = null;

    return toSettings(await this.repository.settings());
  }

  private async settingsCached(): Promise<NotificationSetting[]> {
    if (this.cachedSettings && Date.now() - this.cachedSettings.at < SETTINGS_TTL_MS) {
      return this.cachedSettings.value;
    }
    const value = toSettings(await this.repository.settings());
    this.cachedSettings = { value, at: Date.now() };

    return value;
  }

  /**
   * Quem de fato recebe: as pessoas da lista de acesso do sistema (sem as bloqueadas), menos
   * quem causou o fato. Sem a lista (admin-console fora do ar), lança — e o `notify` registra
   * no log em vez de mandar para quem talvez não tenha mais acesso.
   */
  private async reachable(
    recipients: NotifyInput['recipients'],
    exceptId: string | null | undefined,
  ): Promise<string[]> {
    const allowed = (await this.directory.listUsers())
      .filter((person) => !person.banned)
      .map((person) => person.id);
    const wanted =
      recipients === 'everyone'
        ? allowed
        : recipients.filter((id): id is string => typeof id === 'string' && id.length > 0);
    const access = new Set(allowed);

    return [...new Set(wanted)].filter((id) => id !== exceptId && access.has(id));
  }
}
