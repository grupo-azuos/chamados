import { Injectable } from '@nestjs/common';
import {
  publishedNotificationCatalog,
  type PublishedNotificationCatalog,
} from '@template/shared/schemas/notification-catalog.schema';

/**
 * O catálogo vem da lista do `shared`, a mesma do "O que notificar" do perfil — não do banco. O
 * que o administrador do sistema ligou ou desligou no perfil NÃO entra: o admin-console precisa
 * saber tudo o que o sistema SABE avisar, e a escolha de cada um é decidida lá e aqui, por quem
 * administra cada lado.
 */
@Injectable()
export class NotificationCatalogService {
  /* Montado uma vez: a lista é código, e só muda com uma versão nova do sistema. */
  private readonly catalog = publishedNotificationCatalog();

  published(): PublishedNotificationCatalog {
    return this.catalog;
  }
}
