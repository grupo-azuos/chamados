<!--
  @component
  O DIÁLOGO DE ENTRADA DAS NOTIFICAÇÕES — todas as não lidas JUNTAS, no azul escuro da marca,
  largo, em duas colunas. É o do Paralegal, em Svelte.

  - À ESQUERDA, o recado: o Zuzu, quantas são, um placar por nível (clicar leva ao grupo) e o
    botão de sair. Fica parado.
  - À DIREITA, a lista: um grupo por nível, as URGENTES primeiro, em vermelho. Só ela rola, com o
    título de cada grupo preso no alto.

  Com urgente: o Zuzu de alerta; não há X, Esc, clique fora nem arrastar que feche, e o "Li e
  entendi" só libera depois de `URGENT_READ_SECONDS` — ele marca todas como lidas. Quem tenta sair
  antes vê a janela tremer e o pedido em cima do botão. A urgente não leva a outra tela: sair dali
  seria pular a leitura. Sem urgente: "Li todas", Esc, X e clique fora marcam todas. Clicar numa
  das outras abre a tela do assunto (e marca aquela); o resto fica no sininho.

  - `data.items`: as não lidas que o diálogo mostra (congeladas na abertura).
  - `state.isOpen`: aberto.
  - `actions`: abrir uma, marcar as mostradas como lidas e fechar.
-->
<script lang="ts" module>
  import {
    type Notification,
    type NotificationSeverity,
    NOTIFICATION_SEVERITIES,
    URGENT_READ_SECONDS,
  } from '@template/shared/schemas/notification.schema';

  export type AzuosNotificationDialogProps = {
    data: { items: Notification[] };
    state: { isOpen: boolean };
    actions: {
      onOpen: (notification: Notification) => void;
      /** Grava como lidas, numa chamada só. */
      onMarkRead: (ids: string[]) => void;
      onClose: () => void;
    };
  };

  const GROUP_TITLES: Record<NotificationSeverity, string> = {
    urgent: 'Urgentes',
    important: 'Importantes',
    normal: 'Avisos',
    info: 'Novidades',
  };

  export type NotificationGroup = {
    severity: NotificationSeverity;
    title: string;
    items: Notification[];
  };

  /** Um grupo por nível que tem notificação, na ordem de atenção: urgente, importante, aviso. */
  export function groupsOf(items: readonly Notification[]): NotificationGroup[] {
    return NOTIFICATION_SEVERITIES.map((severity) => ({
      severity,
      title: GROUP_TITLES[severity],
      items: items.filter((item) => item.severity === severity),
    })).filter((group) => group.items.length > 0);
  }

  /** "uma notificação", "3 notificações". */
  export function countLabel(total: number): string {
    return total === 1 ? 'uma notificação' : `${total} notificações`;
  }

  /** Quanto dura a tremida de "ainda não" — o mesmo tempo do `--animate-nudge` do tokens.css. */
  const NUDGE_MS = 400;

  /** Quanto tempo o pedido "clique em Li e entendi" fica à vista depois de cada tentativa de sair. */
  const ASK_MS = 3000;
</script>

<script lang="ts">
  import BellRing from '@lucide/svelte/icons/bell-ring';
  import X from '@lucide/svelte/icons/x';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import {
    Dialog,
    DialogClose,
    DialogContent,
    DialogDescription,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import NotificationCard from '$lib/components/azuos-notification-card/azuos-notification-card.svelte';
  import Zuzu from '$lib/components/azuos-zuzu/azuos-zuzu.svelte';
  import { cn } from '$lib/utils/cn';
  import { notificationLook } from '$lib/utils/notification-style.util';

  /* `state` (o prop) precisa de outro nome aqui dentro: um binding local chamado `state` faz o
     compilador ler `$state(...)` como inscrição numa store `state`, em vez da rune. */
  let { data, state: dialogState, actions }: AzuosNotificationDialogProps = $props();

  const baseId = `notification-dialog-${Math.random().toString(36).slice(2, 9)}`;
  const groups = $derived(groupsOf(data.items));
  const hasUrgent = $derived(groups[0]?.severity === 'urgent');
  const groupId = (severity: NotificationSeverity) => `${baseId}-${severity}`;

  /* "Ainda não": a janela no meio da tremida, e o pedido em cima do "Li e entendi". Estado visual
     do componente — não busca nem grava nada. */
  let isShaking = $state(false);
  let isAsking = $state(false);
  let timers: number[] = [];

  /* O RELÓGIO DA URGENTE: os segundos que faltam desde que o diálogo abriu. */
  let openedAt = $state(Date.now());
  let now = $state(Date.now());
  const remaining = $derived(Math.max(0, URGENT_READ_SECONDS - Math.floor((now - openedAt) / 1000)));
  const isLocked = $derived(hasUrgent && remaining > 0);
  const ask = $derived(
    isLocked
      ? `Leia as urgentes: o “Li e entendi” libera em ${remaining} s.`
      : 'Para continuar, clique em “Li e entendi”.',
  );

  $effect(() => {
    if (!dialogState.isOpen || !hasUrgent) return;
    openedAt = Date.now();
    now = openedAt;
    const tick = window.setInterval(() => (now = Date.now()), 250);

    return () => window.clearInterval(tick);
  });

  $effect(() => () => timers.forEach((timer) => window.clearTimeout(timer)));

  function finish(): void {
    actions.onMarkRead(data.items.map((item) => item.id));
    actions.onClose();
  }

  /* Com urgente, clicar fora ou apertar Esc não fecha — e também não fica mudo: a janela treme,
     o pedido aparece em cima do "Li e entendi", e o foco vai para ele. */
  function holdOpen(event: Event): void {
    if (!hasUrgent) return;
    event.preventDefault();
    timers.forEach((timer) => window.clearTimeout(timer));
    isShaking = true;
    isAsking = true;
    /* Pelo relógio, e não pelo `animationend`: com menos movimento a animação nem roda. */
    timers = [
      window.setTimeout(() => (isShaking = false), NUDGE_MS),
      window.setTimeout(() => (isAsking = false), ASK_MS),
    ];
    focusLeave();
  }

  /* Fechar (X, Esc, clique fora, arrastar) só vale sem urgente; com urgente, o diálogo continua
     aberto — o `open` lido de volta é sempre o que a tela decidiu. */
  function setOpen(open: boolean): void {
    if (!open && !hasUrgent) finish();
  }

  /** O foco no botão de sair, sem rolar nada: o diálogo fica onde está. */
  function focusLeave(): void {
    document
      .querySelector<HTMLElement>('[data-slot="notification-leave"] button')
      ?.focus({ preventScroll: true });
  }

  /** Leva a LISTA até o grupo, rolando só ela. */
  function scrollListTo(id: string): void {
    const group = document.getElementById(id);
    group?.parentElement?.scrollTo?.({ top: group.offsetTop, behavior: 'smooth' });
  }
</script>

{#if data.items.length > 0}
  <Dialog bind:open={() => dialogState.isOpen, setOpen}>
    <DialogContent
      showCloseButton={false}
      onOpenAutoFocus={(event: Event) => {
        event.preventDefault();
        focusLeave();
      }}
      onEscapeKeydown={holdOpen}
      onInteractOutside={holdOpen}
      class={cn(
        'bg-brand-blue-900 text-on-dark rounded-surface flex h-[min(44rem,90vh)] flex-col gap-0 overflow-hidden border-0 p-0 sm:max-w-5xl sm:p-0 md:flex-row',
        isShaking && 'motion-safe:animate-nudge',
      )}
    >
      <div class="flex min-h-0 flex-1 flex-col md:flex-row">
        {#if !hasUrgent}
          <DialogClose
            aria-label="Fechar"
            class="text-on-dark hover:bg-brand-blue-800 focus-visible:ring-ring control-icon-md rounded-control absolute top-4 right-4 z-20 inline-flex items-center justify-center outline-none focus-visible:ring-2"
          >
            <X class="size-5" aria-hidden="true" />
          </DialogClose>
        {/if}

        <!-- No celular a coluna do recado vira o topo, a lista vem embaixo e o botão de sair desce
             para o fim (`order`). No computador a coluna tem a altura da janela. -->
        <aside class="contents md:flex md:min-h-0 md:w-80 md:shrink-0 md:flex-col md:gap-5 md:p-8">
          <div class="flex shrink-0 flex-col gap-4 p-6 md:min-h-0 md:flex-1 md:overflow-y-auto md:p-0">
            <div class="flex items-center gap-4 md:flex-col md:items-start">
              <div class="shrink-0 select-none" aria-hidden="true">
                <Zuzu data={{ pose: hasUrgent ? 'alert' : 'pointing' }} ui={{ size: 128, className: 'size-20 md:size-32' }} />
              </div>
              <div class="flex min-w-0 flex-col gap-2">
                <p class="flex items-center gap-2 text-sm font-semibold">
                  <BellRing class="text-accent-hero size-4" aria-hidden="true" />
                  Azuos avisa
                </p>
                <DialogTitle class="text-on-dark text-xl leading-snug font-bold md:text-3xl">
                  Você tem <span class="text-accent-hero">{countLabel(data.items.length)}</span>
                </DialogTitle>
                <DialogDescription class="text-on-dark/80 text-sm">
                  {hasUrgent
                    ? 'Comece pelas urgentes, em vermelho. As outras abrem com um clique.'
                    : 'Clique numa para abrir a tela do assunto.'}
                </DialogDescription>
              </div>
            </div>

            <!-- O placar: quantas de cada nível, na cor do nível; cada linha leva ao grupo dela. -->
            <ul class="grid grid-cols-2 gap-2 md:grid-cols-1">
              {#each groups as group (group.severity)}
                {@const look = notificationLook(group.severity)}
                {@const Icon = look.icon}
                <li>
                  <button
                    type="button"
                    aria-label={`Ir para ${group.title} (${group.items.length})`}
                    data-severity={group.severity}
                    onclick={() => scrollListTo(groupId(group.severity))}
                    class={cn(
                      'rounded-box focus-visible:ring-ring flex h-10 w-full items-center gap-2 px-3 text-left text-sm font-semibold outline-none focus-visible:ring-2',
                      look.tone.dot,
                    )}
                  >
                    <Icon class="size-4 shrink-0" aria-hidden="true" />
                    <span class="flex-1 truncate">{group.title}</span>
                    <span class="tabular-nums">{group.items.length}</span>
                  </button>
                </li>
              {/each}
            </ul>
          </div>

          <div data-slot="notification-leave" class="order-last shrink-0 p-4 md:p-0">
            {#if hasUrgent}
              <div class="flex flex-col gap-3">
                <div class="flex flex-col gap-1.5">
                  <p class="text-on-dark flex items-baseline justify-between text-xs font-semibold">
                    <span>{isLocked ? 'Leia antes de confirmar' : 'Pode confirmar'}</span>
                    <span class="tabular-nums">{isLocked ? `${remaining} s` : 'pronto'}</span>
                  </p>
                  <div class="bg-brand-blue-800 h-1.5 overflow-hidden rounded-full" aria-hidden="true">
                    <div
                      class="bg-on-dark h-full rounded-full transition-[width] duration-1000 ease-linear"
                      style:width={`${((URGENT_READ_SECONDS - remaining) / URGENT_READ_SECONDS) * 100}%`}
                    ></div>
                  </div>
                </div>
                <!-- O pedido de quem tentou sair sem confirmar: à vista e anunciado pelo leitor de tela. -->
                <p role="status" class={cn('text-on-dark text-center text-sm font-semibold', !isAsking && 'sr-only')}>
                  {isAsking ? ask : ''}
                </p>
                <ActionButton
                  data={{ label: 'Li e entendi' }}
                  ui={{ variant: 'danger', size: 'lg', className: 'w-full' }}
                  state={{ isDisabled: isLocked }}
                  actions={{ onClick: finish }}
                />
              </div>
            {:else}
              <ActionButton data={{ label: 'Li todas' }} ui={{ size: 'lg', className: 'w-full' }} actions={{ onClick: finish }} />
            {/if}
          </div>
        </aside>

        <div class="bg-brand-blue-800 md:rounded-l-surface relative min-h-0 flex-1 overflow-y-auto px-4 pb-4 md:px-6">
          {#each groups as group (group.severity)}
            {@const isUrgent = group.severity === 'urgent'}
            {@const GroupIcon = notificationLook(group.severity).icon}
            <section id={groupId(group.severity)} aria-label={group.title}>
              <h3 class="bg-brand-blue-800 sticky top-0 z-10 flex items-center gap-2 pt-5 pb-2 text-sm font-semibold">
                <span
                  class={cn(
                    'rounded-chip inline-flex items-center gap-1.5 px-2.5 py-1',
                    isUrgent ? 'bg-hue-red text-on-hue' : 'text-on-dark',
                  )}
                >
                  <GroupIcon class="size-3.5" aria-hidden="true" />
                  {group.title} ({group.items.length})
                </span>
              </h3>
              <ul class="flex flex-col gap-2">
                {#each group.items as item (item.id)}
                  <!-- `overflow-hidden`: o hover da linha fica dentro do canto arredondado. -->
                  <li class="rounded-box bg-card text-foreground overflow-hidden">
                    <NotificationCard
                      data={{ notification: isUrgent ? { ...item, action: null } : item }}
                      ui={{ className: 'focus-visible:ring-inset' }}
                      actions={isUrgent ? undefined : { onOpen: actions.onOpen }}
                    />
                  </li>
                {/each}
              </ul>
            </section>
          {/each}
        </div>
      </div>
    </DialogContent>
  </Dialog>
{/if}
