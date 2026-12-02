<!--
  @component
  O HISTÓRICO de um módulo — a linha do tempo de quem cadastrou, alterou, arquivou ou devolveu o
  quê, e quando, com o que mudou campo a campo. A mesma tela nos três módulos: só muda o módulo,
  e cada um vê só o que é dele.

  Função pura de props (CONTRIBUTING §3): não busca nada. Por isso abre no Storybook carregando,
  vazia, filtrada e em erro.

  O molde é o de toda tela: cabeçalho → barra de ferramentas (busca → filtros → de quem) →
  conteúdo → paginação. Cada linha é uma etapa do `AzuosTimeline`, com o ícone cheio no tom do
  que a ação fez e o rosto de quem fez (com a foto) — o selo diz o tipo em palavras, para a cor
  não falar sozinha.

  - `data`: o módulo, as linhas, o filtro e a página.
  - `state`: carregando, buscando e o erro.
  - `actions`: mudar e limpar o filtro, trocar de página e tentar de novo.
-->
<script lang="ts" module>
  import { type RoleContext } from '@template/shared/domain/role-context.util';
  import {
    HISTORY_KIND_LABELS,
    HISTORY_KINDS,
    historyTargetLabel,
    HISTORY_SEARCH_PLACEHOLDER,
    historyTargetsOf,
    historyFieldLabel,
    type HistoryEntry,
    type HistoryKind,
  } from '@template/shared/schemas/history.schema';

  import { type HistoryFilter } from '$lib/hooks/use-history/use-history.svelte';

  export type AzuosHistoryViewProps = {
    data: {
      module: RoleContext;
      entries: HistoryEntry[];
      filter: HistoryFilter;
      page: number;
      pageSize: number;
      total: number;
    };
    state: { isLoading: boolean; isFetching: boolean; error: string | null };
    actions: {
      onFilterChange: (patch: Partial<HistoryFilter>) => void;
      onClearFilters: () => void;
      onPageChange: (page: number) => void;
      onRetry: () => void;
    };
  };

  export const WHO_OPTIONS = [
    { value: 'all', label: 'De todos' },
    { value: 'mine', label: 'O que eu fiz' },
  ];

  export const KIND_OPTIONS = [
    { value: '', label: 'Todas as ações' },
    ...HISTORY_KINDS.map((kind) => ({ value: kind, label: HISTORY_KIND_LABELS[kind] })),
  ];

  /** Os tipos de registro DESTE módulo, em ordem alfabética — com mais de dez, o campo tem busca. */
  export function targetOptionsOf(module: RoleContext): { value: string; label: string }[] {
    const options = historyTargetsOf(module)
      .map((type) => ({ value: type, label: historyTargetLabel(type) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));

    return [{ value: '', label: 'Todos os tipos' }, ...options];
  }

  /** O tom do ícone e do selo pelo que a ação fez: criar, alterar, tirar ou devolver. */
  export const KIND_TONES: Record<HistoryKind, 'brand' | 'neutral' | 'danger' | 'success'> = {
    created: 'brand',
    updated: 'neutral',
    archived: 'danger',
    restored: 'success',
  };

  export function hasHistoryFilter(filter: HistoryFilter): boolean {
    return (
      filter.who !== 'all' ||
      Boolean(filter.targetType || filter.kind || filter.search.trim() || filter.from || filter.to)
    );
  }

  /** "Alterou · Manutenção CH-12": o que foi feito e em quê, com o nome que a pessoa viu. */
  export function entryTitleOf(entry: HistoryEntry): string {
    const target = historyTargetLabel(entry.target.type);
    const name = entry.target.label ?? (entry.target.id ? `nº ${entry.target.id}` : null);

    return [HISTORY_KIND_LABELS[entry.kind], name ? `${target} ${name}` : target].join(' · ');
  }

  /** "02/10/2026 às 23:30" — sem os segundos, que ninguém lê numa linha do tempo. */
  export function formatHistoryDateTime(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    const day = date.toLocaleDateString('pt-BR');
    const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

    return `${day} às ${time}`;
  }

  /** "Situação: — → Resolvido" — uma linha por campo que mudou. */
  export function changeLineOf(change: HistoryEntry['changes'][number]): string {
    return `${historyFieldLabel(change.field)}: ${change.from ?? '—'} → ${change.to ?? '—'}`;
  }
</script>

<script lang="ts">
  import History from '@lucide/svelte/icons/history';
  import SearchX from '@lucide/svelte/icons/search-x';

  import FilterPanel, {
    type FilterPanelField,
  } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import DateRangeField from '$lib/components/azuos-date-range-field/azuos-date-range-field.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import PaginationBar from '$lib/components/azuos-pagination-bar/azuos-pagination-bar.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import SegmentedControl from '$lib/components/azuos-segmented-control/azuos-segmented-control.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, state, actions }: AzuosHistoryViewProps = $props();

  const DOT_TONES = { created: 'bg-primary', updated: 'bg-muted-foreground', archived: 'bg-destructive', restored: 'bg-success' };

  const panelFields = $derived<FilterPanelField[]>([
    {
      key: 'targetType',
      label: 'Tipo',
      control: 'select',
      ariaLabel: 'Tipo de registro',
      allLabel: 'Todos os tipos',
      value: data.filter.targetType,
      options: targetOptionsOf(data.module).slice(1),
      searchPlaceholder: 'Buscar tipo…',
    },
    {
      key: 'kind',
      label: 'Ação',
      control: 'select',
      ariaLabel: 'Ação',
      allLabel: 'Todas as ações',
      value: data.filter.kind,
      options: KIND_OPTIONS.slice(1),
    },
  ]);
  const hasFilter = $derived(hasHistoryFilter(data.filter));
</script>

<div class="flex w-full flex-col gap-5">
  <PageHeader
    data={{
      title: 'Histórico',
      description: 'Quem mudou o quê e quando neste módulo — com o que mudou, campo a campo.',
    }}
    ui={{ icon: History }}
  />

  <!-- A mesma barra e o painel flutuante das filas de chamados; o período fica à vista. -->
  <FilterPanel
    data={{
      search: { value: data.filter.search, placeholder: HISTORY_SEARCH_PLACEHOLDER },
      fields: panelFields,
      activeCount: [data.filter.targetType, data.filter.kind].filter(Boolean).length,
      canClear: hasFilter,
    }}
    ui={{ ariaLabel: 'Filtros do histórico', layout: 'popover' }}
    actions={{
      onSearchChange: (search) => actions.onFilterChange({ search }),
      onFieldChange: (key, value) => actions.onFilterChange(
        key === 'targetType' ? { targetType: value } : { kind: value as HistoryKind | '' },
      ),
      onClearFilters: actions.onClearFilters,
      onClearPanel: () => actions.onFilterChange({ targetType: '', kind: '' }),
    }}
  >
    {#snippet primaryField()}
      <DateRangeField
        data={{ label: 'Período', name: 'historyPeriod', value: { from: data.filter.from, to: data.filter.to } }}
        ui={{ placeholder: 'Qualquer dia' }}
        actions={{ onChange: (range) => actions.onFilterChange({ from: range.from, to: range.to }) }}
      />
    {/snippet}
    {#snippet toggles()}
      <SegmentedControl
        data={{ value: data.filter.who, options: WHO_OPTIONS }}
        ui={{ ariaLabel: 'De quem' }}
        actions={{ onChange: (who) => actions.onFilterChange({ who: who as HistoryFilter['who'] }) }}
      />
    {/snippet}
  </FilterPanel>

  <!-- Estados na frente, conteúdo por último e sem aninhamento (CONTRIBUTING §2). -->
  {#if state.error}
    <ErrorState
      data={{ title: 'O histórico não carregou', message: state.error }}
      state={{ isRetrying: state.isFetching }}
      actions={{ onRetry: actions.onRetry }}
    />
  {:else if state.isLoading}
    <!-- O esqueleto tem a forma da linha do tempo: ícone, título e a linha de quem fez. -->
    <div class="flex flex-col gap-6" aria-busy="true" aria-label="Carregando o histórico">
      {#each [0, 1, 2, 3] as index (index)}
        <div class="flex gap-4">
          <Skeleton class="size-8 shrink-0 rounded-full" />
          <div class="flex flex-1 flex-col gap-2">
            <Skeleton class="h-4 w-1/3" />
            <Skeleton class="h-3 w-1/2" />
          </div>
        </div>
      {/each}
    </div>
  {:else if data.entries.length === 0}
    <EmptyState
      data={
        hasFilter
          ? { title: 'Nada no histórico com estes filtros', description: 'Tente outro período ou limpe os filtros.' }
          : { title: 'Nada no histórico ainda', description: 'Toda mudança feita neste módulo aparece aqui.' }
      }
      ui={{ icon: hasFilter ? SearchX : History }}
    />
  {:else}
    <section aria-label="Linha do tempo do histórico">
      <ol class="flex min-w-0 flex-col">
        {#each data.entries as entry, index (entry.id)}
          <li class="flex min-w-0 gap-4">
            <div class="flex w-3 shrink-0 flex-col items-center" aria-hidden="true">
              <span class={cn('h-0.5 w-px', index === 0 ? 'bg-transparent' : 'bg-border')}></span>
              <span class={cn('my-1 size-3 shrink-0 rounded-full', DOT_TONES[entry.kind])}></span>
              {#if index < data.entries.length - 1}<span class="bg-border w-px flex-1"></span>{/if}
            </div>
            <div class={cn('flex min-w-0 flex-1 flex-col gap-2', index < data.entries.length - 1 && 'pb-6')}>
            <div class="flex min-h-6 min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <StatusBadge data={{ label: entryTitleOf(entry) }} ui={{ tone: KIND_TONES[entry.kind], size: 'sm' }} />
              <PersonAvatar name={entry.actor.name ?? 'Sistema'} personId={entry.actor.id} ui={{ size: 'sm' }} />
              <span class="text-foreground text-sm font-medium">{entry.actor.name ?? 'Sistema'}</span>
              <time class="text-muted-foreground ml-auto text-xs leading-6 tabular-nums" datetime={entry.occurredAt}>
                {formatHistoryDateTime(entry.occurredAt)}
              </time>
            </div>
            {#if entry.changes.length > 0}
              <ul class="rounded-box bg-muted text-foreground flex min-w-0 flex-col gap-1 px-3.5 py-2.5 text-sm [overflow-wrap:anywhere]">
                {#each entry.changes as change, changeIndex (`${change.field}-${changeIndex}`)}
                  <li class="flex min-w-0 flex-wrap items-center gap-1.5">
                    <span>{historyFieldLabel(change.field)}:</span>
                    {@render changeValue(change.from, change.fromPeople)}
                    <span aria-label="para">→</span>
                    {@render changeValue(change.to, change.toPeople)}
                  </li>
                {/each}
              </ul>
            {/if}
            </div>
          </li>
        {/each}
      </ol>
    </section>
  {/if}

  {#if data.total > 0}
    <PaginationBar
      data={{ page: data.page, pageSize: data.pageSize, total: data.total, noun: ['registro', 'registros'] }}
      state={{ isLoading: state.isFetching }}
      actions={{ onPageChange: actions.onPageChange }}
    />
  {/if}
</div>

{#snippet changeValue(value: string | null, people: { id: string; name: string }[] | undefined)}
  {#if people?.length}
    {#each people as person (person.id)}
      <span class="inline-flex items-center gap-1">
        <PersonAvatar name={person.name} personId={person.id} ui={{ size: 'sm' }} />
        {person.name}
      </span>
    {/each}
  {:else}
    <span>{value ?? '—'}</span>
  {/if}
{/snippet}
