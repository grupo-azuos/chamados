import { goto } from '$app/navigation';
import { page } from '$app/state';
import { disposalTypeLabel } from '@template/shared/domain/disposal.util';
import { canWriteModule } from '@template/shared/domain/module-access.util';
import {
  type CreateDisposalInput,
  type DisposalEntry,
  type UpdateManualDisposalInput,
} from '@template/shared/schemas/disposal.schema';
import {
  createMutation,
  createQuery,
  keepPreviousData,
  useQueryClient,
} from '@tanstack/svelte-query';
import { derived, writable } from 'svelte/store';

import { disposalsApi } from '$lib/api/disposals.api';
import { readError } from '$lib/api/http-client';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { type AzuosPartSearchOption } from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
import { type AzuosTicketSearchOption } from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import {
  dataViewListStateOf,
  type DataViewActions,
  type DataViewData,
  type DataViewListState,
  useDataView,
} from '$lib/hooks/use-data-view/use-data-view.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { distinctPeople, distinctValues } from '$lib/utils/data-view-filter.util';

import { disposalDataViewConfig } from './disposal-data-view.util';
import { useDisposalOptions } from './disposal-options.svelte';

export { type DisposalPartOption } from './disposal-options.svelte';

export const DISPOSALS_QUERY_KEY = ['disposals'] as const;
const PARTS_QUERY_KEY = ['parts'] as const;

/** O que a barra, o painel, os cards e os indicadores estão mostrando (o `useDataView`). */
export type DisposalListView = Omit<DataViewData<DisposalEntry>, 'rows' | 'visibleRows'>;

export type DisposalListModel = {
  data: {
    entries: DisposalEntry[];
    visibleEntries: DisposalEntry[];
    reasons: string[];
    departments: string[];
    responsibles: { id: string; name: string; photo: null }[];
    view: DisposalListView;
    inspecting: DisposalEntry | null;
    restoring: DisposalEntry | null;
    editing: DisposalEntry | null;
    computerOptions: AzuosComputerSearchOption[];
    partOptions: AzuosPartSearchOption[];
    ticketOptions: AzuosTicketSearchOption[];
    categoryOptions: AzuosComboboxFieldOption[];
    reasonOptions: AzuosComboboxFieldOption[];
  };
  state: DataViewListState & {
    isRestoring: boolean;
    error: string | null;
    actionError: string | null;
    canRegister: boolean;
    isRegistering: boolean;
    isSavingDisposal: boolean;
    isLoadingOptions: boolean;
    isCreatingCategory: boolean;
    isCreatingReason: boolean;
    disposalError: string | null;
    categoryError: string | null;
    reasonError: string | null;
  };
  actions: DataViewActions & {
    onRetry: () => void;
    onOpenEntry: (entry: DisposalEntry) => void;
    onCloseDetail: () => void;
    onOpenComputer: (computerId: number) => void;
    onOpenTicket: (ticketId: number) => void;
    onOpenParts: () => void;
    onEdit: (entry: DisposalEntry) => void;
    onUpdateManual: (id: number, input: UpdateManualDisposalInput) => void;
    onCreateCategory: (name: string) => Promise<string | undefined>;
    onCreateReason: (name: string) => Promise<string | undefined>;
    onAskRestore: (entry: DisposalEntry) => void;
    onCancelRestore: () => void;
    onConfirmRestore: () => void;
    onRegister: () => void;
    onCancelDisposal: () => void;
    onConfirmDisposal: (input: CreateDisposalInput) => void;
  };
};

/**
 * A lista unificada do Descarte de Infraestrutura (máquinas, peças do estoque e itens livres).
 * ZERO marcação — a view recebe tudo por props (CONTRIBUTING §3).
 */
export function useDisposalListModel(): DisposalListModel {
  const queryClient = useQueryClient();
  const registeringStore = writable(false);
  const registering = mirrorStore(registeringStore);
  const editingStore = writable<DisposalEntry | null>(null);
  const editing = mirrorStore(editingStore);
  const inspectingStore = writable<DisposalEntry | null>(null);
  const inspecting = mirrorStore(inspectingStore);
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

  const options = useDisposalOptions(
    derived([registeringStore, editingStore], ([isReg, target]) => isReg || target !== null),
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

  const updateManual = mirrorStore(
    createMutation({
      mutationFn: ({ id, input }: { id: number; input: UpdateManualDisposalInput }) =>
        disposalsApi.updateManual(id, input),
      onSuccess: async () => {
        editingStore.set(null);
        await invalidateAll();
      },
    }),
  );

  const restore = mirrorStore(
    createMutation({
      mutationFn: (entry: DisposalEntry) => disposalsApi.revert(entry.origin, entry.recordId),
      onSuccess: async () => {
        restoringStore.set(null);
        inspectingStore.set(null);
        await invalidateAll();
      },
    }),
  );

  const items = (): DisposalEntry[] => list.current.data ?? [];
  const dataView = useDataView(items, disposalDataViewConfig(now));

  return {
    get data() {
      const { rows, visibleRows, ...view } = dataView.data;
      const currentInspecting = inspecting.current
        ? (items().find((entry) => entry.key === inspecting.current?.key) ?? inspecting.current)
        : null;

      return {
        entries: rows,
        visibleEntries: visibleRows,
        reasons: distinctValues(items().map((entry) => disposalTypeLabel(entry.type))),
        departments: distinctValues(items().map((entry) => entry.department ?? '')),
        responsibles: distinctPeople(
          items().map((entry) => ({
            id: entry.responsibleId,
            name: entry.responsibleName,
          })),
        ),
        view,
        inspecting: currentInspecting,
        restoring: restoring.current,
        editing: editing.current,
        computerOptions: options.computerOptions,
        partOptions: options.partOptions,
        ticketOptions: options.ticketOptions,
        categoryOptions: options.categoryOptions,
        reasonOptions: options.reasonOptions,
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
        isSavingDisposal: disposal.current.isPending || updateManual.current.isPending,
        isLoadingOptions: options.isLoading,
        isCreatingCategory: options.isCreatingCategory,
        isCreatingReason: options.isCreatingReason,
        disposalError:
          readError(disposal.current.error) ??
          readError(updateManual.current.error) ??
          options.error,
        categoryError: options.categoryError,
        reasonError: options.reasonError,
      };
    },
    actions: {
      ...dataView.actions,
      onRetry: () => void list.current.refetch(),
      onCreateCategory: (name) => options.createCategory(name),
      onCreateReason: (name) => options.createReason(name),
      onRegister: () => {
        if (!canWriteModule(page.data.user, 'infra')) return;
        disposal.current.reset();
        updateManual.current.reset();
        editingStore.set(null);
        registeringStore.set(true);
      },
      onEdit: (entry) => {
        if (entry.origin !== 'manual' || !canWriteModule(page.data.user, 'infra')) return;
        disposal.current.reset();
        updateManual.current.reset();
        registeringStore.set(false);
        inspectingStore.set(null);
        editingStore.set(entry);
      },
      onCancelDisposal: () => {
        if (disposal.current.isPending || updateManual.current.isPending) return;
        registeringStore.set(false);
        editingStore.set(null);
      },
      onConfirmDisposal: (input) => {
        if (!canWriteModule(page.data.user, 'infra') || disposal.current.isPending) return;
        disposal.current.mutate(input);
      },
      onUpdateManual: (id, input) => {
        if (!canWriteModule(page.data.user, 'infra') || updateManual.current.isPending) return;
        updateManual.current.mutate({ id, input });
      },
      onOpenEntry: (entry) => inspectingStore.set(entry),
      onCloseDetail: () => inspectingStore.set(null),
      onOpenComputer: (computerId) => void goto(`/infra/computers/${computerId}`),
      onOpenTicket: (ticketId) => void goto(`/infra/tickets/${ticketId}`),
      onOpenParts: () => void goto('/infra/parts'),
      onAskRestore: (entry) => {
        inspectingStore.set(null);
        restoringStore.set(entry);
      },
      onCancelRestore: () => restoringStore.set(null),
      onConfirmRestore: () => {
        const target = restoring.current;
        if (!target) return;
        restore.current.mutate(target);
      },
    },
  };
}

export function entryRouteOf(entry: DisposalEntry): string | null {
  if (entry.origin === 'computer') return `/infra/computers/${entry.recordId}`;
  if (entry.ticketId) return `/infra/tickets/${entry.ticketId}`;
  if (entry.origin === 'part') return '/infra/parts';

  return entry.computerId ? `/infra/computers/${entry.computerId}` : null;
}

/** Um registro do Descarte pela chave (`computer:7`, `part:42`, `manual:15`), para abrir sobre outra tela. */
export function useDisposalByKeyModel(entryKey: string): {
  readonly entry: DisposalEntry | null;
  readonly isLoading: boolean;
  readonly error: string | null;
} {
  const query = mirrorStore(
    createQuery(
      writable({
        queryKey: [...DISPOSALS_QUERY_KEY, 'all'],
        queryFn: () => disposalsApi.list({ archived: 'show' }),
        staleTime: 60_000,
        notifyOnChangeProps: 'all' as const,
      }),
    ),
  );

  return {
    get entry() {
      return query.current.data?.find((item) => item.key === entryKey) ?? null;
    },
    get isLoading() {
      return query.current.isPending;
    },
    get error() {
      return query.current.error ? readError(query.current.error) : null;
    },
  };
}
