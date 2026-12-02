import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';
import { describe, expect, it, vi } from 'vitest';

import InventoryDetailDialog from './azuos-inventory-detail-dialog.svelte';

const ITEM: InventoryItem = {
  id: 8,
  name: 'Cadeira Presidente',
  category: 'furniture',
  unit: 'unit',
  location: 'Sala 2',
  department: 'Paralegal',
  userId: 'u-ana',
  userName: 'Ana Exemplo',
  code: 'PAT-008',
  note: 'Revisada em outubro.',
  photoUrl: null,
  balance: 1,
  createdAt: '2026-10-01T12:00:00.000Z',
  createdBy: 'manutencao@empresa.com.br',
  updatedAt: null,
  updatedBy: null,
  archive: null,
};

describe('AzuosInventoryDetailDialog', () => {
  // feliz
  it('displays item metadata and triggers navigation and close actions', async () => {
    const onClose = vi.fn();
    const onOpenInventory = vi.fn();
    render(InventoryDetailDialog, {
      props: { data: { item: ITEM }, actions: { onClose, onOpenInventory } },
    });

    expect(screen.getByText('Cadeira Presidente')).toBeInTheDocument();
    expect(screen.getByText('PAT-008')).toBeInTheDocument();
    expect(screen.getByText('Ana Exemplo')).toBeInTheDocument();
    expect(screen.getByText('Revisada em outubro.')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Abrir no Inventário' }));
    expect(onOpenInventory).toHaveBeenCalledOnce();

    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onClose).toHaveBeenCalledOnce();
  });

  // triste
  it('shows loading and error states cleanly when item is unavailable', () => {
    const loading = render(InventoryDetailDialog, {
      props: {
        data: { item: null },
        state: { isLoading: true },
        actions: { onClose: vi.fn() },
      },
    });
    expect(screen.getByText('Carregando detalhes do item…')).toBeInTheDocument();
    loading.unmount();

    render(InventoryDetailDialog, {
      props: {
        data: { item: null },
        state: { error: 'Falha ao consultar o patrimônio.' },
        actions: { onClose: vi.fn() },
      },
    });
    expect(screen.getByText('Falha ao consultar o patrimônio.')).toBeInTheDocument();
  });
});
