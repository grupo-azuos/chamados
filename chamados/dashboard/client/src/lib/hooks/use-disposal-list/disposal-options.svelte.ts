import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { type Computer } from '@template/shared/schemas/computer.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Part } from '@template/shared/schemas/part.schema';
import { type Ticket } from '@template/shared/schemas/ticket.schema';
import { createQuery } from '@tanstack/svelte-query';
import { derived, type Readable } from 'svelte/store';

import { computersApi } from '$lib/api/computers.api';
import { readError } from '$lib/api/http-client';
import { partsApi } from '$lib/api/parts.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { computerDepartmentLabel } from '$lib/utils/computer-place.util';

const PARTS_QUERY_KEY = ['parts'] as const;

export type DisposalPartOption = {
  value: string;
  label: string;
  balance: number;
};

export type DisposalOptionsModel = {
  readonly computerOptions: AzuosComputerSearchOption[];
  readonly partOptions: DisposalPartOption[];
  readonly ticketOptions: AzuosComboboxFieldOption[];
  readonly isLoading: boolean;
  readonly error: string | null;
};

/**
 * Carrega sob demanda as listas de máquinas ativas, peças do depósito e chamados da Infra
 * usadas pelos diálogos de descarte (na tela de Descarte, no Depósito e na ficha do Chamado).
 */
export function useDisposalOptions(enabledStore: Readable<boolean>): DisposalOptionsModel {
  const computers = mirrorStore(
    createQuery(
      derived(enabledStore, (isOpen) => ({
        queryKey: [...COMPUTERS_QUERY_KEY, 'disposal-options'],
        queryFn: () => computersApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const parts = mirrorStore(
    createQuery(
      derived(enabledStore, (isOpen) => ({
        queryKey: [...PARTS_QUERY_KEY, 'disposal-options'],
        queryFn: () => partsApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const tickets = mirrorStore(
    createQuery(
      derived(enabledStore, (isOpen) => ({
        queryKey: ['tickets', 'infra', 'disposal-options'],
        queryFn: () => ticketsApi.list({ area: 'infra', page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  return {
    get computerOptions() {
      return toDisposalComputerOptions(computers.current.data?.items);
    },
    get partOptions() {
      return toDisposalPartOptions(parts.current.data?.items);
    },
    get ticketOptions() {
      return toDisposalTicketOptions(tickets.current.data?.items);
    },
    get isLoading() {
      return computers.current.isPending || parts.current.isPending;
    },
    get error() {
      return readError(computers.current.error) ?? readError(parts.current.error);
    },
  };
}

export function toDisposalComputerOptions(
  items: Computer[] | undefined,
): AzuosComputerSearchOption[] {
  return (items ?? [])
    .filter((computer) => !computer.disposedAt && !computer.isArchived)
    .map((computer) => ({
      value: String(computer.id),
      label: computer.displayName || computer.name,
      code: computer.name,
      department: computerDepartmentLabel(computer),
      responsibleName: computer.responsibleName,
      isOnline: computer.isOnline,
    }));
}

export function toDisposalPartOptions(items: Part[] | undefined): DisposalPartOption[] {
  return (items ?? []).map((part) => ({
    value: String(part.id),
    label: `${part.name} (${part.balance} na prateleira)`,
    balance: part.balance,
  }));
}

export function toDisposalTicketOptions(items: Ticket[] | undefined): AzuosComboboxFieldOption[] {
  return (items ?? []).map((ticket) => {
    const summary = ticket.description.replace(/\s+/g, ' ').trim();
    const short = summary.length > 60 ? `${summary.slice(0, 57)}…` : summary;

    return {
      value: String(ticket.id),
      label: `${formatTicketProtocol(ticket.id)} — ${short}`,
    };
  });
}
