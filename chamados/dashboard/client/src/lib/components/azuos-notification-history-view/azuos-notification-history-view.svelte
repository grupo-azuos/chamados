<!--
  @component
  O HISTÓRICO DE NOTIFICAÇÕES — uma seção da ficha do perfil com as mais recentes e o "Ver todas",
  que abre um DIÁLOGO por cima: os filtros em cima e a lista paginada embaixo. O resumo fica igual
  atrás dele. Clicar numa notificação abre a tela do assunto e marca como lida. É o do Paralegal,
  em Svelte, e mora em `lib/components` porque os dois perfis o usam: o do painel e o da Central.

  - `data`: as mais recentes, a página da lista inteira, os filtros e a paginação.
  - `state`: carregando (resumo e lista), buscando, o erro, se há filtro e se o diálogo está aberto.
  - `actions`: abrir e fechar a lista inteira, filtrar, limpar, trocar de página, abrir uma e
    marcar todas como lidas.
-->
<script lang="ts" module>
  import {
    NOTIFICATION_SEVERITIES,
    NOTIFICATION_TOPIC_KEYS,
    NOTIFICATION_TOPICS,
    type Notification,
    type NotificationQuery,
    type NotificationSeverity,
    type NotificationTopic,
  } from '@template/shared/schemas/notification.schema';

  import { notificationLook } from '$lib/utils/notification-style.util';

  /** O recorte da lista inteira: o mesmo do `GET /notifications`, sem a página. */
  export type NotificationFilters = Pick<
    NotificationQuery,
    'status' | 'severity' | 'topic' | 'search' | 'from' | 'to'
  >;

  export type AzuosNotificationHistoryViewProps = {
    data: {
      recent: { items: Notification[]; total: number };
      items: Notification[];
      filters: NotificationFilters;
      pagination: { page: number; pageSize: number; total: number };
    };
    state: {
      isRecentLoading: boolean;
      isLoading: boolean;
      isFetching: boolean;
      error: string | null;
      hasFilters: boolean;
      isExpanded: boolean;
    };
    actions: {
      onExpand: () => void;
      onCollapse: () => void;
      onFiltersChange: (patch: Partial<NotificationFilters>) => void;
      onClearFilters: () => void;
      onPageChange: (page: number) => void;
      onOpen: (notification: Notification) => void;
      onMarkAllRead: () => void;
    };
  };

  export const STATUS_OPTIONS = [
    { value: 'all', label: 'Todas' },
    { value: 'unread', label: 'Não lidas' },
    { value: 'read', label: 'Lidas' },
  ];

  export const SEVERITY_OPTIONS = [
    { value: '', label: 'Todos os níveis' },
    ...NOTIFICATION_SEVERITIES.map((severity) => ({
      value: severity,
      label: notificationLook(severity).label,
      icon: notificationLook(severity).icon,
    })),
  ];

  export const TOPIC_OPTIONS = [
    { value: '', label: 'Todos os assuntos' },
    ...NOTIFICATION_TOPIC_KEYS.map((topic) => ({ value: topic, label: NOTIFICATION_TOPICS[topic].label })),
  ];
</script>

<script lang="ts">
  import Bell from '@lucide/svelte/icons/bell';
  import CheckCheck from '@lucide/svelte/icons/check-check';
  import Maximize2 from '@lucide/svelte/icons/maximize-2';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ClearFiltersButton from '$lib/components/azuos-clear-filters-button/azuos-clear-filters-button.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DateRangeField from '$lib/components/azuos-date-range-field/azuos-date-range-field.svelte';
  import { Dialog, DialogContent, DialogDescription, DialogTitle } from '$lib/components/azuos-dialog/azuos-dialog';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import FilterField from '$lib/components/azuos-filter-field/azuos-filter-field.svelte';
  import NotificationCard from '$lib/components/azuos-notification-card/azuos-notification-card.svelte';
  import PaginationBar from '$lib/components/azuos-pagination-bar/azuos-pagination-bar.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import SelectField from '$lib/components/azuos-select-field/azuos-select-field.svelte';
  import TextField from '$lib/components/azuos-text-field/azuos-text-field.svelte';

  /* `state` (o prop) precisa de outro nome aqui dentro: ver `azuos-notification-bell`. */
  let { data, state: viewState, actions }: AzuosNotificationHistoryViewProps = $props();

  const filters = $derived(data.filters);
</script>

{#snippet list(items: Notification[], isLoading: boolean, error: string | null, hasFilters: boolean)}
  {#if error}
    <ErrorState data={{ title: 'Não consegui ler o histórico', message: error }} />
  {:else if isLoading}
    <p class="text-muted-foreground text-sm">Carregando o histórico…</p>
  {:else if items.length === 0}
    <EmptyState
      data={{
        title: hasFilters ? 'Nenhuma notificação neste recorte' : 'Nenhuma notificação ainda',
        description: hasFilters ? 'Tente tirar algum filtro.' : 'O que o sistema avisar a você fica guardado aqui.',
      }}
      ui={{ icon: Bell }}
    />
  {:else}
    <ul class="divide-border/60 divide-y">
      {#each items as item (item.id)}
        <li><NotificationCard data={{ notification: item }} actions={{ onOpen: actions.onOpen }} /></li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#snippet recentBody()}
  <div class="flex flex-col gap-3 pb-1">
    {@render list(data.recent.items, viewState.isRecentLoading, null, false)}
    <!-- Sempre à vista: é aqui que se chega às lidas e aos filtros, e não só pelo sininho. -->
    <ActionButton
      data={{ label: `Ver todas (${data.recent.total})` }}
      ui={{ variant: 'secondary', icon: Maximize2, className: 'self-start' }}
      actions={{ onClick: actions.onExpand }}
    />
  </div>
{/snippet}

<ContentCard
  data={{ label: 'Notificações', title: 'Notificações', meta: 'As mais recentes.' }}
  ui={{ icon: Bell, iconTone: 'blue', slot: 'notification-history' }}
  body={recentBody}
/>

<Dialog
  bind:open={() => viewState.isExpanded, (open: boolean) => (open ? actions.onExpand() : actions.onCollapse())}
>
  <!-- ALTURA FIXA, e não máxima: com `max-h` o diálogo encolhia a cada filtro que esvaziava a lista
       e crescia de novo ao limpar — a janela pulava debaixo do mouse. Quem rola é a lista. -->
  <DialogContent class="flex h-[min(44rem,90dvh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-[min(94vw,64rem)] sm:p-0">
    <div class="flex min-h-0 flex-1 flex-col">
      <header class="border-border flex flex-wrap items-center justify-between gap-3 border-b px-6 py-4 pr-14">
        <span class="min-w-0">
          <DialogTitle>Todas as notificações</DialogTitle>
          <DialogDescription>Tudo o que o sistema avisou a você.</DialogDescription>
        </span>
        <ActionButton
          data={{ label: 'Marcar todas como lidas' }}
          ui={{ variant: 'secondary', size: 'sm', icon: CheckCheck }}
          actions={{ onClick: actions.onMarkAllRead }}
        />
      </header>

      <div class="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-6 py-4">
        <div class="flex flex-wrap items-end gap-3">
          <FilterField data={{ label: 'Situação' }}>
            <SegmentedControl
              data={{ value: filters.status, options: STATUS_OPTIONS }}
              ui={{ ariaLabel: 'Situação da notificação' }}
              actions={{ onChange: (status) => actions.onFiltersChange({ status: status as NotificationFilters['status'] }) }}
            />
          </FilterField>
          <FilterField data={{ label: 'Nível' }}>
            <SelectField
              data={{ value: filters.severity ?? '', options: SEVERITY_OPTIONS }}
              ui={{ ariaLabel: 'Nível' }}
              actions={{
                onChange: (value) =>
                  actions.onFiltersChange({ severity: (value || undefined) as NotificationSeverity | undefined }),
              }}
            />
          </FilterField>
          <FilterField data={{ label: 'Assunto' }}>
            <SelectField
              data={{ value: filters.topic ?? '', options: TOPIC_OPTIONS }}
              ui={{ ariaLabel: 'Assunto' }}
              actions={{
                onChange: (value) =>
                  actions.onFiltersChange({ topic: (value || undefined) as NotificationTopic | undefined }),
              }}
            />
          </FilterField>
          <TextField
            data={{ label: 'Buscar', name: 'notificationSearch', value: filters.search ?? '', placeholder: 'Título ou texto' }}
            ui={{ className: 'min-w-56 flex-1' }}
            actions={{ onChange: (value) => actions.onFiltersChange({ search: value || undefined }) }}
          />
          <DateRangeField
            data={{
              label: 'Período',
              name: 'notificationPeriod',
              value: { from: filters.from ?? null, to: filters.to ?? null },
            }}
            actions={{
              onChange: (range) => actions.onFiltersChange({ from: range.from ?? undefined, to: range.to ?? undefined }),
            }}
          />
          <ClearFiltersButton state={{ hasFilter: viewState.hasFilters }} actions={{ onClear: actions.onClearFilters }} />
        </div>

        {@render list(data.items, viewState.isLoading, viewState.error, viewState.hasFilters)}
      </div>

      <!-- Sem lista (falha ou nada no recorte) não há página para trocar. -->
      {#if !viewState.error && data.items.length > 0}
        <div class="border-border border-t px-6 py-3">
          <PaginationBar
            data={{ ...data.pagination, noun: ['notificação', 'notificações'], gender: 'feminine' }}
            state={{ isLoading: viewState.isFetching }}
            actions={{ onPageChange: actions.onPageChange }}
          />
        </div>
      {/if}
    </div>
  </DialogContent>
</Dialog>
