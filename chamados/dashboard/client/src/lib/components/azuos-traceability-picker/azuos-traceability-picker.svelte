<!--
  @component
  ESCOLHER O PONTO DE PARTIDA da Rastreabilidade — para computador, a busca de "Máquinas do
  chamado"; para departamento e pessoa, grade de botões planos (`bg-muted`, sem `shadow-card`
  dentro do diálogo para não cortar sombra na rolagem). Um toque escolhe e fecha.

  - `data`: `focus` (computador, departamento ou pessoa), `picks` (já filtradas), `selectedId`,
    `search`, `department` e `departments`.
  - `state`: `isOpen`, `isLoading`, `error`.
  - `actions`: `onSearch`, `onDepartmentChange`, `onPick`, `onClose`.
-->
<script lang="ts" module>
  import { type TraceabilityFocus } from '@template/shared/schemas/traceability.schema';

  import { type TraceabilityPick } from '$lib/utils/traceability-pick.util';

  export type AzuosTraceabilityPickerProps = {
    data: {
      focus: TraceabilityFocus;
      picks: TraceabilityPick[];
      selectedId: string;
      search: string;
      department: string;
      departments: { value: string; label: string }[];
    };
    /**
     * Para usar a busca fora da Rastreabilidade (a movimentação de peça): o título, a explicação e
     * a opção vazia ("(Nenhuma máquina)"), que escolhe `''`.
     */
    ui?: { title?: string; description?: string; noneLabel?: string };
    state?: { isOpen?: boolean; isLoading?: boolean; error?: string | null };
    actions: {
      onSearch: (value: string) => void;
      onDepartmentChange: (value: string) => void;
      onPick: (id: string) => void;
      onClose: () => void;
    };
  };

  const TEXT: Record<TraceabilityFocus, { title: string; placeholder: string; empty: string }> = {
    computer: {
      title: 'Escolha o computador',
      placeholder: 'Nome da máquina, apelido ou responsável',
      empty: 'Nenhuma máquina encontrada',
    },
    department: { title: 'Escolha o departamento', placeholder: 'Nome do departamento', empty: 'Nenhum departamento encontrado' },
    person: { title: 'Escolha a pessoa', placeholder: 'Nome da pessoa', empty: 'Ninguém com esse nome' },
  };
</script>

<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import SearchX from '@lucide/svelte/icons/search-x';

  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';
  import ComputersDialog from '$lib/components/azuos-ticket-computers-dialog/azuos-ticket-computers-dialog.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, ui, state: pickerState, actions }: AzuosTraceabilityPickerProps = $props();

  const text = $derived(TEXT[data.focus]);
  let draft = $state<string | null>(null);
  const selected = $derived(draft ?? data.selectedId);
  $effect(() => { if (!pickerState?.isOpen) draft = null; });
</script>

{#if data.focus === 'computer'}
  <ComputersDialog
    data={{
      computers: data.picks.map((pick) => ({
        id: Number(pick.id), label: pick.title, hostname: pick.subtitle ?? '',
        responsibleName: null, department: null, isOnline: pick.isOnline,
        description: [pick.subtitle, pick.detail].filter(Boolean).join(' · '),
      })),
      selectedIds: selected ? [Number(selected)] : [],
      search: data.search, department: data.department, departments: data.departments,
    }}
    ui={{ title: ui?.title ?? text.title, emptyLabel: ui?.noneLabel, clearLabel: ui?.noneLabel,
      description: 'Busque a máquina, marque uma opção e aplique. Nada muda antes de aplicar.' }}
    state={{ isOpen: pickerState?.isOpen ?? true, isLoading: pickerState?.isLoading, isApplyDisabled: !ui?.noneLabel && !selected }}
    actions={{ onSearch: actions.onSearch, onDepartmentChange: actions.onDepartmentChange,
      onToggle: (id) => (draft = selected === String(id) ? '' : String(id)),
      onClearSelection: () => (draft = ''), onApply: () => actions.onPick(selected), onClose: actions.onClose }}
  />
{:else}
<Dialog
  open={pickerState?.isOpen ?? true}
  onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onClose())}
>
  <DialogContent class="sm:max-w-6xl">
    <DialogHeader>
      <DialogTitle>{ui?.title ?? text.title}</DialogTitle>
      <DialogDescription>{ui?.description ?? 'O mapa parte daqui: toque no card para ver o que passou por ele.'}</DialogDescription>
    </DialogHeader>

    <TextField
      data={{ label: 'Buscar', name: 'traceabilitySearch', value: data.search, placeholder: text.placeholder }}
      actions={{ onChange: actions.onSearch }}
    />

    {#if pickerState?.error}
      <ErrorState data={{ message: pickerState.error }} ui={{ variant: 'inline' }} />
    {:else if pickerState?.isLoading}
      <!-- O esqueleto tem a forma da grade de escolhas: o diálogo não pula quando ela chega. -->
      <div role="status" aria-label="Carregando…" aria-busy="true" class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {#each [0, 1, 2, 3, 4, 5] as slot (slot)}
          <Skeleton class="rounded-box h-20 w-full" />
        {/each}
      </div>
    {:else if data.picks.length === 0 && !ui?.noneLabel}
      <EmptyState data={{ title: text.empty, description: 'Confira a busca.' }} ui={{ icon: SearchX }} />
    {:else}
      <ul class="-mx-1 grid max-h-[55vh] grid-cols-1 gap-2.5 overflow-y-auto p-1 sm:grid-cols-2 lg:grid-cols-3" aria-label={text.title}>
        <!-- Dentro do diálogo, cada escolha é um botão plano (`bg-muted`) sem `shadow-card`:
             evita card dentro de card da mesma cor e impede corte da sombra na rolagem. -->
        {#if ui?.noneLabel}
          {@const isSelected = data.selectedId === ''}
          <li class="flex">
            <button
              type="button"
              data-slot="traceability-pick"
              data-selected={isSelected ? 'true' : undefined}
              aria-label={ui.noneLabel}
              aria-pressed={isSelected}
              onclick={() => actions.onPick('')}
              class={cn(
                'rounded-box bg-muted relative isolate flex min-h-16 w-full cursor-pointer items-center justify-between gap-3 px-3.5 py-3 text-left transition-colors before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-box hover:before:bg-hover-veil focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none',
                isSelected && 'bg-accent',
              )}
            >
              <span class="text-foreground truncate text-sm font-semibold">{ui.noneLabel}</span>
              {#if isSelected}
                <Check class="text-foreground size-4 shrink-0" aria-label="Selecionado" />
              {/if}
            </button>
          </li>
        {/if}
        {#each data.picks as pick (pick.id)}
          {@const isSelected = pick.id === data.selectedId}
          {@const meta = [pick.subtitle, pick.detail].filter(Boolean).join(' · ')}
          {@const label = pick.subtitle ? `${pick.title} — ${pick.subtitle}` : pick.title}
          <li class="flex">
            <button
              type="button"
              data-slot="traceability-pick"
              data-selected={isSelected ? 'true' : undefined}
              aria-label={label}
              aria-pressed={isSelected}
              onclick={() => actions.onPick(pick.id)}
              class={cn(
                'rounded-box bg-muted relative isolate flex min-h-16 w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left transition-colors before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-box hover:before:bg-hover-veil focus-visible:ring-ring/50 focus-visible:ring-3 focus-visible:outline-none',
                isSelected && 'bg-accent',
              )}
            >
              {#if pick.person}
                <PersonAvatar name={pick.person.name} avatarUrl={pick.person.photo} personId={pick.person.id} ui={{ size: 'md' }} />
              {/if}
              <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                <span class="text-foreground truncate text-sm font-semibold">{pick.title}</span>
                {#if meta}
                  <span class="text-muted-foreground truncate text-xs">{meta}</span>
                {/if}
              </span>
              {#if pick.isOnline !== undefined}
                <StatusBadge
                  data={{ label: pick.isOnline ? 'Online' : 'Offline' }}
                  ui={{ tone: pick.isOnline ? 'success' : 'neutral', size: 'sm' }}
                />
              {/if}
              {#if isSelected}
                <Check class="text-foreground size-4 shrink-0" aria-label="Selecionado" />
              {/if}
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    <DialogFooter>
      <ActionButton data={{ label: 'Cancelar' }} ui={{ variant: 'secondary' }} actions={{ onClick: actions.onClose }} />
    </DialogFooter>
  </DialogContent>
</Dialog>
{/if}
