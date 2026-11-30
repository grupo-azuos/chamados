<!--
  @component
  O INVENTÁRIO: as máquinas da empresa — na TELA DE DADOS do grupo (`AzuosDataView`, skill
  `ui-standards`).

  - Cabeçalho: o relatório (Excel, Word, PDF) do recorte à vista e "Cadastrar computador".
  - Cards principais: Online agora, Saúde crítica, Em atenção (com quantas estão sem o agente) e Com
    alerta ativo.
  - Outros indicadores: Offline, Precisa de upgrade, CPU elevada, Memória elevada, Sem o agente e
    Preventiva vencida — os atalhos da segunda fileira de antes.
  - Barra: a busca avançada, o DEPARTAMENTO em destaque e o "Filtros" com o responsável (com a foto e
    "(Sem responsável)"), a conexão, a saúde, os recursos, o upgrade, o tipo, os alertas, a
    preventiva e as arquivadas.
  - Lista: cards (padrão, paginados; o card inteiro abre a ficha) ou a tabela (rola; a linha
    inteira abre a ficha; o cabeçalho ordena).

  Não há botão de excluir, e a ausência é a regra do sistema: máquina que saiu de uso é ARQUIVADA,
  porque é o histórico dela que sustenta a decisão de compra.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { ALERT_METRIC_LABELS } from '@template/shared/domain/computer-alert.util';
  import {
    HEALTH_STATUSES,
    HEALTH_STATUS_LABELS,
    healthStatusTone,
  } from '@template/shared/domain/computer-health.util';
  import { COMPUTER_KINDS, COMPUTER_KIND_LABELS } from '@template/shared/domain/computer-kind.util';
  import {
    RESOURCE_CONDITION_LABELS,
    RESOURCE_CONDITIONS,
  } from '@template/shared/domain/computer-resource.util';
  import {
    COMPUTER_UPGRADE_FILTERS,
    UPGRADE_FILTER_LABELS,
  } from '@template/shared/domain/computer-upgrade.util';
  import { type DepartmentChoice } from '@template/shared/domain/department.util';
  import { type ReportFormat } from '@template/shared/schemas/report.schema';
  import {
    COMPUTER_ALERT_FILTERS,
    COMPUTER_NO_RESPONSIBLE_FILTER,
    type Computer,
    type ComputerAlertFilter,
    type ComputerListItem,
  } from '@template/shared/schemas/computer.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import {
    type ComputerListView,
    type ComputerSort,
    type ComputerSortField,
  } from '$lib/hooks/use-computer-list/use-computer-list.svelte';
  import { RESOURCE_CONDITION_ICONS } from '$lib/utils/resource-condition-icon.util';

  export type AzuosComputerListViewProps = {
    data: {
      computers: ComputerListItem[];
      visibleComputers: ComputerListItem[];
      total: number;
      fetched: number;
      neverSeen: number;
      scheduledFor?: Record<number, string>;
      departmentOptions?: DepartmentChoice[];
      responsibleOptions?: AzuosPersonPickerPerson[];
      sort?: ComputerSort;
      view: ComputerListView;
    };
    state: DataViewListState & {
      error: string | null;
      exportingFormat?: ReportFormat | null;
      exportError?: string | null;
    };
    actions: DataViewActions & {
      onSortChange?: (field: ComputerSortField) => void;
      onRetry: () => void;
      onOpen: (computer: Computer) => void;
      onRegister: () => void;
      onExportReport: (format: ReportFormat) => void;
    };
  };

  /* O rótulo inteiro por peça, e não "<peça> elevada": montado, o disco saía "Disco elevada". */
  export const ALERT_FILTER_LABELS: Record<ComputerAlertFilter, string> = {
    any: 'Com alerta ativo',
    cpu: 'CPU elevada',
    memory: `${ALERT_METRIC_LABELS.memory} elevada`,
    disk: `${ALERT_METRIC_LABELS.disk} quase cheio`,
  };

  /**
   * A situação da preventiva, nas cores do selo da lista. "Precisa de manutenção" junta vencida e
   * nunca feita — as duas pedem a mesma visita — e vem primeiro, porque é a pergunta do dia a dia.
   */
  const PREVENTIVE_OPTIONS = [
    { value: 'needed', label: 'Precisa de manutenção', tone: 'warning' as const },
    { value: 'due', label: 'Vencida', tone: 'danger' as const },
    { value: 'never', label: 'Nunca feita', tone: 'warning' as const },
    { value: 'ok', label: 'Em dia', tone: 'success' as const },
  ];

  /** O departamento, à vista ao lado da busca: os oficiais do RH, pelo id, e "Não informado". */
  export function computerDepartmentField(value: string, options: DepartmentChoice[]): FilterPanelField {
    return {
      key: 'department',
      label: 'Departamento',
      control: 'select',
      ariaLabel: 'Filtrar por departamento',
      allLabel: 'Todos os departamentos',
      value,
      options,
      searchPlaceholder: 'Buscar departamento…',
    };
  }

  /** O painel "Todos os filtros": tudo o que o inventário já filtrava, cada um com o seu seletor. */
  export function computerPanelFields(
    values: Record<string, string>,
    people: AzuosPersonPickerPerson[],
  ): FilterPanelField[] {
    const field = (key: string, label: string, control: FilterPanelField['control'], allLabel: string, options: FilterPanelField['options']): FilterPanelField => ({
      key,
      label,
      control,
      ariaLabel: `Filtrar por ${label.toLowerCase()}`,
      allLabel,
      value: values[key] ?? '',
      options,
    });

    return [
      {
        ...field('responsible', 'Responsável', 'person', 'Todos os responsáveis', [
          { value: COMPUTER_NO_RESPONSIBLE_FILTER, label: '(Sem responsável)' },
        ]),
        people,
      },
      field('connection', 'Conexão', 'pills', 'Todas', [
        { value: 'online', label: 'Online agora' },
        { value: 'offline', label: 'Offline' },
      ]),
      field('health', 'Saúde', 'pills', 'Qualquer', HEALTH_STATUSES.map((status) => ({
        value: status,
        label: HEALTH_STATUS_LABELS[status],
        tone: healthStatusTone(status),
      }))),
      field('resource', 'Recursos', 'select', 'Qualquer situação', RESOURCE_CONDITIONS.map((condition) => ({
        value: condition,
        label: RESOURCE_CONDITION_LABELS[condition],
        icon: RESOURCE_CONDITION_ICONS[condition],
      }))),
      field('upgrade', 'Upgrade', 'select', 'Qualquer', COMPUTER_UPGRADE_FILTERS.map((upgrade) => ({
        value: upgrade,
        label: UPGRADE_FILTER_LABELS[upgrade],
        tone: 'warning' as const,
      }))),
      field('kind', 'Tipo', 'pills', 'Todos', COMPUTER_KINDS.map((kind) => ({ value: kind, label: COMPUTER_KIND_LABELS[kind] }))),
      field('alert', 'Alertas', 'select', 'Qualquer', COMPUTER_ALERT_FILTERS.map((alert) => ({
        value: alert,
        label: ALERT_FILTER_LABELS[alert],
      }))),
      field('preventive', 'Preventiva', 'select', 'Qualquer', PREVENTIVE_OPTIONS),
      field('archived', 'Arquivadas', 'pills', 'Ocultar', [{ value: 'yes', label: 'Mostrar' }]),
    ];
  }
</script>

<script lang="ts">
  import BellRing from '@lucide/svelte/icons/bell-ring';
  import CalendarX from '@lucide/svelte/icons/calendar-x';
  import CircleFadingArrowUp from '@lucide/svelte/icons/circle-fading-arrow-up';
  import Cpu from '@lucide/svelte/icons/cpu';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import HeartPulse from '@lucide/svelte/icons/heart-pulse';
  import MemoryStick from '@lucide/svelte/icons/memory-stick';
  import Plug from '@lucide/svelte/icons/plug';
  import Plus from '@lucide/svelte/icons/plus';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Wifi from '@lucide/svelte/icons/wifi';
  import WifiOff from '@lucide/svelte/icons/wifi-off';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import ReportExportActions from '$lib/components/azuos-report-export-actions/azuos-report-export-actions.svelte';
  import ComputerCard from '../azuos-computer-card/azuos-computer-card.svelte';
  import ComputerTable from '../azuos-computer-table/azuos-computer-table.svelte';

  let { data, state, actions }: AzuosComputerListViewProps = $props();

  const view = $derived(data.view);

  const summaryCards = $derived([
    { key: 'online', label: 'Online agora', value: view.cardCounts.online ?? 0, icon: Wifi, tone: 'success' as const },
    { key: 'critical', label: 'Saúde crítica', value: view.cardCounts.critical ?? 0, icon: HeartPulse, tone: 'danger' as const },
    {
      key: 'attention',
      label: 'Em atenção',
      value: view.cardCounts.attention ?? 0,
      hint: data.neverSeen ? `${data.neverSeen} sem o agente instalado` : null,
      icon: TriangleAlert,
      tone: 'warning' as const,
    },
    { key: 'alerts', label: 'Com alerta ativo', value: view.cardCounts.alerts ?? 0, icon: BellRing, tone: 'copper' as const },
  ]);

  const indicators = $derived([
    { key: 'offline', label: 'Offline', count: view.indicatorCounts.offline ?? 0, tone: 'slate' as const, icon: WifiOff },
    { key: 'upgrade', label: 'Precisa de upgrade', count: view.indicatorCounts.upgrade ?? 0, tone: 'warning' as const, icon: CircleFadingArrowUp },
    { key: 'cpu', label: 'CPU elevada', count: view.indicatorCounts.cpu ?? 0, tone: 'danger' as const, icon: Cpu },
    { key: 'memory', label: 'Memória elevada', count: view.indicatorCounts.memory ?? 0, tone: 'plum' as const, icon: MemoryStick },
    { key: 'never-seen', label: 'Sem o agente', count: view.indicatorCounts['never-seen'] ?? 0, tone: 'steel' as const, icon: Plug },
    { key: 'preventive', label: 'Preventiva vencida', count: view.indicatorCounts.preventive ?? 0, tone: 'red' as const, icon: CalendarX },
  ]);
</script>

<DataView
  data={{
    title: 'Inventário',
    description: 'Os computadores da empresa, e como cada um está passando.',
    noun: ['computador', 'computadores'],
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome, apelido, departamento ou responsável' },
    featured: computerDepartmentField(view.featuredValue, data.departmentOptions ?? []),
    panelFields: computerPanelFields(view.panelValues, data.responsibleOptions ?? []),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum computador cadastrado',
      description:
        'Cadastre a primeira máquina para gerar o token e instalar o agente nela. A partir daí ela se atualiza sozinha.',
    },
  }}
  ui={{ emptyIcon: HardDrive }}
  state={{
    isLoading: state.isLoading,
    isRefetching: state.isRefetching,
    error: state.error,
    isEmpty: state.isEmpty,
    isFilteredOut: state.isFilteredOut,
    hasFilter: state.hasFilter,
  }}
  {actions}
>
  {#snippet headerActions()}
    <ReportExportActions state={{ exportingFormat: state.exportingFormat ?? null }} actions={{ onExport: actions.onExportReport }} />
    <ActionButton data={{ label: 'Cadastrar computador' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet emptyAction()}
    <ActionButton data={{ label: 'Cadastrar computador' }} ui={{ icon: Plus }} actions={{ onClick: actions.onRegister }} />
  {/snippet}

  {#snippet notice()}
    {#if state.exportError}
      <ErrorState data={{ message: state.exportError }} ui={{ variant: 'inline' }} />
    {/if}
    <!-- Truncar calado é mentir sobre o tamanho do parque. -->
    {#if state.isTruncated}
      <p class="text-ink-500 text-xs">
        Vieram {data.fetched} de {data.total} computadores. A busca também procura no servidor; use os filtros para
        chegar ao que procura.
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visibleComputers as computer (computer.id)}
      <ComputerCard data={{ computer, scheduledFor: data.scheduledFor?.[computer.id] ?? null }} actions={{ onOpen: actions.onOpen }} />
    {/each}
  {/snippet}

  {#snippet table()}
    <div data-slot="computer-table-desktop">
      <ComputerTable
        data={{ computers: data.visibleComputers, sort: data.sort, scheduledFor: data.scheduledFor }}
        actions={{ onOpen: actions.onOpen, onSortChange: actions.onSortChange }}
      />
    </div>
  {/snippet}
</DataView>
