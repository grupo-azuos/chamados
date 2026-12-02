<!--
  @component
  OS ORÇAMENTOS DA MANUTENÇÃO: o que foi cotado com empresas de fora, guardado num lugar só — na
  TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`).

  Não é uma sugestão de valores: é a gaveta dos orçamentos que já existem — o conserto, o móvel, o
  serviço — com o documento que a empresa mandou e o que foi decidido.

  - Cards principais: Pendentes, Aprovados, Recusados (a situação, que era o filtro à vista) e Sem
    documento.
  - Outros indicadores: Orçados no mês e Com observação.
  - Barra: a busca avançada, o TIPO em destaque e o "Filtros" com a empresa, quem mexeu (com a foto)
    e quando foi orçado. Logo abaixo, quantos são e quanto somam os que passaram nos recortes.
  - Lista: cards (padrão, paginados; o card inteiro abre a correção; o documento com abrir e
    baixar) ou a tabela (rola; a linha inteira abre a correção; ações no menu da coluna presa à
    direita). Excluir pergunta antes; o orçamento vai para "Removidos", onde dá para desfazer.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import {
    formatCents,
    quoteKindLabel,
    quoteKindOptions,
    quoteStatusLabel,
    quoteStatusTone,
  } from '@template/shared/domain/maintenance-quote.util';
  import { type MaintenanceQuote } from '@template/shared/schemas/maintenance-quote.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type MaintenanceQuoteListView } from '$lib/hooks/use-maintenance-quote-list/use-maintenance-quote-list.svelte';
  import { quoteAuthorOf } from '$lib/hooks/use-maintenance-quote-list/quote-data-view.util';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosQuoteListViewProps = {
    data: {
      quotes: MaintenanceQuote[];
      visibleQuotes: MaintenanceQuote[];
      amountCents: number;
      suppliers: string[];
      authors: { id: string; name: string; photo: null }[];
      view: MaintenanceQuoteListView;
      deleting: MaintenanceQuote | null;
    };
    state: DataViewListState & {
      isDeleting?: boolean;
      error: string | null;
      deleteError?: string | null;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onRegister: () => void;
      onEdit: (quote: MaintenanceQuote) => void;
      onAskDelete: (quote: MaintenanceQuote) => void;
      onCancelDelete: () => void;
      onConfirmDelete: () => void;
    };
  };

  /** O tipo, à vista ao lado da busca. */
  export function quoteFeaturedField(value: string): FilterPanelField {
    return {
      key: 'kind',
      label: 'Tipo',
      control: 'select',
      ariaLabel: 'Filtrar por tipo',
      allLabel: 'Todos os tipos',
      value,
      options: quoteKindOptions(),
    };
  }

  /** O painel "Todos os filtros": a empresa, quem mexeu por último (com a foto) e quando. */
  export function quotePanelFields(
    values: Record<string, string>,
    suppliers: string[],
    authors: { id: string; name: string; photo: null }[],
  ): FilterPanelField[] {
    return [
      {
        key: 'supplier',
        label: 'Empresa',
        control: 'select',
        ariaLabel: 'Filtrar por empresa',
        allLabel: 'Todas as empresas',
        value: values.supplier ?? '',
        options: suppliers.map((supplier) => ({ value: supplier, label: supplier })),
        searchPlaceholder: 'Buscar empresa…',
      },
      {
        key: 'author',
        label: 'Atualizado por',
        control: 'person',
        ariaLabel: 'Filtrar por quem atualizou',
        allLabel: 'Qualquer pessoa',
        value: values.author ?? '',
        options: [],
        people: authors,
      },
      {
        key: 'quotedIn',
        label: 'Orçado em',
        control: 'select',
        ariaLabel: 'Filtrar por data do orçamento',
        allLabel: 'Qualquer data',
        value: values.quotedIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }

  /** "3 orçamentos · R$ 7.680,00": quantos são e quanto somam os que passaram nos recortes. */
  export function quoteSummaryOf(count: number, amountCents: number): string {
    return `${count} ${count === 1 ? 'orçamento' : 'orçamentos'} · ${formatCents(amountCents)}`;
  }

  function documentNameOf(quote: MaintenanceQuote): string {
    return quote.attachmentName ?? 'Documento do orçamento';
  }
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import CircleX from '@lucide/svelte/icons/circle-x';
  import FileText from '@lucide/svelte/icons/file-text';
  import FileX from '@lucide/svelte/icons/file-x';
  import Hourglass from '@lucide/svelte/icons/hourglass';
  import MessageSquareText from '@lucide/svelte/icons/message-square-text';
  import Paperclip from '@lucide/svelte/icons/paperclip';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import FileLinks from '$lib/components/azuos-file-links/azuos-file-links.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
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
  import { formatDate, formatDay } from '$lib/utils/format-date';

  let { data, state: listState, actions }: AzuosQuoteListViewProps = $props();

  function authorDisplayNameOf(quote: MaintenanceQuote): string {
    const raw = quoteAuthorOf(quote);
    return personDisplayNameOf({ email: raw.includes('@') ? raw : null, name: raw });
  }

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'pending', label: 'Pendentes', value: view.cardCounts.pending ?? 0, icon: Hourglass, tone: 'warning' as const },
    { key: 'approved', label: 'Aprovados', value: view.cardCounts.approved ?? 0, icon: CircleCheck, tone: 'success' as const },
    { key: 'rejected', label: 'Recusados', value: view.cardCounts.rejected ?? 0, icon: CircleX, tone: 'neutral' as const },
    { key: 'without-document', label: 'Sem documento', value: view.cardCounts['without-document'] ?? 0, icon: FileX, tone: 'danger' as const },
  ]);

  const indicators = $derived([
    { key: 'recent', label: 'Orçados no mês', count: view.indicatorCounts.recent ?? 0, tone: 'brand' as const, icon: CalendarClock },
    { key: 'with-note', label: 'Com observação', count: view.indicatorCounts['with-note'] ?? 0, tone: 'steel' as const, icon: MessageSquareText },
  ]);

  /* Editar e excluir: o mesmo menu de três pontinhos no card e na linha da tabela. */
  function menuOf(quote: MaintenanceQuote) {
    return {
      label: `Ações do orçamento de ${quote.supplier}`,
      items: [
        { id: 'edit', label: 'Editar', icon: Pencil },
        { id: 'delete', label: 'Excluir', icon: Trash2, isDestructive: true, separatorBefore: true },
      ],
    };
  }

  function selectMenu(quote: MaintenanceQuote, id: string) {
    if (id === 'delete') return actions.onAskDelete(quote);

    actions.onEdit(quote);
  }
</script>

<DataView
  data={{
    title: 'Orçamentos',
    description: 'O que foi cotado com empresas de fora: produtos, serviços e o resto.',
    noun: ['orçamento', 'orçamentos'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Empresa, o que foi orçado, observação ou quem mexeu' },
    featured: quoteFeaturedField(view.featuredValue),
    panelFields: quotePanelFields(view.panelValues, data.suppliers, data.authors),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum orçamento guardado ainda',
      description: 'Quando uma empresa mandar um orçamento, guarde aqui com o documento.',
    },
  }}
  ui={{ emptyIcon: FileText }}
  state={{
    isLoading: listState.isLoading,
    isRefetching: listState.isRefetching,
    error: listState.error,
    isEmpty: listState.isEmpty,
    isFilteredOut: listState.isFilteredOut,
    hasFilter: listState.hasFilter,
  }}
  {actions}
>
  {#snippet headerActions()}
    <ActionButton data={{ label: 'Guardar orçamento' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Guardar orçamento' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet notice()}
    {#if !listState.isLoading && !listState.error && data.quotes.length > 0}
      <p class="text-muted-foreground text-xs">{quoteSummaryOf(data.quotes.length, data.amountCents)}</p>
    {/if}
    {#if listState.isTruncated}
      <p class="text-muted-foreground text-xs">
        A lista mostra os orçamentos mais recentes. A busca também procura no servidor para achar o que falta.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleQuotes as quote (quote.id)}
      <ContentCard
        data={{
          label: `Editar o orçamento de ${quote.supplier}`,
          title: quote.supplier,
          meta: `${quoteKindLabel(quote.kind)} · ${formatDay(quote.quotedOn)}`,
          status: { label: quoteStatusLabel(quote.status), tone: quoteStatusTone(quote.status) },
          tags: quote.attachmentUrl ? [] : [{ label: 'Sem documento' }],
          metrics: [{ key: 'amount', label: 'Valor', value: formatCents(quote.amountCents), tone: 'blue' }],
          /* Quem mexeu por último, com o rosto e nome resolvido no diretório. */
          footer: {
            title: authorDisplayNameOf(quote),
            subtitle: `Atualizado em ${formatDate(quote.updatedAt ?? quote.createdAt)}`,
            person: {
              name: authorDisplayNameOf(quote),
              email: quoteAuthorOf(quote).includes('@') ? quoteAuthorOf(quote) : null,
            },
          },
          openLabel: 'Editar',
          menu: menuOf(quote),
        }}
        ui={{ icon: FileText, iconTone: quoteStatusTone(quote.status), slot: 'quote-card' }}
        actions={{ onOpen: () => actions.onEdit(quote), onMenuSelect: (id) => selectMenu(quote, id) }}
      >
        {#snippet body()}
          <p class="text-foreground line-clamp-2 text-xs">{quote.description}</p>
          {#if quote.note}
            <p class="text-muted-foreground line-clamp-2 text-xs">{quote.note}</p>
          {/if}
        {/snippet}
        {#snippet notes()}
          <!-- O documento tem as duas ações do grupo: abrir em outra aba e baixar com o nome
               original. Sobe acima do botão do card. -->
          {#if quote.attachmentUrl}
            <div class="relative z-20 flex min-w-0 flex-wrap items-center gap-2">
              <span class="text-muted-foreground inline-flex min-w-0 items-center gap-1.5 text-xs">
                <Paperclip class="size-3.5 shrink-0" aria-hidden="true" />
                <span class="truncate">{documentNameOf(quote)}</span>
              </span>
              <FileLinks
                data={{
                  fileName: quote.attachmentName ?? 'orcamento.pdf',
                  viewUrl: quote.attachmentUrl,
                  downloadUrl: quote.attachmentUrl,
                }}
              />
            </div>
          {/if}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="min-w-0" data-slot="quote-table">
      <Table class="min-w-[980px]">
        <TableHeader>
          <TableRow>
            <TableHead>Empresa</TableHead>
            <TableHead>Tipo e data</TableHead>
            <TableHead>Valor</TableHead>
            <TableHead>Situação</TableHead>
            <TableHead>Documento</TableHead>
            <TableHead>Atualizado por</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleQuotes as quote (quote.id)}
            <!-- A linha inteira abre o orçamento, como o card. -->
            <TableRow class="align-top" aria-label={`Editar o orçamento de ${quote.supplier}`} onOpen={() => actions.onEdit(quote)}>
              <TableCell>
                <span class="text-foreground block font-medium">
                  <TableText data={{ text: quote.supplier }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-muted-foreground block text-xs">
                  <TableText data={{ text: quote.description }} ui={{ className: 'max-w-72' }} />
                </span>
              </TableCell>
              <TableCell class="text-muted-foreground">
                {quoteKindLabel(quote.kind)} · {formatDay(quote.quotedOn)}
              </TableCell>
              <TableCell class="font-semibold tabular-nums whitespace-nowrap">
                {formatCents(quote.amountCents)}
              </TableCell>
              <TableCell>
                <StatusBadge data={{ label: quoteStatusLabel(quote.status) }} ui={{ tone: quoteStatusTone(quote.status), size: 'sm' }} />
              </TableCell>
              <TableCell>
                {#if quote.attachmentUrl}
                  <span class="flex min-w-0 flex-col gap-1">
                    <span class="text-muted-foreground max-w-48 truncate text-xs">{documentNameOf(quote)}</span>
                    <FileLinks
                      data={{
                        fileName: quote.attachmentName ?? 'orcamento.pdf',
                        viewUrl: quote.attachmentUrl,
                        downloadUrl: quote.attachmentUrl,
                      }}
                    />
                  </span>
                {:else}
                  <span class="text-muted-foreground text-xs">Sem documento</span>
                {/if}
              </TableCell>
              <TableCell>
                {@const authorRaw = quoteAuthorOf(quote)}
                {@const authorName = authorDisplayNameOf(quote)}
                <span class="flex items-center gap-2">
                  <PersonAvatar
                    name={authorName}
                    email={authorRaw.includes('@') ? authorRaw : null}
                    ui={{ size: 'sm' }}
                  />
                  <span class="flex min-w-0 flex-col">
                    <TableText data={{ text: authorName }} ui={{ className: 'max-w-36' }} />
                    <span class="text-muted-foreground text-xs">{formatDate(quote.updatedAt ?? quote.createdAt)}</span>
                  </span>
                </span>
              </TableCell>
              <TableActionsCell>
                <ActionMenu data={menuOf(quote)} ui={{ isIconOnly: true }} actions={{ onSelect: (id) => selectMenu(quote, id) }} />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>

<!-- Excluir arquiva, mas some da tela: pergunta antes, com a empresa na frase. -->
<ConfirmDialog
  data={{
    title: 'Excluir este orçamento?',
    description: data.deleting
      ? `O orçamento de "${data.deleting.supplier}" sai da lista, com o documento guardado. Ele fica em "Removidos", onde dá para desfazer.`
      : '',
    confirmLabel: 'Excluir orçamento',
    confirmingLabel: 'Excluindo…',
  }}
  ui={{ tone: 'danger' }}
  state={{ isOpen: data.deleting !== null, isConfirming: listState.isDeleting, error: listState.deleteError }}
  actions={{ onConfirm: actions.onConfirmDelete, onCancel: actions.onCancelDelete }}
/>
