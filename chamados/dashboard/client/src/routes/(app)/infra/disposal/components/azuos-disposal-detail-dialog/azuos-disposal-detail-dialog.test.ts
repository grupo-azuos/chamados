import { type DisposalEntry } from '@template/shared/schemas/disposal.schema';
import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { setPeopleDirectory } from '$lib/hooks/use-people-directory/people-directory.svelte';
import DisposalDetailDialog, { disposalGeneralFacts } from './azuos-disposal-detail-dialog.svelte';

const RICH_ENTRY: DisposalEntry = {
  key: 'computer:9',
  origin: 'computer',
  recordId: 9,
  name: 'Computador 05',
  code: 'FIN-D05',
  category: 'desktop',
  quantity: 1,
  type: 'Placa-mãe queimada',
  reason: 'Máquina sofreu queda de energia e os pinos do socket entortaram.',
  department: 'Financeiro',
  responsibleId: 'person-ana',
  responsibleName: 'Ana Exemplo',
  computerKind: 'desktop',
  computerId: 9,
  computerLabel: 'Computador 05',
  partId: 7,
  partName: 'Monitor 24P 75hz',
  ticketId: 12,
  ticketProtocol: 'CH-0012',
  canRevert: true,
  disposedAt: '2026-09-22T14:30:00.000Z',
  createdBy: 'suporte@empresa.com.br',
  updatedAt: '2026-09-23T10:15:00.000Z',
  updatedBy: 'gestor@empresa.com.br',
  computerMeta: {
    id: 9,
    name: 'FIN-D05',
    displayName: 'Computador 05',
    kind: 'desktop',
    department: 'Financeiro',
    responsibleId: 'person-ana',
    responsibleName: 'Ana Exemplo',
    os: 'Windows 11 Pro',
    platform: 'windows',
    cpuModel: 'Intel Core i5-10400',
    totalMemoryBytes: 16 * 1024 ** 3,
    totalDiskBytes: 512 * 1024 ** 3,
    localIp: '192.168.10.55',
    macAddress: 'AA:BB:CC:DD:EE:FF',
    agentVersion: '1.4.2',
    lastSeenAt: '2026-09-21T18:00:00.000Z',
    notes: 'Mesa perto da janela',
  },
  partMeta: {
    id: 7,
    name: 'Monitor 24P 75hz',
    category: 'monitor',
    condition: 'new',
    balance: 8,
    balanceAfter: 8,
    handledBy: 'Carlos TI',
  },
  ticketMeta: {
    id: 12,
    protocol: 'CH-0012',
    status: 'resolved',
    priority: 'high',
    problemType: 'hardware',
    requesterName: 'Bruno Teste',
    assignee: 'Wellington Queiroz',
    department: 'Financeiro',
    description: 'Computador desligou e não deu mais vídeo.',
    createdAt: '2026-09-20T09:00:00.000Z',
  },
};

describe('AzuosDisposalDetailDialog', () => {
  afterEach(() => setPeopleDirectory([]));

  // feliz
  it('resolves Registrado por and Alterado por e-mails to person names and photos from the directory', () => {
    setPeopleDirectory([
      {
        id: 'u-gui',
        name: 'Guilherme Siqueira',
        email: 'guisiqueiracorretor@gmail.com',
        avatarUrl: 'https://cdn.exemplo/gui.png',
      },
      {
        id: 'u-gestor',
        name: 'Carlos Gestor',
        email: 'gestor@empresa.com.br',
        avatarUrl: null,
      },
    ]);

    const partEntry: DisposalEntry = {
      ...RICH_ENTRY,
      key: 'part:252',
      origin: 'part',
      name: 'Monitor 24P 75hz',
      code: 'Monitor',
      category: 'monitor',
      createdBy: 'guisiqueiracorretor@gmail.com',
      updatedBy: 'gestor@empresa.com.br',
      computerMeta: { ...RICH_ENTRY.computerMeta!, os: null, platform: 'windows' },
    };

    render(DisposalDetailDialog, {
      props: { data: { entry: partEntry }, actions: { onClose: vi.fn() } },
    });

    expect(screen.getByText('Guilherme Siqueira')).toBeInTheDocument();
    expect(screen.getByText('Carlos Gestor')).toBeInTheDocument();
    expect(screen.queryByText('guisiqueiracorretor@gmail.com')).not.toBeInTheDocument();
    expect(screen.getByText('Windows')).toBeInTheDocument();

    /* Não repete "Código / referência: Monitor" quando é idêntico à "Categoria: Monitor". */
    const facts = disposalGeneralFacts(partEntry);
    expect(facts.some((fact) => fact.label === 'Código / referência')).toBe(false);
    expect(facts.some((fact) => fact.label === 'Categoria' && fact.value === 'Monitor')).toBe(true);

    const avatar = screen.getByRole('img', { name: 'Guilherme Siqueira' });
    expect(avatar).toHaveAttribute('src', 'https://cdn.exemplo/gui.png');
  });

  // feliz
  it('shows complete disposal, computer, stock and ticket metadata with navigation actions', async () => {
    const actions = {
      onClose: vi.fn(),
      onOpenComputer: vi.fn(),
      onOpenTicket: vi.fn(),
      onOpenParts: vi.fn(),
      onEdit: vi.fn(),
      onAskRestore: vi.fn(),
    };
    const user = userEvent.setup();
    render(DisposalDetailDialog, {
      props: { data: { entry: RICH_ENTRY }, state: { canRegister: true }, actions },
    });

    expect(screen.getByRole('heading', { name: 'Computador 05' })).toBeInTheDocument();
    expect(screen.getByText('Windows 11 Pro')).toBeInTheDocument();
    expect(screen.getByText('Intel Core i5-10400')).toBeInTheDocument();
    expect(screen.getByText('192.168.10.55')).toBeInTheDocument();
    expect(screen.getByText('AA:BB:CC:DD:EE:FF')).toBeInTheDocument();
    expect(screen.getByText('Mesa perto da janela')).toBeInTheDocument();
    expect(screen.getByText('Monitor 24P 75hz')).toBeInTheDocument();
    expect(screen.getByText('Bruno Teste')).toBeInTheDocument();
    expect(screen.getByText('Computador desligou e não deu mais vídeo.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Abrir ficha da máquina' }));
    expect(actions.onOpenComputer).toHaveBeenCalledWith(9);

    await user.click(screen.getByRole('button', { name: 'Abrir no Estoque' }));
    expect(actions.onOpenParts).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Abrir CH-0012' }));
    expect(actions.onOpenTicket).toHaveBeenCalledWith(12);

    await user.click(screen.getByRole('button', { name: 'Voltar para Máquinas' }));
    expect(actions.onAskRestore).toHaveBeenCalledWith(RICH_ENTRY);
  });

  // triste
  it('renders nothing when closed and falls back cleanly when optional metadata is absent', async () => {
    const { rerender } = render(DisposalDetailDialog, {
      props: { data: { entry: null }, actions: { onClose: vi.fn() } },
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    const minimal: DisposalEntry = {
      ...RICH_ENTRY,
      key: 'manual:44',
      origin: 'manual',
      recordId: 44,
      name: 'Cabo HDMI antigo',
      reason: null,
      computerId: null,
      computerLabel: null,
      computerMeta: null,
      partId: null,
      partName: null,
      partMeta: null,
      ticketId: null,
      ticketProtocol: null,
      ticketMeta: null,
    };
    const onEdit = vi.fn();
    await rerender({
      data: { entry: minimal },
      state: { canRegister: true },
      actions: { onClose: vi.fn(), onEdit },
    });

    expect(screen.getByText('Sem observação registrada.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Editar' }));
    expect(onEdit).toHaveBeenCalledWith(minimal);
  });
});
