import { describe, expect, it, vi } from 'vitest';

import { disposalsApi } from './disposals.api';

vi.mock('./http-client', () => ({ apiRequest: vi.fn() }));
const { apiRequest } = await import('./http-client');

describe('disposalsApi', () => {
  // feliz
  it('lists, creates and reverts disposal entries', async () => {
    vi.mocked(apiRequest).mockResolvedValueOnce([]);
    await disposalsApi.list({ origin: 'part' });
    expect(apiRequest).toHaveBeenLastCalledWith('/disposals', { query: { origin: 'part' } });

    const payload = {
      origin: 'manual' as const,
      name: 'Fonte ATX',
      category: 'other' as const,
      quantity: 1,
      type: 'scrap' as const,
      reason: 'Queimada',
    };
    vi.mocked(apiRequest).mockResolvedValueOnce({});
    await disposalsApi.create(payload);
    expect(apiRequest).toHaveBeenLastCalledWith('/disposals', { method: 'POST', body: payload });

    vi.mocked(apiRequest).mockResolvedValueOnce(undefined);
    await disposalsApi.revert('part', 12);
    expect(apiRequest).toHaveBeenLastCalledWith('/disposals/part/12', { method: 'DELETE' });

    const patch = { name: 'Fonte 600W', reason: 'Revisada' };
    vi.mocked(apiRequest).mockResolvedValueOnce({});
    await disposalsApi.updateManual(31, patch);
    expect(apiRequest).toHaveBeenLastCalledWith('/disposals/manual/31', {
      method: 'PATCH',
      body: patch,
    });

    vi.mocked(apiRequest).mockResolvedValueOnce({});
    await disposalsApi.unarchive('manual', 31);
    expect(apiRequest).toHaveBeenLastCalledWith('/disposals/manual/31/restore', { method: 'POST' });
  });

  // triste
  it('propagates API errors without swallowing them', async () => {
    vi.mocked(apiRequest).mockRejectedValueOnce(new Error('Indisponível'));
    await expect(disposalsApi.list()).rejects.toThrow('Indisponível');
  });
});
