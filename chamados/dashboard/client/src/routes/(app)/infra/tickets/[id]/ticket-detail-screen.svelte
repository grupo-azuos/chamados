<script lang="ts">
  import ArchivedList from '$lib/components/azuos-archived-list/azuos-archived-list.svelte';
  import { useTicketRemovedModel } from '$lib/hooks/use-archived-items/use-archived-items.svelte';
  import Ticket from '@lucide/svelte/icons/ticket';


  import BackButton from '$lib/components/azuos-back-button/azuos-back-button.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import { useBackTarget } from '$lib/hooks/use-navigation-stack/use-navigation-stack.svelte';
  import { useTicketDetailModel } from '$lib/hooks/use-ticket-detail/use-ticket-detail.svelte';
  import TicketDetailView from '$lib/components/azuos-ticket-detail-view/azuos-ticket-detail-view.svelte';
  import WhatsappNoticeList from '$lib/components/azuos-whatsapp-notice-list/azuos-whatsapp-notice-list.svelte';
  import TicketDataFormSlot from './ticket-data-form-slot.svelte';
  import TicketDisposalsSlot from './ticket-disposals-slot.svelte';
  import TicketHistoryFormSlot from './ticket-history-form-slot.svelte';

  /**
   * A rota só compõe: chama o model e entrega para a view (CONTRIBUTING §3).
   *
   * A ficha é uma ROTA, e não um diálogo sobre a fila, porque o chamado tem endereço próprio:
   * dá para colar `/infra/tickets/7` numa conversa e dizer "é deste que estou falando".
   */
  let { id, onBack, isEmbedded = false }: {
    id: number;
    /** O voltar de quem embrulha a ficha (o diálogo da Rastreabilidade fecha); sem ele, o caminho da pessoa. */
    onBack?: () => void;
    /** Dentro de outra tela: o título da aba é dela, e o voltar diz para onde volta. */
    isEmbedded?: boolean;
  } = $props();

  // svelte-ignore state_referenced_locally
  const detail = useTicketDetailModel(id);
  // svelte-ignore state_referenced_locally
  const removed = useTicketRemovedModel(id);

  /* O voltar leva à tela de onde a pessoa veio (a ficha da máquina, o painel), e sem caminho
     à fila do módulo. */
  const back = useBackTarget({ to: '/infra/tickets', destination: 'os chamados' });
  const goBack = $derived(onBack ?? back.onBack);
</script>

<svelte:head>
  {#if !isEmbedded}
    <title>{detail.data.ticket ? `Chamado ${detail.data.ticket.protocol}` : 'Chamado'}</title>
  {/if}
</svelte:head>

<!-- Estados na frente, conteúdo por último e sem aninhamento (CONTRIBUTING §2). -->
{#if detail.state.isMissing}
  <div class="flex w-full flex-col py-10">
    <EmptyState
      data={{
        title: 'Não encontrei este chamado',
        description: 'Confira o número do protocolo, ou volte à fila para procurar por ele.',
      }}
      ui={{ icon: Ticket }}
    >
      <BackButton data={{ destination: back.destination }} actions={{ onClick: goBack }} />
    </EmptyState>
  </div>
{:else if detail.state.error}
  <div class="flex w-full flex-col py-10">
    <ErrorState
      data={{ title: 'Não consegui abrir este chamado', message: detail.state.error }}
      actions={{ onRetry: detail.actions.onRetry }}
    />
  </div>
{:else if detail.state.isLoading || !detail.data.ticket}
  <!-- O esqueleto tem a forma da ficha: o título, a faixa de selos e os blocos. -->
  <div class="flex w-full flex-col gap-5" aria-busy="true" aria-label="Carregando o chamado">
    <Skeleton class="h-8 w-1/3" />
    <Skeleton class="h-6 w-1/2" />
    <Skeleton class="rounded-surface h-48 w-full" />
    <Skeleton class="rounded-surface h-32 w-full" />
  </div>
{:else}
  {@const ticket = detail.data.ticket}
  <TicketDetailView
    data={{
      ticket,
      histories: detail.data.histories,
      attachments: detail.data.attachments,
      whatsAppLink: detail.data.whatsAppLink,
      backDestination: isEmbedded ? 'a rastreabilidade' : back.destination,
    }}
    state={detail.state}
    actions={{ ...detail.actions, onBack: goBack }}
  >
    {#snippet historyForm()}
      <!-- `{#key}` pelo ESTÁGIO: os tipos de histórico que cabem mudam com ele, e o formulário
           precisa nascer de novo com as opções certas (num chamado encerrado, só a reabertura). -->
      {#key `${ticket.id}:${ticket.status}`}
        <TicketHistoryFormSlot {ticket} />
      {/key}
    {/snippet}

    {#snippet dataForm()}
      <!-- `{#key}` só pelo id: salvar os dados não pode remontar o formulário e apagar o que
           a pessoa ainda está digitando no campo ao lado. -->
      {#key ticket.id}
        <TicketDataFormSlot {ticket} />
      {/key}
    {/snippet}

    {#snippet notices()}
      <WhatsappNoticeList
        data={{ notices: detail.data.notices }}
        state={{
          retryingId: detail.state.retryingNoticeId,
          error: detail.state.noticeError,
        }}
        actions={{ onRetry: detail.actions.onRetryNotice }}
      />
    {/snippet}
  </TicketDetailView>

  {#if ticket.area === 'infra'}
    {#key ticket.id}
      <TicketDisposalsSlot {ticket} />
    {/key}
  {/if}

  <!-- O que saiu do chamado (anexo, máquina, pessoa, item, vínculo, área) fica aqui, com o "Desfazer". -->
  <ArchivedList
    data={removed.data}
    ui={{ className: 'mt-6' }}
    state={removed.state}
    actions={removed.actions}
  />
{/if}
