import {
  PART_CATEGORIES,
  partCategoryLabel,
  partConditionLabel,
} from '@template/shared/domain/part-catalog.util';
import { ticketDepartmentLabel } from '@template/shared/domain/ticket-catalog.util';
import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
import { type Computer } from '@template/shared/schemas/computer.schema';
import { type DisposalReasonOption } from '@template/shared/schemas/disposal.schema';
import { MAX_PAGE_SIZE } from '@template/shared/schemas/pagination.schema';
import { type Part, type PartCategoryOption } from '@template/shared/schemas/part.schema';
import { type Ticket } from '@template/shared/schemas/ticket.schema';
import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { derived, type Readable } from 'svelte/store';

import { computersApi } from '$lib/api/computers.api';
import { disposalsApi } from '$lib/api/disposals.api';
import { readError } from '$lib/api/http-client';
import { partsApi } from '$lib/api/parts.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
import { type AzuosComputerSearchOption } from '$lib/components/azuos-computer-search-field/azuos-computer-search-field.svelte';
import { type AzuosPartSearchOption } from '$lib/components/azuos-part-search-field/azuos-part-search-field.svelte';
import { type AzuosTicketSearchOption } from '$lib/components/azuos-ticket-search-field/azuos-ticket-search-field.svelte';
import { COMPUTERS_QUERY_KEY } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { computerDepartmentLabel } from '$lib/utils/computer-place.util';

const PARTS_QUERY_KEY = ['parts'] as const;
export const PART_CATEGORIES_QUERY_KEY = ['parts', 'categories'] as const;
export const DISPOSAL_REASONS_QUERY_KEY = ['disposals', 'reasons'] as const;

export type DisposalPartOption = AzuosPartSearchOption;

export type DisposalOptionsModel = {
  readonly computerOptions: AzuosComputerSearchOption[];
  readonly partOptions: AzuosPartSearchOption[];
  readonly ticketOptions: AzuosTicketSearchOption[];
  readonly categoryOptions: AzuosComboboxFieldOption[];
  readonly reasonOptions: AzuosComboboxFieldOption[];
  readonly isLoading: boolean;
  readonly isCreatingCategory: boolean;
  readonly isCreatingReason: boolean;
  readonly error: string | null;
  readonly categoryError: string | null;
  readonly reasonError: string | null;
  readonly createCategory: (name: string) => Promise<string | undefined>;
  readonly createReason: (name: string) => Promise<string | undefined>;
};

const DEFAULT_CATEGORIES: AzuosComboboxFieldOption[] = PART_CATEGORIES.map((value) => ({
  value,
  label: partCategoryLabel(value),
}));

/**
 * Carrega sob demanda as listas de máquinas ativas, peças do estoque, chamados da Infra,
 * categorias e motivos cadastráveis usados pelos diálogos de descarte.
 */
export function useDisposalOptions(enabledStore: Readable<boolean>): DisposalOptionsModel {
  const queryClient = useQueryClient();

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

  const categories = mirrorStore(
    createQuery(
      derived(enabledStore, (isOpen) => ({
        queryKey: [...PART_CATEGORIES_QUERY_KEY],
        queryFn: () => partsApi.categories(),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const reasons = mirrorStore(
    createQuery(
      derived(enabledStore, (isOpen) => ({
        queryKey: [...DISPOSAL_REASONS_QUERY_KEY],
        queryFn: () => disposalsApi.reasons(),
        enabled: isOpen,
        notifyOnChangeProps: 'all' as const,
      })),
    ),
  );

  const createCategoryMutation = mirrorStore(
    createMutation({
      mutationFn: (name: string) => partsApi.createCategory(name),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: PART_CATEGORIES_QUERY_KEY });
      },
    }),
  );

  const createReasonMutation = mirrorStore(
    createMutation({
      mutationFn: (name: string) => disposalsApi.createReason(name),
      onSuccess: async () => {
        await queryClient.invalidateQueries({ queryKey: DISPOSAL_REASONS_QUERY_KEY });
      },
    }),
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
    get categoryOptions() {
      return toDisposalCategoryOptions(categories.current.data, parts.current.data?.items);
    },
    get reasonOptions() {
      return toDisposalReasonOptions(reasons.current.data);
    },
    get isLoading() {
      return computers.current.isPending || parts.current.isPending;
    },
    get isCreatingCategory() {
      return createCategoryMutation.current.isPending;
    },
    get isCreatingReason() {
      return createReasonMutation.current.isPending;
    },
    get error() {
      return readError(computers.current.error) ?? readError(parts.current.error);
    },
    get categoryError() {
      return readError(createCategoryMutation.current.error);
    },
    get reasonError() {
      return readError(createReasonMutation.current.error);
    },
    createCategory: async (name: string) => {
      try {
        const created = await createCategoryMutation.current.mutateAsync(name);
        return created.value;
      } catch {
        return undefined;
      }
    },
    createReason: async (name: string) => {
      try {
        const created = await createReasonMutation.current.mutateAsync(name);
        return created.value;
      } catch {
        return undefined;
      }
    },
  };
}

export function toDisposalReasonOptions(
  catalog: DisposalReasonOption[] | undefined,
): AzuosComboboxFieldOption[] {
  return (catalog ?? []).map((option) => ({ value: option.value, label: option.label }));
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

export function toDisposalPartOptions(items: Part[] | undefined): AzuosPartSearchOption[] {
  return (items ?? []).map((part) => ({
    value: String(part.id),
    name: part.name,
    label: `${part.name} (${part.balance} na prateleira)`,
    categoryLabel: partCategoryLabel(part.category),
    conditionLabel: partConditionLabel(part.condition),
    balance: part.balance,
  }));
}

export function toDisposalTicketOptions(items: Ticket[] | undefined): AzuosTicketSearchOption[] {
  return (items ?? []).map((ticket) => {
    const protocol = ticket.protocol || formatTicketProtocol(ticket.id);
    const summary = ticket.description.replace(/\s+/g, ' ').trim();
    const short = summary.length > 60 ? `${summary.slice(0, 57)}…` : summary;

    return {
      value: String(ticket.id),
      protocol,
      label: `${protocol} — ${short}`,
      description: ticket.description,
      requesterName: ticket.requesterName ?? null,
      assignee: ticket.assignee ?? null,
      department: ticket.department ? ticketDepartmentLabel(ticket.department) : null,
      status: ticket.status ?? null,
    };
  });
}

export function toDisposalCategoryOptions(
  catalog: PartCategoryOption[] | undefined,
  parts: Part[] | undefined,
): AzuosComboboxFieldOption[] {
  const byLabel: Record<string, AzuosComboboxFieldOption> = {};
  const add = (value: string, label: string) => {
    const key = label.toLocaleLowerCase('pt-BR');
    if (key && !(key in byLabel)) byLabel[key] = { value, label };
  };

  for (const option of catalog ?? DEFAULT_CATEGORIES) add(option.value, option.label);
  for (const part of parts ?? []) add(part.name, part.name);

  return Object.values(byLabel).sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
}
