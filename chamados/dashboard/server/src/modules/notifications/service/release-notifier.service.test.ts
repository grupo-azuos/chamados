import { afterEach, describe, expect, it, vi } from 'vitest';

import { type NotificationsService } from './notifications.service';
import { ReleaseNotifierService } from './release-notifier.service';

function setup(nodeEnv: 'development' | 'production') {
  const notify = vi.fn().mockResolvedValue(3);
  const service = new ReleaseNotifierService({ NODE_ENV: nodeEnv }, {
    notify,
  } as unknown as NotificationsService);

  return { service, notify };
}

afterEach(() => vi.unstubAllEnvs());

describe('ReleaseNotifierService', () => {
  // feliz
  it('tells everyone with access about the new version, once per version', async () => {
    const { service, notify } = setup('production');

    await expect(service.announce('1.2.0')).resolves.toBe(3);
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({
        topic: 'system.release',
        recipients: 'everyone',
        title: 'Versão 1.2.0 no ar',
        dedupeKey: 'release:1.2.0',
      }),
    );
  });

  // feliz
  it('announces on start in production, in the background jobs process', () => {
    vi.stubEnv('BACKGROUND_JOBS_ENABLED', 'true');
    const { service, notify } = setup('production');

    service.onApplicationBootstrap();

    expect(notify).toHaveBeenCalledOnce();
  });

  // triste
  it('stays quiet outside production and in the web process', () => {
    const quiet = setup('development');
    quiet.service.onApplicationBootstrap();
    expect(quiet.notify).not.toHaveBeenCalled();

    vi.stubEnv('BACKGROUND_JOBS_ENABLED', 'false');
    const web = setup('production');
    web.service.onApplicationBootstrap();
    expect(web.notify).not.toHaveBeenCalled();
  });
});
