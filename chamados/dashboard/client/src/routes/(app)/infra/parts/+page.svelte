<script lang="ts">
  import ArchivedList from '$lib/components/azuos-archived-list/azuos-archived-list.svelte';
  import { useArchivedPartMovementsModel } from '$lib/hooks/use-archived-items/use-archived-items.svelte';
  import { type MovementType } from '@template/shared/domain/part-catalog.util';
  import { type Part } from '@template/shared/schemas/part.schema';

  import PartListView from './components/azuos-part-list-view/azuos-part-list-view.svelte';
  import { usePartListModel } from '$lib/hooks/use-part-list/use-part-list.svelte';
  import MovementFormSlot from './movement-form-slot.svelte';
  import PartDisposalSlot from './part-disposal-slot.svelte';
  import PartFormSlot from './part-form-slot.svelte';
  import PartLedgerSlot from './part-ledger-slot.svelte';

  /**
   * A rota só compõe: chama o model e entrega para a view (CONTRIBUTING §3).
   *
   * O que mora aqui não é dado, é QUAL PEÇA DA TELA ESTÁ NA FRENTE: o cadastro, a
   * movimentação (com o tipo que o botão escolheu), o descarte ou o extrato.
   */
  const list = usePartListModel();
  const reversed = useArchivedPartMovementsModel();

  /* Uma peça de cada vez na frente da tela: os diálogos são exclusivos. */
  let editing = $state<{ part: Part | null } | null>(null);
  let moving = $state<{ part: Part; type: MovementType } | null>(null);
  let disposing = $state<Part | null>(null);
  let ledgerOf = $state<Part | null>(null);
</script>

<svelte:head>
  <title>Depósito</title>
</svelte:head>

<PartListView
  data={list.data}
  state={list.state}
  actions={{
    ...list.actions,
    onRegister: () => (editing = { part: null }),
    onEdit: (part: Part) => (editing = { part }),
    onMove: (part: Part, type: MovementType) => (moving = { part, type }),
    onDispose: (part: Part) => (disposing = part),
    onOpenLedger: (part: Part) => (ledgerOf = part),
  }}
/>

<!-- A movimentação estornada sai do extrato e do saldo, e volta daqui com o "Desfazer". -->
<ArchivedList
  data={{ ...reversed.data, title: 'Movimentações estornadas' }}
  ui={{ className: 'mt-6' }}
  state={reversed.state}
  actions={reversed.actions}
/>

<!-- `{#key}` pela peça: trocar de peça monta um formulário NOVO, com os valores dela. -->
{#if editing}
  {#key editing.part?.id ?? 'new'}
    <PartFormSlot part={editing.part} onClose={() => (editing = null)} />
  {/key}
{/if}

{#if moving}
  {#key `${moving.part.id}-${moving.type}`}
    <MovementFormSlot part={moving.part} type={moving.type} onClose={() => (moving = null)} />
  {/key}
{/if}

{#if disposing}
  {#key disposing.id}
    <PartDisposalSlot part={disposing} onClose={() => (disposing = null)} />
  {/key}
{/if}

{#if ledgerOf}
  {#key ledgerOf.id}
    <PartLedgerSlot part={ledgerOf} onClose={() => (ledgerOf = null)} />
  {/key}
{/if}
