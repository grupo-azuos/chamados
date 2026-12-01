import { goto } from '$app/navigation';
import { page } from '$app/state';
import { canWriteModule } from '@template/shared/domain/module-access.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { type Computer } from '@template/shared/schemas/computer.schema';
import {
  type CreateDisposalInput,
  type DisposalEntry,
} from '@template/shared/schemas/disposal.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Part } from '@template/shared/schemas/part.schema';
import { type Ticket } from '@template/shared/schemas/ticket.schema';
import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { derived, writable } from 'svelte/store';

import { computersApi } from '$lib/api/computers.api';
import { disposalsApi } from '$lib/api/disposals.api';
import { readError } from '$lib/api/http-client';
import { partsApi } from '$lib/api/parts.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { computerDepartmentLabel } from '$lib/utils/computer-place.util';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import { disposalDataViewConfig } from './disposal-data-view.util';

export const DISPOSALS_QUERY_KEY = ['disposals'] as const;
const PARTS_QUERY_KEY = ['parts'] as const;

export type DisposalPartOption = {
  value: string;
  label: string;
  balance: number;
};

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type DisposalListView = Omit<DataViewData<DisposalEntry>, 'rows' | 'visibleRows'>;

export type DisposalListModel = {
  data: {
    entries: DisposalEntry[];
    visibleEntries: DisposalEntry[];
    departments: string[];
    responsibles: { id: string; name: string; photo: null }[];
    view: DisposalListView;
    restoring: DisposalEntry | null;
    computerOptions: AzuosComputerSearchOption[];
    partOptions: DisposalPartOption[];
    ticketOptions: AzuosComboboxFieldOption[];
  };
  state: DataViewListState & {
    isRestoring: boolean;
    error: string | null;
    actionError: string | null;
    canRegister: boolean;
    isRegistering: boolean;
    isSavingDisposal: boolean;
    isLoadingOptions: boolean;
    disposalError: string | null;
  };
  actions: DataViewActions & {
    onRetry: () => void;
    onOpenEntry: (entry: DisposalEntry) => void;
    onOpenComputer: (computerId: number) => void;
    onOpenTicket: (ticketId: number) => void;
    onOpenParts: () => void;
    onAskRestore: (entry: DisposalEntry) => void;
    onCancelRestore: () => void;
    onConfirmRestore: () => void;
    onRegister: () => void;
    onCancelDisposal: () => void;
    onConfirmDisposal: (input: CreateDisposalInput) => void;
  };
};

/**
 * A lista unificada do Descarte de Infraestrutura (PCs do inventário, peças do depósito e itens
 * livres). ZERO marcação — a view recebe tudo por props (CONTRIBUTING §3).
 */
export function useDisposalListModel(): DisposalListModel {
  const queryClient = useQueryClient();
  const registeringStore = writable(false);
  const registering = mirrorStore(registeringStore);
  const restoringStore = writable<DisposalEntry | null>(null);
  const restoring = mirrorStore(restoringStore);
  const now = Date.now();

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: DISPOSALS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: COMPUTERS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: PARTS_QUERY_KEY }),
    ]);
  };

  const list = mirrorStore(
    createQuery(
      writable({
        queryKey: [...DISPOSALS_QUERY_KEY],
        queryFn: () => disposalsApi.list(),
        placeholderData: keepPreviousData,
        notifyOnChangeProps: 'all' as const,
      }),
    ),
  );

  const availableComputers = mirrorStore(
    createQuery(
      derived(registeringStore, (isOpen) => ({
        queryKey: [...COMPUTERS_QUERY_KEY, 'disposal-options'],
        queryFn: () => computersApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const availableParts = mirrorStore(
    createQuery(
      derived(registeringStore, (isOpen) => ({
        queryKey: [...PARTS_QUERY_KEY, 'disposal-options'],
        queryFn: () => partsApi.list({ page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const availableTickets = mirrorStore(
    createQuery(
      derived(registeringStore, (isOpen) => ({
        queryKey: ['tickets', 'infra', 'disposal-options'],
        queryFn: () => ticketsApi.list({ area: 'infra', page: 1, pageSize: MAX_PAGE_SIZE }),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const disposal = mirrorStore(
    createMutation({
      mutationFn: (input: CreateDisposalInput) => disposalsApi.create(input),
      onSuccess: async () => {
        registeringStore.set(false);
        await invalidateAll();
      },
    }),
  );

  const restore = mirrorStore(
    createMutation({
      mutationFn: (entry: DisposalEntry) => disposalsApi.revert(entry.origin, entry.recordId),
      onSuccess: async () => {
        restoringStore.set(null);
        await invalidateAll();
      },
    }),
  );

  const items = (): DisposalEntry[] => list.current.data ?? [];
  const dataView = useDataView(items, disposalDataViewConfig(now));

  return {
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;

      return {
        entries: rows,
        visibleEntries: visibleRows,
        departments: distinctValues(items().map((entry) => entry.department ?? '')),
        responsibles: distinctPeople(
          items().map((entry) => ({
            id: entry.responsibleId,
            name: entry.responsibleName,
          })),
        ),
        view,
        restoring: restoring.current,
        computerOptions: toComputerOptions(availableComputers.current.data?.items),
        partOptions: toPartOptions(availableParts.current.data?.items),
        ticketOptions: toTicketOptions(availableTickets.current.data?.items),
      };
    },
    get state() {
      const entries = list.current.data;

      return {
        ...dataViewListStateOf({
          query: {
            isPending: list.current.isPending,
            isSuccess: list.current.isSuccess,
            isRefetching: list.current.isRefetching,
            data: entries ? { items: entries, total: entries.length } : undefined,
          },
          filteredCount: dataView.data.rows.length,
          hasFilter: dataView.state.hasFilter,
        }),
        isRestoring: restore.current.isPending,
        error: readError(list.current.error),
        actionError: readError(restore.current.error),
        canRegister: canWriteModule(page.data.user, 'infra'),
        isRegistering: registering.current,
        isSavingDisposal: disposal.current.isPending,
        isLoadingOptions:
          availableComputers.current.isPending || availableParts.current.isPending,
        disposalError:
          readError(disposal.current.error) ??
          readError(availableComputers.current.error) ??
          readError(availableParts.current.error),
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: () => void list.current.refetch(),
      onRegister: () => {
        if (!canWriteModule(page.data.user, 'infra')) return;
        disposal.current.reset();
        registeringStore.set(true);
      },
      onCancelDisposal: () => {
        if (!disposal.current.isPending) registeringStore.set(false);
      },
      onConfirmDisposal: (input) => {
        if (!canWriteModule(page.data.user, 'infra') || disposal.current.isPending) return;
        disposal.current.mutate(input);
      },
      onOpenEntry: (entry) => {
        const target = entryRouteOf(entry);
        if (target) void goto(target);
      },
      onOpenComputer: (computerId) => void goto(`/infra/computers/${computerId}`),
      onOpenTicket: (ticketId) => void goto(`/infra/tickets/${ticketId}`),
      onOpenParts: () => void goto('/infra/parts'),
      onAskRestore: (entry) => restoringStore.set(entry),
      onCancelRestore: () => restoringStore.set(null),
      onConfirmRestore: () => {
        const target = restoring.current;
        if (!target) return;
        restore.current.mutate(target);
      },
    },
  };
}

function toComputerOptions(items: Computer[] | undefined): AzuosComputerSearchOption[] {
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

function toPartOptions(items: Part[] | undefined): DisposalPartOption[] {
  return (items ?? []).map((part) => ({
    value: String(part.id),
    label: `${part.name} (${part.balance} na prateleira)`,
    balance: part.balance,
  }));
}

function toTicketOptions(items: Ticket[] | undefined): AzuosComboboxFieldOption[] {
  return (items ?? []).map((ticket) => {
    const summary = ticket.description.replace(/\s+/g, ' ').trim();
    const short = summary.length > 60 ? `${summary.slice(0, 57)}…` : summary;

    return {
      value: String(ticket.id),
      label: `${formatTicketProtocol(ticket.id)} — ${short}`,
    };
  });
}

export function entryRouteOf(entry: DisposalEntry): string | null {
  if (entry.origin === 'computer') return `/infra/computers/${entry.recordId}`;
  if (entry.ticketId) return `/infra/tickets/${entry.ticketId}`;
  if (entry.origin === 'part') return '/infra/parts';

  return entry.computerId ? `/infra/computers/${entry.computerId}` : null;
}
