<!--
  @component
  O EXTRATO de uma peça: cada entrada, cada saída e o saldo depois de cada uma.

  É esta tela que responde "como chegamos em 3?". Sem ela, o saldo é uma afirmação sem prova. Abre
  num diálogo largo, com o estado da peça e o saldo atual no alto (tirado da linha mais recente do
  extrato, para nunca desmentir a lista); a lista vem em cards no celular e em tabela no monitor,
  com a alternância entre os dois. Cada linha mostra quando, o movimento com sinal, a máquina,
  quem fez e o saldo depois.

  Movimento que veio de um CHAMADO é um link para ele, e não tem lixeira: desfaz-se pelo chamado,
  reaberto, senão o chamado e o depósito discordam. Os demais podem ser excluídos, com confirmação;
  a linha vai para "Movimentações estornadas", onde dá para desfazer.

  Função pura de props: não busca nada e não apaga nada — avisa quem pediu.

  - `data`: `part`, `movements` (do mais recente ao mais antigo) e `removing`.
  - `state`: `isOpen`, `isLoading`, `isEmpty`, `isRemoving`, `error` e `actionError`.
  - `actions`: `onAskRemove`, `onCancelRemove`, `onConfirmRemove`, `onRetry` e `onClose`.
-->
<script lang="ts" module>
  import { departmentLabel } from '@template/shared/domain/department.util';
  import {
    movementTypeLabel,
    movementTypeTone,
    partConditionLabel,
  } from '@template/shared/domain/part-catalog.util';
  import { formatTicketProtocol } from '@template/shared/domain/ticket-protocol.util';
  import { type Part, type PartMovement } from '@template/shared/schemas/part.schema';

  /**
   * O EXTRATO de uma peça: cada entrada, cada saída e o saldo depois de cada uma.
   *
   * É esta tela que responde "como chegamos em 3?". Sem ela, o saldo é uma afirmação sem
   * prova, e a primeira divergência com a prateleira vira discussão sem registro para
   * consultar.
   *
   * Função pura de props: não busca nada e não apaga nada — avisa quem pediu.
   *
   * Movimento que veio de um CHAMADO (o encerramento baixou o item) é um link para ele, e não
   * tem lixeira: desfaz-se pelo chamado, reaberto, senão o chamado e o depósito discordam.
   */
  export type AzuosPartLedgerDialogProps = {
    data: {
      part: Part;
      movements: PartMovement[];
      removing: PartMovement | null;
    };
    state?: {
      isOpen?: boolean;
      isLoading?: boolean;
      isEmpty?: boolean;
      isRemoving?: boolean;
      error?: string | null;
      actionError?: string | null;
    };
    actions: {
      onAskRemove: (movement: PartMovement) => void;
      onCancelRemove: () => void;
      onConfirmRemove: () => void;
      onRetry: () => void;
      onClose: () => void;
    };
  };

  /** Para onde a peça foi, em uma linha. */
  export function destinationOf(movement: PartMovement): string {
    if (!movement.computerId) return '—';

    const name = movement.computerDisplayName?.trim() || movement.computerName || 'Máquina';
    if (!movement.computerDepartment) return name;

    return `${name} · ${departmentLabel(movement.computerDepartment)}`;
  }

  /** O endereço do chamado que gerou o movimento, ou `null` se ele foi lançado no Depósito. */
  export function ticketHrefOf(movement: PartMovement, ticketsPath = '/infra/tickets'): string | null {
    return movement.ticketId ? `${ticketsPath}/${movement.ticketId}` : null;
  }

  /** O sinal na frente da quantidade: é o que se lê de relance na coluna. */
  export function signedQuantity(movement: PartMovement): string {
    return movement.type === 'in' ? `+${movement.quantity}` : `−${movement.quantity}`;
  }

  /**
   * O saldo que o cabeçalho mostra.
   *
   * Sai da PRIMEIRA linha do extrato (a mais recente), e não do cadastro da peça: o diálogo
   * fotografa a peça ao abrir, e excluir uma movimentação aqui dentro deixaria o cabeçalho
   * anunciando um saldo que o extrato logo abaixo já desmente.
   *
   * Sem extrato nenhum, o cadastro é a única fonte que existe.
   */
  export function currentBalanceOf(data: { part: Part; movements: PartMovement[] }): number {
    return data.movements[0]?.balanceAfter ?? data.part.balance;
  }
</script>

<script lang="ts">
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import Trash2 from '@lucide/svelte/icons/trash-2';

  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import ListToolbar from '$lib/components/azuos-list-toolbar/azuos-list-toolbar.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import {
    Table,
    TableActionsCell,
    TableActionsHead,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableText,
  } from '$lib/components/azuos-table/azuos-table';
  import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatDateTime } from '$lib/utils/format-date';

  let { data, state: dialogState, actions }: AzuosPartLedgerDialogProps = $props();

  const balance = $derived(currentBalanceOf(data));
  const tableView = useTableViewModel();

  function handlerLabelOf(raw: string): string {
    return personDisplayNameOf({ email: raw.includes('@') ? raw : null, name: raw });
  }
</script>

<Dialog
  open={dialogState?.isOpen ?? true}
  onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onClose())}
>
  <DialogContent class="sm:max-w-4xl">
    <DialogHeader>
      <DialogTitle>{data.part.name}</DialogTitle>
      <DialogDescription>
        {partConditionLabel(data.part.condition)} · saldo atual
        <strong>{balance}</strong>
      </DialogDescription>
    </DialogHeader>

    {#if dialogState?.actionError}
      <ErrorState data={{ message: dialogState.actionError }} ui={{ variant: 'inline' }} />
    {/if}

    <!-- Estados na frente, conteúdo por último e sem aninhamento (CONTRIBUTING §2). -->
    {#if dialogState?.error}
      <ErrorState
        data={{ title: 'Não consegui carregar o histórico', message: dialogState.error }}
        actions={{ onRetry: actions.onRetry }}
      />
    {:else if dialogState?.isLoading}
      <!-- O esqueleto tem a forma das linhas do extrato: o diálogo não pula quando ele chega. -->
      <div role="status" aria-label="Carregando o histórico…" aria-busy="true" class="flex flex-col gap-3 py-2">
        {#each [0, 1, 2, 3] as row (row)}
          <div class="flex items-center justify-between gap-3">
            <div class="flex flex-1 flex-col gap-1.5">
              <Skeleton class="h-4 w-2/3" />
              <Skeleton class="h-3 w-1/3" />
            </div>
            <Skeleton class="h-5 w-12" />
          </div>
        {/each}
      </div>
    {:else if data.movements.length === 0}
      <p class="text-ink-500 py-6 text-sm">
        Esta peça ainda não teve entrada nem saída registrada.
      </p>
    {:else}
      <!-- A barra da lista do grupo: o formato à esquerda, a contagem à direita. O extrato vem
           inteiro, numa página só. -->
      <div data-slot="part-ledger-toolbar">
        <ListToolbar
          data={{
            scroll: { loaded: data.movements.length, totalItems: data.movements.length },
            pages: { page: 1, pageSize: Math.max(1, data.movements.length), totalItems: data.movements.length },
            noun: ['movimentação', 'movimentações'],
            gender: 'feminine',
          }}
          actions={{ onPageChange: () => {} }}
        />
      </div>

      <!-- 1. Visualização Mobile (< xl) -->
      <!-- Sem rolagem própria: quem rola é a área do diálogo, que já tem respiro nas bordas. Uma
           segunda rolagem aqui dentro cortava a sombra e colava o primeiro item na beirada. -->
      <div
        class={cn('card-grid', !tableView.forceCards && 'xl:hidden')}
        data-slot="part-ledger-cards-mobile"
      >
        {#each data.movements as movement (movement.id)}
          <!-- Dentro do diálogo branco, o item é a caixa cinza sem sombra (card dentro de card da
               mesma cor é proibido). O hover é o véu neutro, só no que leva ao chamado. -->
          <div
            class={cn(
              'rounded-box bg-muted relative isolate flex flex-col gap-2 p-3',
              movement.ticketId &&
                'before:pointer-events-none before:absolute before:inset-0 before:-z-10 before:rounded-box hover:before:bg-hover-veil cursor-pointer',
            )}
            data-slot="part-ledger-item"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="flex flex-col gap-1 min-w-0">
                <span class="text-xs text-muted-foreground">{formatDateTime(movement.createdAt)}</span>
                <div>
                  <StatusBadge
                    data={{ label: `${movementTypeLabel(movement.type)} ${signedQuantity(movement)}` }}
                    ui={{ tone: movementTypeTone(movement.type), size: 'sm' }}
                  />
                </div>
              </div>
              <div class="flex items-center gap-2">
                <span class="text-xs font-semibold tabular-nums text-foreground">
                  Saldo: {movement.balanceAfter}
                </span>
                {#if !movement.ticketId}
                  <ActionButton
                    data={{ label: 'Excluir movimentação' }}
                    ui={{
                      variant: 'ghost',
                      size: 'sm',
                      icon: Trash2,
                      isIconOnly: true,
                      className:
                        'text-ink-500 hover:text-destructive hover:bg-hover-veil',
                    }}
                    actions={{ onClick: () => actions.onAskRemove(movement) }}
                  />
                {/if}
              </div>
            </div>
            {#if movement.ticketId}
              <!-- O card inteiro leva ao chamado: o `after:` estica o link por cima dele. -->
              <a
                href={ticketHrefOf(movement)}
                class="text-primary inline-flex w-fit items-center gap-1 text-xs font-medium after:absolute after:inset-0 hover:underline"
              >
                {movement.note ?? `Chamado ${formatTicketProtocol(movement.ticketId)}`}
                <ArrowRight class="size-3" aria-hidden="true" />
              </a>
            {:else if movement.note}
              <p class="text-xs text-muted-foreground break-words">{movement.note}</p>
            {/if}
            <div
              class="flex items-center justify-between text-xs text-muted-foreground border-t border-border pt-1.5"
            >
              <span>Máquina: <strong class="text-foreground">{destinationOf(movement)}</strong></span>
              {#if movement.handledBy}
                <span>Por: {handlerLabelOf(movement.handledBy)}</span>
              {/if}
            </div>
          </div>
        {/each}
      </div>

      <!-- 2. Visualização Desktop (>= xl) -->
      <div
        class={cn(
          /* Sem borda aqui: a tabela do grupo já traz a dela, e duas viravam moldura dupla. */
          'overflow-x-auto',
          tableView.forceCards ? 'hidden' : 'hidden xl:block',
        )}
        data-slot="part-ledger-table-desktop"
      >
        <!-- Dentro do diálogo a tabela é plana: sem o fundo branco e a sombra de cartão, que
             viravam card dentro de card da mesma cor e tinham a sombra cortada pela rolagem. -->
        <Table containerClass="rounded-none border-0 bg-transparent shadow-none">
          <TableHeader>
            <TableRow>
              <TableHead>Quando</TableHead>
              <TableHead>Movimento</TableHead>
              <TableHead>Máquina</TableHead>
              <TableHead>Quem</TableHead>
              <TableHead>Saldo</TableHead>
              <TableActionsHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each data.movements as movement (movement.id)}
              <TableRow class={cn('relative align-top', movement.ticketId && 'cursor-pointer')}>
                <TableCell class="text-ink-500 whitespace-nowrap text-xs">
                  {formatDateTime(movement.createdAt)}
                </TableCell>
                <TableCell>
                  <StatusBadge
                    data={{ label: `${movementTypeLabel(movement.type)} ${signedQuantity(movement)}` }}
                    ui={{ tone: movementTypeTone(movement.type), size: 'sm' }}
                  />
                  {#if movement.ticketId}
                    <!-- A linha inteira leva ao chamado: o `after:` estica o link por cima dela. -->
                    <a
                      href={ticketHrefOf(movement)}
                      class="text-primary mt-1 flex items-center gap-1 text-xs font-medium after:absolute after:inset-0 hover:underline"
                    >
                      {movement.note ?? `Chamado ${formatTicketProtocol(movement.ticketId)}`}
                      <ArrowRight class="size-3 shrink-0" aria-hidden="true" />
                    </a>
                  {:else if movement.note}
                    <span class="text-ink-500 block text-xs break-words">{movement.note}</span>
                  {/if}
                </TableCell>
                <TableCell class="text-ink-700">
                  <TableText data={{ text: destinationOf(movement) }} ui={{ className: 'max-w-48' }} />
                </TableCell>
                <!-- Quem mexeu, com a foto: o rosto acha a pessoa pelo nome (ou pelo e-mail) no
                     diretório. -->
                <TableCell class="text-ink-500 text-xs">
                  {#if movement.handledBy}
                    {@const handlerName = handlerLabelOf(movement.handledBy)}
                    <span class="flex min-w-0 items-center gap-2">
                      <PersonAvatar
                        name={handlerName}
                        email={movement.handledBy.includes('@') ? movement.handledBy : null}
                        ui={{ size: 'sm' }}
                      />
                      <TableText data={{ text: handlerName }} ui={{ className: 'max-w-36' }} />
                    </span>
                  {:else}
                    —
                  {/if}
                </TableCell>
                <TableCell class="text-ink-900 font-semibold tabular-nums">
                  {movement.balanceAfter}
                </TableCell>
                <TableActionsCell>
                  {#if !movement.ticketId}
                    <ActionButton
                      data={{ label: 'Excluir movimentação' }}
                      ui={{
                        variant: 'ghost',
                        size: 'sm',
                        icon: Trash2,
                        isIconOnly: true,
                        className:
                          'text-ink-500 hover:text-destructive hover:bg-hover-veil',
                      }}
                      actions={{ onClick: () => actions.onAskRemove(movement) }}
                    />
                  {/if}
                </TableActionsCell>
              </TableRow>
            {/each}
          </TableBody>
          {#snippet footer()}
            <span>Extrato de movimentações de estoque</span>
            <span>{data.movements.length} registro(s)</span>
          {/snippet}
        </Table>
      </div>
    {/if}

    <DialogFooter>
      <ActionButton
        data={{ label: 'Fechar' }}
        ui={{ variant: 'secondary' }}
        actions={{ onClick: actions.onClose }}
      />
    </DialogFooter>
  </DialogContent>
</Dialog>

<ConfirmDialog
  data={{
    title: 'Excluir esta movimentação?',
    description: data.removing
      ? `A peça volta para o saldo como se esta linha nunca tivesse existido: ${movementTypeLabel(data.removing.type)} de ${data.removing.quantity}. A linha fica em "Movimentações estornadas", onde dá para desfazer.`
      : '',
    confirmLabel: 'Excluir e devolver o saldo',
    confirmingLabel: 'Excluindo…',
  }}
  ui={{ tone: 'danger' }}
  state={{
    isOpen: data.removing !== null,
    isConfirming: dialogState?.isRemoving,
    error: dialogState?.actionError,
  }}
  actions={{ onConfirm: actions.onConfirmRemove, onCancel: actions.onCancelRemove }}
/>
