import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';

import { backgroundJobsEnabled } from '../../../lib/config/background-jobs.util';
import { type Env } from '../../../lib/config/env.schema';
import { ENV } from '../../../lib/config/env.token';
import { packageVersion } from '../../../lib/http/api-version';
import { NotificationsService } from './notifications.service';

/**
 * A VERSÃO NOVA — ao subir, quem tem acesso ao sistema fica sabendo que ele foi atualizado. Uma
 * vez por versão: a trava é o número dela (`dedupeKey`), então as réplicas e os reinícios não
 * repetem. Só em produção, e só no processo das rotinas (o `worker` no Swarm).
 */
@Injectable()
export class ReleaseNotifierService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ReleaseNotifierService.name);

  constructor(
    @Inject(ENV) private readonly env: Pick<Env, 'NODE_ENV'>,
    private readonly notifications: NotificationsService,
  ) {}

  onApplicationBootstrap(): void {
    if (this.env.NODE_ENV !== 'production' || !backgroundJobsEnabled()) return;

    void this.announce(packageVersion()).catch((error: unknown) =>
      this.logger.error(`Release notice failed: ${String(error)}`),
    );
  }

  announce(version: string): Promise<number> {
    return this.notifications.notify({
      topic: 'system.release',
      recipients: 'everyone',
      title: `Versão ${version} no ar`,
      body: 'O sistema foi atualizado. Se algo parecer diferente, é novidade — não erro.',
      action: null,
      dedupeKey: `release:${version}`,
    });
  }
}
