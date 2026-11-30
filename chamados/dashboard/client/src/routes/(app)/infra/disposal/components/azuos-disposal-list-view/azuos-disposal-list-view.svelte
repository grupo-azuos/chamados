<!--
  @component
  O DESCARTE: as máquinas que saíram de uso, e o motivo de cada uma — na TELA DE DADOS do grupo
  (`AzuosDataView`, skill `ui-standards`).

  - Cards principais: Com defeito (ainda rendem peça), Lixo (não ligam mais), Saíram no mês e Sem
    motivo escrito.
  - Outros indicadores: Sem departamento e Com responsável.
  - Barra: a busca avançada, o DEPARTAMENTO em destaque e o "Filtros" com o tipo de máquina, o
    responsável (com a foto) e quando saiu.
  - Lista: cards (padrão, paginados; o card inteiro abre a ficha; "Voltar ao inventário" no menu)
    ou a tabela (rola; a linha inteira abre a ficha; ações no menu da coluna presa à direita).

  Aqui não se descarta nada — isso acontece na FICHA da máquina, que é onde a pessoa está olhando
  quando decide. Esta tela é o histórico, e a única escrita dela é desfazer, que pergunta antes e
  apaga só o motivo do descarte, com o histórico inteiro.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { COMPUTER_KINDS, computerKindLabel } from '@template/shared/domain/computer-kind.util';
  import { disposalTypeLabel, disposalTypeTone } from '@template/shared/domain/disposal.util';
  import { type Computer } from '@template/shared/schemas/computer.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { machineLabelOf } from '$lib/hooks/use-disposal-list/disposal-data-view.util';
  import { type DisposalListView } from '$lib/hooks/use-disposal-list/use-disposal-list.svelte';
  import { computerDepartmentLabel } from '$lib/utils/computer-place.util';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';


  export type AzuosDisposalListViewProps = {
    data: {
      computers: Computer[];
      visibleComputers: Computer[];
      departments: string[];
      responsibles: { id: string; name: string; photo: null }[];
      view: DisposalListView;
      restoring: Computer | null;
    };
    state: DataViewListState & {
      isRestoring?: boolean;
      error: string | null;
      actionError?: string | null;
      canRegister?: boolean;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onOpenMachine: (computer: Computer) => void;
      onAskRestore: (computer: Computer) => void;
      onCancelRestore: () => void;
      onConfirmRestore: () => void;
      onRegister?: () => void;
    };
  };

  /** O departamento, à vista ao lado da busca: os nomes vêm do RH e crescem. */
  export function disposalDepartmentField(value: string, departments: string[]): FilterPanelField {
    return {
      key: 'department',
      label: 'Departamento',
      control: 'select',
      ariaLabel: 'Filtrar por departamento',
      allLabel: 'Todos os departamentos',
      value,
      options: departments.map((department) => ({ value: department, label: department })),
      searchPlaceholder: 'Buscar departamento…',
    };
  }

  /** O painel "Todos os filtros": o tipo de máquina, o responsável (com a foto) e quando saiu. */
  export function disposalPanelFields(
    values: Record<string, string>,
    responsibles: { id: string; name: string; photo: null }[],
  ): FilterPanelField[] {
    return [
      {
        key: 'kind',
        label: 'Tipo de máquina',
        control: 'pills',
        ariaLabel: 'Filtrar por tipo de máquina',
        allLabel: 'Todas',
        value: values.kind ?? '',
        options: COMPUTER_KINDS.map((kind) => ({ value: kind, label: computerKindLabel(kind) })),
      },
      {
        key: 'responsible',
        label: 'Responsável',
        control: 'person',
        ariaLabel: 'Filtrar por responsável',
        allLabel: 'Todos os responsáveis',
        value: values.responsible ?? '',
        options: [],
        people: responsibles,
      },
      {
        key: 'disposedIn',
        label: 'Saiu em',
        control: 'select',
        ariaLabel: 'Filtrar por data do descarte',
        allLabel: 'Qualquer data',
        value: values.disposedIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }
</script>

<script lang="ts">
  import Building2 from '@lucide/svelte/icons/building-2';
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import Clock from '@lucide/svelte/icons/clock';
  import Eye from '@lucide/svelte/icons/eye';
  import FileQuestion from '@lucide/svelte/icons/file-question';
  import MonitorOff from '@lucide/svelte/icons/monitor-off';
  import Recycle from '@lucide/svelte/icons/recycle';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import UserCheck from '@lucide/svelte/icons/user-check';
  import Wrench from '@lucide/svelte/icons/wrench';
  import Plus from '@lucide/svelte/icons/plus';
  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';

  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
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
  import { formatDate } from '$lib/utils/format-date';

  let { data, state: viewState, actions }: AzuosDisposalListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'defect', label: 'Com defeito', value: view.cardCounts.defect ?? 0, hint: 'ainda rendem peça ou conserto', icon: Wrench, tone: 'warning' as const },
    { key: 'scrap', label: 'Lixo', value: view.cardCounts.scrap ?? 0, hint: 'não ligam mais', icon: Recycle, tone: 'neutral' as const },
    { key: 'month', label: 'Saíram no mês', value: view.cardCounts.month ?? 0, icon: CalendarClock, tone: 'brand' as const },
    { key: 'without-reason', label: 'Sem motivo escrito', value: view.cardCounts['without-reason'] ?? 0, icon: FileQuestion, tone: 'danger' as const },
  ]);

  const indicators = $derived([
    { key: 'without-department', label: 'Sem departamento', count: view.indicatorCounts['without-department'] ?? 0, tone: 'slate' as const, icon: Building2 },
    { key: 'with-responsible', label: 'Com responsável', count: view.indicatorCounts['with-responsible'] ?? 0, tone: 'green' as const, icon: UserCheck },
  ]);
</script>

<DataView
  data={{
    title: 'Descarte',
    description: 'As máquinas que saíram de uso, e o motivo de cada uma.',
    noun: ['máquina', 'máquinas'],
    gender: 'feminine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome da máquina, apelido, responsável ou motivo' },
    featured: disposalDepartmentField(view.featuredValue, data.departments),
    panelFields: disposalPanelFields(view.panelValues, data.responsibles),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhuma máquina descartada',
      description:
        'Quando um computador sair de uso, descarte ele pela ficha dele, no Inventário — com o motivo. Ele aparece aqui, sem perder o histórico.',
    },
  }}
  ui={{ emptyIcon: Trash2 }}
  state={{
    isLoading: viewState.isLoading,
    isRefetching: viewState.isRefetching,
    error: viewState.error,
    isEmpty: viewState.isEmpty,
    isFilteredOut: viewState.isFilteredOut,
    hasFilter: viewState.hasFilter,
  }}
  {actions}
>
  {#snippet headerActions()}
    {#if viewState.canRegister}
      <ActionButton data={{ label: 'Cadastrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
    {/if}
  {/snippet}
  {#snippet emptyAction()}
    {#if viewState.canRegister}
      <ActionButton data={{ label: 'Cadastrar descarte' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
    {/if}
  {/snippet}
  {#snippet notice()}
    <!-- A falha de uma AÇÃO fica na tela, em vermelho, até resolver (CONTRIBUTING §15). -->
    {#if viewState.actionError}
      <ErrorState data={{ title: 'Não consegui devolver ao inventário', message: viewState.actionError }} />
    {/if}
    {#if viewState.isTruncated}
      <p class="text-ink-500 text-xs">
        A lista mostra as primeiras máquinas. A busca também procura no servidor para achar o que falta.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleComputers as computer (computer.id)}
      <!-- O cartão de registro do sistema: o card inteiro abre a ficha; "Voltar ao inventário"
           mora no menu, e pergunta antes. -->
      <ContentCard
        data={{
          label: `Ver ficha de ${machineLabelOf(computer)}`,
          title: machineLabelOf(computer),
          code: computer.hardware?.hostname || computer.name,
          meta: computer.departmentId ? computerDepartmentLabel(computer) : null,
          status: computer.disposalType
            ? { label: disposalTypeLabel(computer.disposalType), tone: disposalTypeTone(computer.disposalType) }
            : { label: 'Fora de uso', tone: 'neutral' },
          footer: { title: `Saiu em ${formatDate(computer.disposedAt)}` },
          openLabel: 'Ver ficha',
          menu: {
            label: `Ações de ${machineLabelOf(computer)}`,
            items: [{ id: 'restore', label: 'Voltar ao inventário', icon: Undo2 }],
          },
        }}
        ui={{
          icon: MonitorOff,
          iconTone: computer.disposalType ? disposalTypeTone(computer.disposalType) : 'slate',
          footerIcon: Clock,
          slot: 'disposal-card',
        }}
        actions={{ onOpen: () => actions.onOpenMachine(computer), onMenuSelect: () => actions.onAskRestore(computer) }}
      >
        {#snippet notes()}
          <span class="text-muted-foreground text-xs">Motivo</span>
          <p class="text-ink-700 line-clamp-3 text-xs break-words" title={computer.disposalReason ?? undefined}>
            {computer.disposalReason ?? '—'}
          </p>
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="disposal-table-desktop">
      <Table class="min-w-[760px]">
        <TableHeader>
          <TableRow>
            <TableHead>Máquina</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>Motivo</TableHead>
            <TableHead>Saiu em</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleComputers as computer (computer.id)}
            <!-- A linha inteira abre a máquina, como o card. -->
            <TableRow class="align-top" aria-label={`Ver ficha de ${machineLabelOf(computer)}`} onOpen={() => actions.onOpenMachine(computer)}>
              <TableCell>
                <span class="text-ink-900 block font-medium">
                  <TableText data={{ text: machineLabelOf(computer) }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 block text-xs">
                  <TableText
                    data={{
                      text: [computer.hardware?.hostname || computer.name, computer.departmentId ? computerDepartmentLabel(computer) : null]
                        .filter(Boolean)
                        .join(' · '),
                    }}
                    ui={{ className: 'max-w-72' }}
                  />
                </span>
              </TableCell>
              <TableCell>
                {#if computer.disposalType}
                  <StatusBadge
                    data={{ label: disposalTypeLabel(computer.disposalType) }}
                    ui={{ tone: disposalTypeTone(computer.disposalType), size: 'sm' }}
                  />
                {/if}
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: computer.disposalReason, empty: '—' }} ui={{ className: 'max-w-72' }} />
              </TableCell>
              <TableCell class="text-ink-500 text-xs whitespace-nowrap">{formatDate(computer.disposedAt)}</TableCell>
              <TableActionsCell>
                <!-- As ações da linha moram no menu de três pontinhos, como no card. -->
                <ActionMenu
                  data={{
                    label: `Ações de ${machineLabelOf(computer)}`,
                    items: [
                      { id: 'open', label: 'Ver ficha', icon: Eye },
                      { id: 'restore', label: 'Voltar ao inventário', icon: Undo2, separatorBefore: true },
                    ],
                  }}
                  ui={{ isIconOnly: true }}
                  actions={{
                    onSelect: (id) => (id === 'restore' ? actions.onAskRestore(computer) : actions.onOpenMachine(computer)),
                  }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Máquinas baixadas e arquivadas</span>
          <span>{data.computers.length} registro(s)</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>

<ConfirmDialog
  data={{
    title: 'Devolver esta máquina ao inventário?',
    description: data.restoring
      ? `${machineLabelOf(data.restoring)} volta para as listas do dia a dia, e o motivo do descarte é apagado. O histórico dela continua inteiro.`
      : '',
    confirmLabel: 'Voltar ao inventário',
    confirmingLabel: 'Devolvendo…',
  }}
  state={{ isOpen: data.restoring !== null, isConfirming: viewState.isRestoring, error: viewState.actionError }}
  actions={{ onConfirm: actions.onConfirmRestore, onCancel: actions.onCancelRestore }}
/>
