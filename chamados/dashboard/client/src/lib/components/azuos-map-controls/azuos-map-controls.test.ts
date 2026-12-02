import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import Harness from './azuos-map-controls-harness.test.svelte';

beforeAll(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  if (typeof DOMMatrixReadOnly === 'undefined') {
    vi.stubGlobal(
      'DOMMatrixReadOnly',
      class {
        m22 = 1;
      },
    );
  }
});

describe('AzuosMapControls', () => {
  // feliz
  it('renders zoom, fit, fullscreen and summary controls in the standard map layout', async () => {
    const onToggleFullscreen = vi.fn();
    render(Harness, {
      props: {
        data: { summaryText: '3 máquinas · 5 chamados' },
        state: { isFullCanvas: false },
        actions: { onToggleFullscreen },
      },
    });

    expect(screen.getByRole('button', { name: 'Aproximar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Afastar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver tudo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enquadrar' })).toBeInTheDocument();
    expect(screen.getByText('3 máquinas · 5 chamados')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Tela cheia' }));
    expect(onToggleFullscreen).toHaveBeenCalledOnce();
  });

  // triste
  it('switches the label in full-canvas mode and omits optional fullscreen and summary when absent', () => {
    const first = render(Harness, {
      props: {
        state: { isFullCanvas: true },
        actions: { onToggleFullscreen: vi.fn() },
      },
    });
    expect(screen.getByRole('button', { name: 'Sair da tela cheia' })).toBeInTheDocument();
    first.unmount();

    render(Harness, { props: {} });
    expect(screen.queryByRole('button', { name: /tela cheia/i })).not.toBeInTheDocument();
  });
});
