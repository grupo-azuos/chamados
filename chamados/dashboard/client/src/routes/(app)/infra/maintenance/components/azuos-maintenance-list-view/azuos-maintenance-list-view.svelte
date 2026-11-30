<!--
  @component
  O HISTÓRICO DE MANUTENÇÃO: o que já foi feito em cada equipamento, do mais recente para o mais
  antigo — na TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`).

  O quadro de preventivas (`AzuosPreventiveBoard`) fica ACIMA dos números de propósito: ele responde
  "o que falta fazer", e a lista responde "o que já foi feito". Quem abre a tela de manhã está atrás
  da primeira pergunta.

  - Cards principais: Preventivas, Corretivas, Troca de peça e No mês.
  - Outros indicadores: Fora do inventário, Feitas em equipe e Sem descrição.
  - Barra: a busca avançada, o DEPARTAMENTO em destaque e o "Filtros" com o tipo, quem fez (com a
    foto) e quando.
  - Lista: cards (padrão, paginados; o card inteiro abre a correção, com editar e excluir no menu)
    ou a tabela (rola; a linha inteira abre a correção; ações no menu da coluna presa à direita).
    Excluir pergunta antes; o registro vai para "Removidos", onde dá para desfazer. Lista cortada
    avisa, em vez de esconder o tamanho do histórico.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { personNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
  import { departmentLabel } from '@template/shared/domain/department.util';
  import {
    MAINTENANCE_TYPES,
    MAINTENANCE_TYPE_LABELS,
    maintenanceTypeLabel,
    maintenanceTypeTone,
  } from '@template/shared/domain/maintenance.util';
  import {
    type Maintenance,
    type MaintenanceSchedule,
    type PreventiveDue,
  } from '@template/shared/schemas/maintenance.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type MaintenanceListView } from '$lib/hooks/use-maintenance-list/use-maintenance-list.svelte';
  import { DATA_VIEW_PERIOD_OPTIONS } from '$lib/utils/data-view-filter.util';

  export type AzuosMaintenanceListViewProps = {
    data: {
      maintenances: Maintenance[];
      visibleMaintenances: Maintenance[];
      total: number;
      fetched: number;
      preventive: PreventiveDue[];
      /** As manutenções agendadas — o quadro de preventivas as mostra no alto. */
      schedules?: MaintenanceSchedule[];
      places: string[];
      performers: { id: string; name: string; photo: null }[];
      view: MaintenanceListView;
      removing: Maintenance | null;
    };
    state: DataViewListState & {
      isPreventiveLoading?: boolean;
      isRemoving?: boolean;
      error: string | null;
      actionError?: string | null;
    };
    actions: DataViewActions & {
      onRetry: () => void;
      onRegister: (computerId?: number) => void;
      onEdit: (maintenance: Maintenance) => void;
      onAskRemove: (maintenance: Maintenance) => void;
      onCancelRemove: () => void;
      onConfirmRemove: () => void;
    };
  };

  /** O departamento, à vista ao lado da busca (ou "Fora do inventário"). */
  export function maintenancePlaceField(value: string, places: string[]): FilterPanelField {
    return {
      key: 'place',
      label: 'Departamento',
      control: 'select',
      ariaLabel: 'Filtrar por departamento',
      allLabel: 'Todos os departamentos',
      value,
      options: places.map((place) => ({ value: place, label: place })),
      searchPlaceholder: 'Buscar departamento…',
    };
  }

  /** O painel "Todos os filtros": o tipo, quem fez (com a foto) e quando. */
  export function maintenancePanelFields(
    values: Record<string, string>,
    performers: { id: string; name: string; photo: null }[],
  ): FilterPanelField[] {
    return [
      {
        key: 'type',
        label: 'Tipo',
        control: 'select',
        ariaLabel: 'Filtrar por tipo',
        allLabel: 'Todos os tipos',
        value: values.type ?? '',
        options: MAINTENANCE_TYPES.map((type) => ({
          value: type,
          label: MAINTENANCE_TYPE_LABELS[type],
          tone: maintenanceTypeTone(type),
        })),
      },
      {
        key: 'performer',
        label: 'Quem fez',
        control: 'person',
        ariaLabel: 'Filtrar por quem fez',
        allLabel: 'Qualquer pessoa',
        value: values.performer ?? '',
        options: [],
        people: performers,
      },
      {
        key: 'performedIn',
        label: 'Quando',
        control: 'select',
        ariaLabel: 'Filtrar por data',
        allLabel: 'Qualquer data',
        value: values.performedIn ?? '',
        options: DATA_VIEW_PERIOD_OPTIONS,
      },
    ];
  }

  /**
   * De quem é este serviço, em uma linha.
   *
   * Máquina do inventário aparece pelo apelido (é como as pessoas a chamam); equipamento de
   * fora aparece pelo que foi digitado. Um registro sempre tem um dos dois — o banco recusa
   * linha sem nenhum.
   */
  export function machineLabelOf(maintenance: Maintenance): string {
    if (maintenance.computerId) {
      return maintenance.computerDisplayName?.trim() || maintenance.computerName || 'Máquina';
    }

    return maintenance.otherMachine ?? 'Equipamento não identificado';
  }

  /** Onde a máquina mora: o departamento dela, ou o aviso de que está fora do inventário. */
  /**
   * Quem fez, um rosto por pessoa — só quando é mais de uma (uma pessoa é o rosto de sempre). Os
   * nomes chegam juntos em `performedBy` ("Ana Souza, Caio Reis"), na mesma ordem dos ids.
   */
  export function performersOf(
    maintenance: Pick<Maintenance, 'performedBy' | 'performedByIds'>,
  ): { id: string | null; name: string }[] {
    const names = (maintenance.performedBy ?? '').split(',').map((name) => name.trim()).filter(Boolean);
    const ids = maintenance.performedByIds ?? [];
    /* Conta pelo que tiver mais: os ids (quem foi escolhido na lista) ou os nomes (o registro
       antigo, que só guardou o nome). O nome vem do diretório pelo id e, sem ele, do registro. */
    const count = Math.max(ids.length, names.length);
    if (count < 2) return [];

    return Array.from({ length: count }, (_, index) => {
      const id = ids[index] ?? null;
      return { id, name: personNameOf(id) ?? names[index] ?? 'Sem cadastro' };
    });
  }

  /**
   * QUEM FEZ, uma pessoa — o rosto e o nome do rodapé. Vale o id escolhido em "Quem fez", com o
   * nome de hoje no diretório; o nome gravado em `performedBy` é só o recurso do registro antigo,
   * que não guardou o id. Ler o nome gravado primeiro deixava o card com o nome de antes da
   * correção (quem registrou) mesmo depois de trocar a pessoa.
   */
  export function performerOf(
    maintenance: Pick<Maintenance, 'performedBy' | 'performedByIds'>,
  ): { id: string | null; name: string } | null {
    const id = maintenance.performedByIds?.[0] ?? null;
    const recorded = (maintenance.performedBy ?? '').split(',')[0]?.trim() || null;
    const name = personNameOf(id) ?? recorded;

    return name ? { id, name } : null;
  }

  /** O nome do rodapé: com várias pessoas, a primeira "e mais N" — os nomes todos não cabem. */
  export function performersTitleOf(maintenance: Pick<Maintenance, 'performedBy' | 'performedByIds'>): string {
    const faces = performersOf(maintenance);
    if (faces.length > 1) return `${faces[0]!.name} e mais ${faces.length - 1}`;

    return performerOf(maintenance)?.name ?? 'Sem responsável';
  }

  /** A segunda linha do equipamento na tabela: o nome da máquina e o departamento. */
  export function placeLineOf(maintenance: Maintenance): string {
    if (!maintenance.computerId) return 'Fora do inventário';
    const department = maintenance.computerDepartment ? departmentLabel(maintenance.computerDepartment) : null;

    return [maintenance.computerName, department].filter(Boolean).join(' · ');
  }

  export function placeOf(maintenance: Maintenance): string {
    if (!maintenance.computerId) return 'Fora do inventário';

    return maintenance.computerDepartment ? departmentLabel(maintenance.computerDepartment) : 'Sem departamento';
  }
</script>

<script lang="ts">
  import CalendarClock from '@lucide/svelte/icons/calendar-clock';
  import Cog from '@lucide/svelte/icons/cog';
  import FileQuestion from '@lucide/svelte/icons/file-question';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Plus from '@lucide/svelte/icons/plus';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Unplug from '@lucide/svelte/icons/unplug';
  import Users from '@lucide/svelte/icons/users';
  import Wrench from '@lucide/svelte/icons/wrench';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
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
  import { formatDate } from '$lib/utils/format-date';
  import PreventiveBoard from '../azuos-preventive-board/azuos-preventive-board.svelte';

  let { data, state: viewState, actions }: AzuosMaintenanceListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'preventive', label: 'Preventivas', value: view.cardCounts.preventive ?? 0, icon: ShieldCheck, tone: 'success' as const },
    { key: 'corrective', label: 'Corretivas', value: view.cardCounts.corrective ?? 0, icon: Wrench, tone: 'warning' as const },
    { key: 'part_replacement', label: 'Troca de peça', value: view.cardCounts.part_replacement ?? 0, icon: Cog, tone: 'plum' as const },
    { key: 'month', label: 'No mês', value: view.cardCounts.month ?? 0, icon: CalendarClock, tone: 'brand' as const },
  ]);

  const indicators = $derived([
    { key: 'outside', label: 'Fora do inventário', count: view.indicatorCounts.outside ?? 0, tone: 'slate' as const, icon: Unplug },
    { key: 'team', label: 'Feitas em equipe', count: view.indicatorCounts.team ?? 0, tone: 'steel' as const, icon: Users },
    {
      key: 'without-description',
      label: 'Sem descrição',
      count: view.indicatorCounts['without-description'] ?? 0,
      tone: 'copper' as const,
      icon: FileQuestion,
    },
  ]);

  function menuOf(maintenance: Maintenance, editLabel: string) {
    return {
      label: `Ações da manutenção de ${machineLabelOf(maintenance)}`,
      items: [
        { id: 'edit', label: editLabel, icon: Pencil },
        { id: 'remove', label: 'Excluir', icon: Trash2, isDestructive: true, separatorBefore: true },
      ],
    };
  }

  function selectMenu(maintenance: Maintenance, id: string) {
    if (id === 'remove') return actions.onAskRemove(maintenance);

    actions.onEdit(maintenance);
  }
</script>

<DataView
  data={{
    title: 'Manutenção',
    description: 'O que já foi feito em cada máquina, e o que está para vencer.',
    noun: ['manutenção', 'manutenções'],
    gender: 'feminine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'O que foi feito, quem fez ou o nome do equipamento' },
    featured: maintenancePlaceField(view.featuredValue, data.places),
    panelFields: maintenancePanelFields(view.panelValues, data.performers),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhuma manutenção registrada',
      description:
        'Registre a primeira para começar o histórico. É por ele que se enxerga qual máquina dá trabalho demais.',
    },
  }}
  ui={{ emptyIcon: Wrench }}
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
    <ActionButton data={{ label: 'Registrar manutenção' }} ui={{ icon: Plus }} actions={{ onClick: () => actions.onRegister() }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Registrar manutenção' }} ui={{ icon: Plus }} actions={{ onClick: () => actions.onRegister() }} />
  {/snippet}

  {#snippet intro()}
    <PreventiveBoard
      data={{ rows: data.preventive, schedules: data.schedules }}
      state={{ isLoading: viewState.isPreventiveLoading }}
      actions={{
        onRegister: (row) => actions.onRegister(row.computerId),
        onRegisterMachine: (computerId) => actions.onRegister(computerId),
      }}
    />
  {/snippet}

  {#snippet notice()}
    <!-- A falha de uma AÇÃO fica na tela, em vermelho, até resolver (CONTRIBUTING §15). -->
    {#if viewState.actionError}
      <ErrorState data={{ title: 'Não consegui excluir', message: viewState.actionError }} />
    {/if}
    <!-- Truncar calado é mentir sobre o tamanho do histórico. -->
    {#if viewState.isTruncated}
      <p class="text-ink-500 text-xs">
        Vieram as {data.fetched} manutenções mais recentes de {data.total}. A busca e o tipo também procuram no
        servidor, para achar as mais antigas.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleMaintenances as maintenance (maintenance.id)}
      <!-- O cartão de registro do sistema: o card inteiro abre a correção; editar e excluir moram
           no menu de três pontinhos. -->
      <ContentCard
        data={{
          label: `Editar a manutenção de ${machineLabelOf(maintenance)}`,
          title: machineLabelOf(maintenance),
          code: maintenance.computerId ? maintenance.computerName : null,
          meta: placeOf(maintenance),
          status: { label: maintenanceTypeLabel(maintenance.type), tone: maintenanceTypeTone(maintenance.type) },
          footer: {
            title: performersTitleOf(maintenance),
            subtitle: formatDate(maintenance.performedAt),
            person: performerOf(maintenance),
            /* Quem fez pode ser mais de uma pessoa: o rosto de cada uma, com a foto. */
            people: performersOf(maintenance),
          },
          openLabel: 'Editar',
          menu: menuOf(maintenance, 'Editar'),
        }}
        ui={{ icon: Wrench, iconTone: maintenanceTypeTone(maintenance.type), slot: 'maintenance-card' }}
        actions={{ onOpen: () => actions.onEdit(maintenance), onMenuSelect: (id) => selectMenu(maintenance, id) }}
      >
        {#snippet body()}
          <p class="text-ink-700 line-clamp-3 text-xs break-words">{maintenance.description ?? '—'}</p>
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="overflow-x-auto" data-slot="maintenance-table-desktop">
      <Table class="min-w-[840px]">
        <TableHeader>
          <TableRow>
            <TableHead>Data</TableHead>
            <TableHead>Equipamento</TableHead>
            <TableHead>Tipo</TableHead>
            <TableHead>O que foi feito</TableHead>
            <TableHead>Quem fez</TableHead>
            <TableActionsHead />
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visibleMaintenances as maintenance (maintenance.id)}
            <!-- A linha inteira abre a manutenção, como o card. -->
            <TableRow
              class="align-top"
              aria-label={`Editar a manutenção de ${machineLabelOf(maintenance)}`}
              onOpen={() => actions.onEdit(maintenance)}
            >
              <TableCell class="text-ink-500 text-xs whitespace-nowrap">{formatDate(maintenance.performedAt)}</TableCell>
              <TableCell>
                <span class="text-ink-900 block leading-snug font-medium">
                  <TableText data={{ text: machineLabelOf(maintenance) }} ui={{ className: 'max-w-72' }} />
                </span>
                <span class="text-ink-500 mt-0.5 block text-xs leading-tight">
                  <TableText data={{ text: placeLineOf(maintenance) }} ui={{ className: 'max-w-72' }} />
                </span>
              </TableCell>
              <TableCell class="whitespace-nowrap">
                <StatusBadge
                  data={{ label: maintenanceTypeLabel(maintenance.type) }}
                  ui={{ tone: maintenanceTypeTone(maintenance.type), size: 'sm' }}
                />
              </TableCell>
              <TableCell class="text-ink-700">
                <TableText data={{ text: maintenance.description, empty: '—' }} ui={{ className: 'max-w-72' }} />
              </TableCell>
              <!-- Quem fez, com a FOTO de cada um (o rosto acha pelo id; o registro antigo, pelo
                   nome) — como no card. -->
              <TableCell class="text-ink-700 text-xs">
                {#if performerOf(maintenance)}
                  {@const one = performerOf(maintenance)!}
                  {@const faces = performersOf(maintenance)}
                  <span class="flex min-w-0 items-center gap-2">
                    <span class="flex shrink-0 -space-x-2">
                      {#each faces.length > 0 ? faces : [one] as face (face.id ?? face.name)}
                        <span class="ring-card rounded-full ring-2">
                          <PersonAvatar name={face.name} personId={face.id} ui={{ size: 'sm' }} />
                        </span>
                      {/each}
                    </span>
                    <TableText data={{ text: performersTitleOf(maintenance) }} ui={{ className: 'max-w-36' }} />
                  </span>
                {:else}
                  —
                {/if}
              </TableCell>
              <TableActionsCell>
                <!-- A ação da linha mora no menu de três pontinhos, como no card. -->
                <ActionMenu
                  data={menuOf(maintenance, 'Corrigir')}
                  ui={{ isIconOnly: true }}
                  actions={{ onSelect: (id) => selectMenu(maintenance, id) }}
                />
              </TableActionsCell>
            </TableRow>
          {/each}
        </TableBody>
        {#snippet footer()}
          <span>Histórico de manutenções preventivas e corretivas</span>
          <span>{data.maintenances.length} registro(s)</span>
        {/snippet}
      </Table>
    </div>
  {/snippet}
</DataView>

<ConfirmDialog
  data={{
    title: 'Excluir esta manutenção?',
    description: data.removing
      ? `O registro de ${formatDate(data.removing.performedAt)} em ${machineLabelOf(data.removing)} sai do histórico. Ele fica em "Removidos", onde dá para desfazer.`
      : '',
    confirmLabel: 'Excluir manutenção',
    confirmingLabel: 'Excluindo…',
  }}
  ui={{ tone: 'danger' }}
  state={{ isOpen: data.removing !== null, isConfirming: viewState.isRemoving, error: viewState.actionError }}
  actions={{ onConfirm: actions.onConfirmRemove, onCancel: actions.onCancelRemove }}
/>
