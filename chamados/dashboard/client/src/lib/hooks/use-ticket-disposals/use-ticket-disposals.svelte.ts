import { goto } from '$app/navigation';
import { page } from '$app/state';
import { canWriteModule } from '@template/shared/domain/module-access.util';
import { ticketDepartmentLabel } from '@template/shared/domain/ticket-catalog.util';
import {
  type CreateDisposalInput,
  type DisposalEntry,
} from '@template/shared/schemas/disposal.schema';
import { type Ticket } from '@template/shared/schemas/ticket.schema';
import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { writable } from 'svelte/store';

import { disposalsApi } from '$lib/api/disposals.api';
import { readError } from '$lib/api/http-client';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { type AzuosDisposalDialogDefaults } from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
import { type AzuosPartSearchOption } from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
import { type AzuosTicketSearchOption } from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import { DASHBOARD_QUERY_KEY } from '$lib/hooks/use-dashboard/use-dashboard.svelte';
import { DISPOSALS_QUERY_KEY } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
import { useDisposalOptions } from '$lib/hooks/use-disposal-list/disposal-options.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { PARTS_QUERY_KEY } from '$lib/hooks/use-part-list/use-part-list.svelte';
import { TICKETS_QUERY_KEY } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';

export type TicketDisposalTarget = Pick<
  Ticket,
  'id' | 'protocol' | 'description' | 'computerId'
> &
  Partial<Pick<Ticket, 'requesterName' | 'assignee' | 'department' | 'status'>>;

export type TicketDisposalsModel = {
  data: {
    entries: DisposalEntry[];
    restoring: DisposalEntry | null;
    computerOptions: AzuosComputerSearchOption[];
    partOptions: AzuosPartSearchOption[];
    ticketOptions: AzuosTicketSearchOption[];
    categoryOptions: AzuosComboboxFieldOption[];
    reasonOptions: AzuosComboboxFieldOption[];
    defaults: AzuosDisposalDialogDefaults;
  };
  state: {
    isLoading: boolean;
    canWrite: boolean;
    isRegistering: boolean;
    isSavingDisposal: boolean;
    isLoadingOptions: boolean;
    isCreatingCategory: boolean;
    isCreatingReason: boolean;
    revertingKey: string | null;
    isReverting: boolean;
    error: string | null;
    actionError: string | null;
    disposalError: string | null;
    categoryError: string | null;
    reasonError: string | null;
  };
  actions: {
    onRegister: () => void;
    onCancelDisposal: () => void;
    onConfirmDisposal: (input: CreateDisposalInput) => void;
    onCreateCategory: (name: string) => Promise<string | undefined>;
    onCreateReason: (name: string) => Promise<string | undefined>;
    onAskRevert: (entry: DisposalEntry) => void;
    onCancelRevert: () => void;
    onConfirmRevert: () => void;
    onOpenDisposal: () => void;
    onOpenComputer: (computerId: number) => void;
  };
};

/**
 * Descartes vinculados a um chamado da Infra: lista PCs, peças do depósito e itens livres
 * ligados ao protocolo, permite cadastrar novo descarte já pré-vinculado e estornar.
 */
export function useTicketDisposalsModel(ticket: TicketDisposalTarget): TicketDisposalsModel {
  const queryClient = useQueryClient();
  const registeringStore = writable(false);
  const registering = mirrorStore(registeringStore);
  const restoringStore = writable<DisposalEntry | null>(null);
  const restoring = mirrorStore(restoringStore);

  const invalidateAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: DISPOSALS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: COMPUTERS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: PARTS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: TICKETS_QUERY_KEY }),
      queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
    ]);
  };

  const list = mirrorStore(
    createQuery(
      writable({
        queryKey: [...DISPOSALS_QUERY_KEY, 'ticket', ticket.id],
        queryFn: () => disposalsApi.list({ ticketId: ticket.id }),
        notifyOnChangeProps: 'all' as const,
      }),
    ),
  );

  const options = useDisposalOptions(registeringStore);

  const create = mirrorStore(
    createMutation({
      mutationFn: (input: CreateDisposalInput) => disposalsApi.create(input),
      onSuccess: async () => {
        registeringStore.set(false);
        await invalidateAll();
      },
    }),
  );

  const revert = mirrorStore(
    createMutation({
      mutationFn: (entry: DisposalEntry) => disposalsApi.revert(entry.origin, entry.recordId),
      onSuccess: async () => {
        restoringStore.set(null);
        await invalidateAll();
      },
    }),
  );

  const fallbackTicketOption = (): AzuosTicketSearchOption => {
    const clean = ticket.description.replace(/\s+/g, ' ').trim();
    const short = clean.length > 60 ? `${clean.slice(0, 57)}…` : clean;

    return {
      value: String(ticket.id),
      protocol: ticket.protocol,
      label: `${ticket.protocol} — ${short}`,
      description: ticket.description,
      requesterName: ticket.requesterName ?? null,
      assignee: ticket.assignee ?? null,
      department: ticket.department ? ticketDepartmentLabel(ticket.department) : null,
      status: ticket.status ?? null,
    };
  };

  return {
    get data() {
      const currentOption = fallbackTicketOption();
      const loadedTickets = options.ticketOptions;
      const ticketOptions = loadedTickets.some((item) => item.value === currentOption.value)
        ? loadedTickets
        : [currentOption, ...loadedTickets];

      return {
        entries: list.current.data ?? [],
        restoring: restoring.current,
        computerOptions: options.computerOptions,
        partOptions: options.partOptions,
        ticketOptions,
        categoryOptions: options.categoryOptions,
        reasonOptions: options.reasonOptions,
        defaults: {
          ticketId: ticket.id,
          computerId: ticket.computerId ?? undefined,
        },
      };
    },
    get state() {
      return {
        isLoading: list.current.isPending,
        canWrite: canWriteModule(page.data.user, 'infra'),
        isRegistering: registering.current,
        isSavingDisposal: create.current.isPending,
        isLoadingOptions: options.isLoading,
        isCreatingCategory: options.isCreatingCategory,
        isCreatingReason: options.isCreatingReason,
        revertingKey: revert.current.isPending ? (revert.current.variables?.key ?? null) : null,
        isReverting: revert.current.isPending,
        error: readError(list.current.error),
        actionError: readError(revert.current.error),
        disposalError: readError(create.current.error) ?? options.error,
        categoryError: options.categoryError,
        reasonError: options.reasonError,
      };
    },
    actions: {
      onRegister: () => {
        if (!canWriteModule(page.data.user, 'infra')) return;
        create.current.reset();
        registeringStore.set(true);
      },
      onCancelDisposal: () => {
        if (!create.current.isPending) registeringStore.set(false);
      },
      onConfirmDisposal: (input) => {
        if (!canWriteModule(page.data.user, 'infra') || create.current.isPending) return;
        create.current.mutate(input);
      },
      onCreateCategory: (name) => options.createCategory(name),
      onCreateReason: (name) => options.createReason(name),
      onAskRevert: (entry) => {
        revert.current.reset();
        restoringStore.set(entry);
      },
      onCancelRevert: () => {
        if (!revert.current.isPending) restoringStore.set(null);
      },
      onConfirmRevert: () => {
        const target = restoring.current;
        if (!target || revert.current.isPending) return;
        revert.current.mutate(target);
      },
      onOpenDisposal: () => void goto('/infra/disposal'),
      onOpenComputer: (computerId) => void goto(`/infra/computers/${computerId}`),
    },
  };
}
