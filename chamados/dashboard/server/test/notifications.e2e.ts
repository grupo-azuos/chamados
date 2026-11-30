import { type INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { openListenClient } from '../src/lib/db/listen-client.util';
import { NOTIFICATIONS_CHANNEL } from '../src/modules/notifications/service/notification-stream.service';
import { NotificationsService } from '../src/modules/notifications/service/notifications.service';
import {
  ANA,
  BIA,
  CAIO,
  asAna,
  asBia,
  createE2eApp,
  directoryEntry,
  type E2eApp,
} from './support/e2e-app.util';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;

/** Um fato de chamado inventado, para a Ana e a Bia. */
const OPENED = {
  topic: 'ticket.opened' as const,
  title: 'Chamado CH-0042 aberto',
  body: 'A impressora da recepção não puxa papel.',
  action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
  dedupeKey: 'ticket:42:opened',
};

/**
 * AS NOTIFICAÇÕES de ponta a ponta, contra o Postgres: o `notify` grava (uma por pessoa, sem
 * repetir), o sininho lê só as da pessoa, marcar como lida vale só para a dona, e o "O que
 * notificar" é do administrador.
 *
 * Sem `TEST_DATABASE_URL` a suíte é pulada, e não falha.
 */
describe.skipIf(!testDatabaseUrl)('Notifications API (e2e)', () => {
  let started: E2eApp;
  let app: INestApplication;
  let notifications: NotificationsService;

  beforeAll(async () => {
    started = await createE2eApp(testDatabaseUrl!, {
      people: [ANA, BIA].map(directoryEntry),
    });
    app = started.app;
    notifications = app.get(NotificationsService);
  });

  beforeEach(async () => {
    await started.truncate('notifications', 'notification_settings');
    /* A escolha do administrador fica lembrada por 30 s: cada teste começa do padrão. */
    await notifications.saveSettings(ANA, {
      settings: [{ topic: 'ticket.opened', isEnabled: true, severity: 'important' }],
    });
  });

  afterAll(async () => {
    await app?.close();
  });

  // feliz
  it('writes one per person with access, never twice for the same fact, and shows it in the bell', async () => {
    await expect(
      notifications.notify({ ...OPENED, recipients: [ANA.id, BIA.id, CAIO.id], exceptId: BIA.id }),
    ).resolves.toBe(1);
    /* O mesmo fato de novo não vira outra notificação. */
    await expect(notifications.notify({ ...OPENED, recipients: [ANA.id] })).resolves.toBe(0);

    const inbox = await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set(asAna())
      .expect(200);

    expect(inbox.body.unread).toBe(1);
    expect(inbox.body.items[0]).toMatchObject({
      topic: 'ticket.opened',
      severity: 'important',
      action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
      readAt: null,
    });

    await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set(asBia())
      .expect(200)
      .expect(({ body }) => expect(body.unread).toBe(0));
  });

  // feliz
  it('marks as read one, several and all, only for the owner', async () => {
    await notifications.notify({ ...OPENED, recipients: [ANA.id] });
    await notifications.notify({ ...OPENED, dedupeKey: 'ticket:43:opened', recipients: [ANA.id] });
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set(asAna());
    const [first, second] = body.items as { id: string }[];

    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${first!.id}/read`)
      .set(asAna())
      .expect(200)
      .expect(({ body: read }) => expect(read.readAt).not.toBeNull());
    await request(app.getHttpServer())
      .post('/api/v1/notifications/read')
      .set(asBia())
      .send({ ids: [second!.id] })
      .expect(200, { updated: 0 });
    await request(app.getHttpServer())
      .post('/api/v1/notifications/read-all')
      .set(asAna())
      .expect(200, { updated: 1 });
  });

  // triste
  it('answers 404 when someone tries to read a notification of another person', async () => {
    await notifications.notify({ ...OPENED, recipients: [ANA.id] });
    const { body } = await request(app.getHttpServer())
      .get('/api/v1/notifications/inbox')
      .set(asAna());

    await request(app.getHttpServer())
      .patch(`/api/v1/notifications/${(body.items as { id: string }[])[0]!.id}/read`)
      .set(asBia())
      .expect(404);
  });

  // feliz
  it('lets the administrator choose: a disabled subject stops notifying', async () => {
    const saved = await request(app.getHttpServer())
      .put('/api/v1/notifications/settings')
      .set(asAna())
      .send({ settings: [{ topic: 'ticket.opened', isEnabled: false, severity: 'urgent' }] })
      .expect(200);

    expect(saved.body.items).toContainEqual({
      topic: 'ticket.opened',
      isEnabled: false,
      severity: 'urgent',
    });
    await expect(notifications.notify({ ...OPENED, recipients: [BIA.id] })).resolves.toBe(0);
  });

  // triste
  it('refuses the choice of what to notify to whoever is not an administrator', async () => {
    await request(app.getHttpServer())
      .get('/api/v1/notifications/settings')
      .set(asBia())
      .expect(403);
    await request(app.getHttpServer())
      .put('/api/v1/notifications/settings')
      .set(asBia())
      .send({ settings: [{ topic: 'ticket.opened', isEnabled: false, severity: 'info' }] })
      .expect(403);
  });

  // feliz
  /* O tempo real nasce no banco: o gatilho da 0049 avisa o canal com o id da pessoa, no commit —
     é o que toda réplica ouve. */
  it('makes the database warn the channel with the id of the person, on every new notification', async () => {
    const listener = openListenClient(testDatabaseUrl!);
    await listener.connect();
    await listener.query(`LISTEN ${NOTIFICATIONS_CHANNEL}`);
    const warned = new Promise<string | undefined>((resolve) =>
      listener.on('notification', (message) => resolve(message.payload)),
    );

    await notifications.notify({ ...OPENED, recipients: [BIA.id] });

    await expect(warned).resolves.toBe(BIA.id);
    await listener.end();
  });

  // triste
  it('answers 401 to whoever arrives without identity', async () => {
    await request(app.getHttpServer()).get('/api/v1/notifications/inbox').expect(401);
  });
});
