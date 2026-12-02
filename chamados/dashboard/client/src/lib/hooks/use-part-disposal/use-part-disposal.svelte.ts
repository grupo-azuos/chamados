import { type CreateDisposalInput } from '@template/shared/schemas/disposal.schema';
import { type Part } from '@template/shared/schemas/part.schema';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import { writable } from 'svelte/store';

import { disposalsApi } from '$lib/api/disposals.api';
import { readError } from '$lib/api/http-client';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { type AzuosDisposalDialogDefaults } from '$lib/components/azuos-disposal-dialog/azuos-disposal-dialog.svelte';
import { type AzuosPartSearchOption } from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
import { type AzuosTicketSearchOption } from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';
import { DASHBOARD_QUERY_KEY } from '$lib/hooks/use-dashboard/use-dashboard.svelte';
import { DISPOSALS_QUERY_KEY } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
import {
  toDisposalPartOptions,
  useDisposalOptions,
} from '$lib/hooks/use-disposal-list/disposal-options.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { PARTS_QUERY_KEY } from '$lib/hooks/use-part-list/use-part-list.svelte';

export type PartDisposalModel = {
  data: {
    computers: AzuosComputerSearchOption[];
    parts: AzuosPartSearchOption[];
    tickets: AzuosTicketSearchOption[];
    categories: AzuosComboboxFieldOption[];
    reasons: AzuosComboboxFieldOption[];
    defaults: AzuosDisposalDialogDefaults;
  };
  state: {
    isConfirming: boolean;
    isLoadingOptions: boolean;
    isCreatingCategory: boolean;
    isCreatingReason: boolean;
    error: string | null;
    categoryError: string | null;
    reasonError: string | null;
  };
  actions: {
    onConfirm: (input: CreateDisposalInput) => void;
    onCreateCategory: (name: string) => Promise<string | undefined>;
    onCreateReason: (name: string) => Promise<string | undefined>;
  };
};

/**
 * Baixa direta de descarte a partir de uma peça do Depósito: pré-seleciona a peça,
 * permite vincular chamado e/ou máquina, grava no Descarte unificado e atualiza saldos.
 */
export function usePartDisposalModel(params: {
  part: Part;
  onSaved: () => void;
}): PartDisposalModel {
  const queryClient = useQueryClient();
  const options = useDisposalOptions(writable(true));
  const fallbackParts = toDisposalPartOptions([params.part]);

  const mutation = mirrorStore(
    createMutation({
      mutationFn: (input: CreateDisposalInput) => disposalsApi.create(input),
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: PARTS_QUERY_KEY }),
          queryClient.invalidateQueries({ queryKey: DISPOSALS_QUERY_KEY }),
          queryClient.invalidateQueries({ queryKey: DASHBOARD_QUERY_KEY }),
        ]);
        params.onSaved();
      },
    }),
  );

  return {
    get data() {
      const loadedParts = options.partOptions;
      const parts = loadedParts.length > 0 ? loadedParts : fallbackParts;

      return {
        computers: options.computerOptions,
        parts,
        tickets: options.ticketOptions,
        categories: options.categoryOptions,
        reasons: options.reasonOptions,
        defaults: {
          origin: 'part' as const,
          partId: params.part.id,
          lockOrigin: true,
        },
      };
    },
    get state() {
      return {
        isConfirming: mutation.current.isPending,
        isLoadingOptions: options.isLoading,
        isCreatingCategory: options.isCreatingCategory,
        isCreatingReason: options.isCreatingReason,
        error: readError(mutation.current.error) ?? options.error,
        categoryError: options.categoryError,
        reasonError: options.reasonError,
      };
    },
    actions: {
      onConfirm: (input) => {
        if (!mutation.current.isPending) mutation.current.mutate(input);
      },
      onCreateCategory: (name) => options.createCategory(name),
      onCreateReason: (name) => options.createReason(name),
    },
  };
}
