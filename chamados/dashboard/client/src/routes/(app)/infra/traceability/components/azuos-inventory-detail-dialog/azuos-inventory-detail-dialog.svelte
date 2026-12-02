<!--
  @component
  DETALHES SOMENTE LEITURA DE UM ITEM DO INVENTÁRIO — abre sobre o mapa de rastreabilidade ao
  clicar num nó de patrimônio, exibindo foto, categoria, saldo, responsável, departamento, local e
  observação. Função pura de props: não busca na API nem navega por conta própria.
-->
<script lang="ts" module>
  import { type InventoryItem } from '@template/shared/schemas/inventory-item.schema';

  export type AzuosInventoryDetailDialogProps = {
    data: {
      item: InventoryItem | null;
    };
    state?: {
      isLoading?: boolean;
      error?: string | null;
    };
    actions: {
      onClose: () => void;
      onOpenInventory?: () => void;
    };
  };
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import {
    inventoryCategoryLabel,
    inventoryUnitLabel,
  } from '@template/shared/domain/inventory-catalog.util';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';

  let { data, state: dialogState, actions }: AzuosInventoryDetailDialogProps = $props();

  const item = $derived(data.item);
</script>

<Dialog open={true} onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onClose())}>
  <DialogContent class="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
    {#if dialogState?.isLoading}
      <DialogHeader>
        <DialogTitle>Patrimônio</DialogTitle>
        <DialogDescription>Detalhes do item vinculado no inventário.</DialogDescription>
      </DialogHeader>
      <LoadingState data={{ label: 'Carregando detalhes do item…' }} />
    {:else if !item}
      <DialogHeader>
        <DialogTitle>Patrimônio</DialogTitle>
        <DialogDescription>Detalhes do item vinculado no inventário.</DialogDescription>
      </DialogHeader>
      <ErrorState
        data={{ message: dialogState?.error ?? 'Item de patrimônio não encontrado.' }}
        ui={{ variant: 'inline' }}
      />
      <DialogFooter>
        <ActionButton
          data={{ label: 'Fechar' }}
          ui={{ variant: 'primary' }}
          actions={{ onClick: actions.onClose }}
        />
      </DialogFooter>
    {:else}
      <DialogHeader>
        <div class="flex flex-wrap items-center gap-2 pr-8">
          <StatusBadge
            data={{ label: inventoryCategoryLabel(item.category) }}
            ui={{ tone: 'brand', size: 'sm' }}
          />
          <StatusBadge
            data={{ label: `${item.balance} · ${inventoryUnitLabel(item.unit)}` }}
            ui={{ tone: 'neutral', size: 'sm' }}
          />
          {#if item.code}
            <StatusBadge data={{ label: item.code }} ui={{ tone: 'neutral', size: 'sm' }} />
          {/if}
        </div>
        <DialogTitle class="mt-1 break-words">{item.name}</DialogTitle>
        <DialogDescription>Item de estoque e patrimônio da Manutenção.</DialogDescription>
      </DialogHeader>

      <div class="flex min-w-0 flex-col gap-4">
        {#if item.photoUrl}
          <img
            src={item.photoUrl}
            alt={item.name}
            class="rounded-box max-h-56 w-full object-contain"
          />
        {/if}

        <dl class="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
          {#if item.userName}
            <div class="min-w-0">
              <dt class="text-muted-foreground text-xs font-medium">Responsável</dt>
              <dd class="text-foreground mt-1 flex min-w-0 items-center gap-2 text-sm">
                <PersonAvatar name={item.userName} personId={item.userId} ui={{ size: 'sm' }} />
                <span class="min-w-0 flex-1 wrap-anywhere">{item.userName}</span>
              </dd>
            </div>
          {/if}
          {#if item.department}
            <div class="min-w-0">
              <dt class="text-muted-foreground text-xs font-medium">Departamento</dt>
              <dd class="text-foreground mt-1 text-sm wrap-anywhere">{item.department}</dd>
            </div>
          {/if}
          {#if item.location}
            <div class="min-w-0">
              <dt class="text-muted-foreground text-xs font-medium">Local</dt>
              <dd class="text-foreground mt-1 text-sm wrap-anywhere">{item.location}</dd>
            </div>
          {/if}
          <div class="min-w-0">
            <dt class="text-muted-foreground text-xs font-medium">Saldo atual</dt>
            <dd class="text-foreground mt-1 text-sm">
              {item.balance} ({inventoryUnitLabel(item.unit)})
            </dd>
          </div>
        </dl>

        {#if item.note}
          <div class="rounded-box bg-muted px-3.5 py-3">
            <span class="text-muted-foreground block text-xs font-medium">Observação</span>
            <p class="text-foreground mt-1 text-sm wrap-anywhere whitespace-pre-line">{item.note}</p>
          </div>
        {/if}
      </div>

      <DialogFooter class="flex-wrap items-center gap-2 sm:justify-between">
        {#if actions.onOpenInventory}
          <ActionButton
            data={{ label: 'Abrir no Inventário' }}
            ui={{ variant: 'secondary', icon: ArrowUpRight }}
            actions={{ onClick: actions.onOpenInventory }}
          />
        {/if}
        <ActionButton
          data={{ label: 'Fechar' }}
          ui={{ variant: 'primary' }}
          actions={{ onClick: actions.onClose }}
        />
      </DialogFooter>
    {/if}
  </DialogContent>
</Dialog>
