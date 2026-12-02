<!--
  @component
  A FICHA DE UM COMPUTADOR: quem é, como está e o que já aconteceu com ele.

  A ordem da tela é a ordem da pergunta que se faz: primeiro o que está errado (os avisos de
  saúde), depois o que a máquina é (hardware), depois como ela vem se comportando (gráfico) e por
  último o histórico (alertas). Quem abre a ficha está atrás de problema. No alto, a identificação
  com os selos (online, offline, bloqueada, arquivada), editar, transferir e "Mais ações" (baixar
  instalador, token novo, bloquear, arquivar, descartar); depois o próximo compromisso de
  manutenção, os números de agora, a leitura ao vivo, os aplicativos que mais pesam, o uso das
  últimas 24 horas, o hardware, os alertas, as manutenções, os chamados, as transferências e as
  peças recebidas. As ações que mudam a máquina pedem confirmação.

  Os números do alto seguem a leitura AO VIVO quando ela existe; sem ela, sobra a última amostra, e
  o rótulo deixa de dizer "agora" (`nowReadingOf`). Alertas e chamados são paginados no servidor.

  Função pura de props: não busca nada e não navega. Por isso abre no Storybook com a máquina
  saudável, em estado crítico, bloqueada, arquivada e sem o agente instalado.

  - `data`: `computer`, `samples`, `alerts`, `live`, `maintenances`, `schedule`, `tickets`,
    `partMovements`, `transfers`, a paginação (`alertPaging`, `ticketPaging`) e `backDestination`.
  - `state`: um `is…Loading` por bloco, `isSaving`, `actionError`, `isCancellingSchedule`,
    `scheduleError`, `isDownloadingInstaller` e `installerError`.
  - `actions`: `onEdit`, `onRegisterMaintenance`, `onScheduleMaintenance`, `onCancelSchedule`,
    `onTransfer`, `onArchivedChange`, `onBlockedChange`, `onRegenerateToken`,
    `onDownloadInstaller`, `onDispose`, `onRestore`, `onBack`, `onAlertPageChange` e
    `onTicketPageChange`.
-->
<script lang="ts" module>
  import {
    alertDurationSeconds,
    alertMetricLabel,
    type AlertMetric,
  } from '@template/shared/domain/computer-alert.util';
  import {
    healthStatusLabel,
    healthStatusTone,
  } from '@template/shared/domain/computer-health.util';
  import { departmentLabel } from '@template/shared/domain/department.util';
  import { computerDepartmentLabel, computerResponsibleLabel } from '$lib/utils/computer-place.util';
  import {
    disposalTypeLabel,
    disposalTypeTone,
    isDisposed,
  } from '@template/shared/domain/disposal.util';
  import {
    type Computer,
    type ComputerAlert,
    type ComputerSample,
    type DisposeComputerInput,
  } from '@template/shared/schemas/computer.schema';
  import { type AzuosComboboxFieldOption } from '$lib/components/azuos-combobox-field/azuos-combobox-field.svelte';
  import {
    lastPreventiveAtOf,
    maintenanceTypeLabel,
    maintenanceTypeTone,
  } from '@template/shared/domain/maintenance.util';
  import {
    type Maintenance,
    type MaintenanceSchedule,
  } from '@template/shared/schemas/maintenance.schema';
  import { movementTypeLabel, movementTypeTone } from '@template/shared/domain/part-catalog.util';
  import { type PartMovement } from '@template/shared/schemas/part.schema';
  import { type Transfer } from '@template/shared/schemas/transfer.schema';

  import { formatBytes, formatDuration } from '$lib/utils/format-machine';

  /**
   * A FICHA DE UM COMPUTADOR: quem é, como está e o que já aconteceu com ele.
   *
   * Função pura de props: não busca nada e não navega. Por isso abre no Storybook com a
   * máquina saudável, em estado crítico, bloqueada, arquivada e sem o agente instalado.
   *
   * A ordem da tela é a ordem da pergunta que se faz: primeiro o que está errado (os avisos
   * de saúde), depois o que a máquina é (hardware), depois como ela vem se comportando
   * (gráfico) e por último o histórico (alertas). Quem abre a ficha está atrás de problema.
   */
  export type AzuosComputerDetailViewProps = {
    data: {
      /** O nome da tela para onde o "voltar" leva — a anterior do caminho da pessoa. */
      backDestination?: string;
      computer: Computer;
      samples: ComputerSample[];
      alerts: ComputerAlert[];
      /**
       * ONDE a pessoa está em cada lista longa, e QUANTOS itens existem ao todo.
       *
       * As duas listas são paginadas no SERVIDOR: uma máquina que dá trabalho acumula
       * centenas de episódios, e a tela nunca corta nada por conta própria.
       */
      alertPaging: ListPaging;
      ticketPaging: ListPaging;
      /** O que está acontecendo na máquina agora. Nulo enquanto ela nunca tiver enviado nada. */
      live: ComputerLive | null;
      /** O que já foi feito nesta máquina. Vem da feature de Manutenção; a ficha só lê. */
      maintenances: Maintenance[];
      /** O dia combinado para abrir a máquina. Nulo quando ninguém agendou. */
      schedule?: MaintenanceSchedule | null;
      /** Os chamados que apontam para esta máquina. A ficha só lê; quem vincula é quem atende. */
      tickets: Ticket[];
      /** As peças que saíram do estoque para esta máquina. A ficha também só lê. */
      partMovements: PartMovement[];
      /** Por onde a máquina já andou. A transferência é escrita pelo diálogo, não por aqui. */
      transfers: Transfer[];
      /** Motivos cadastráveis de descarte. */
      disposalReasons?: AzuosComboboxFieldOption[];
    };
    state?: {
      isSamplesLoading?: boolean;
      isAlertsLoading?: boolean;
      isLiveLoading?: boolean;
      isMaintenancesLoading?: boolean;
      isScheduleLoading?: boolean;
      isCancellingSchedule?: boolean;
      scheduleError?: string | null;
      isTicketsLoading?: boolean;
      isPartsLoading?: boolean;
      isTransfersLoading?: boolean;
      isSaving?: boolean;
      isCreatingDisposalReason?: boolean;
      actionError?: string | null;
      disposalReasonError?: string | null;
      isDownloadingInstaller?: boolean;
      installerError?: string | null;
    };
    actions: {
      onEdit: () => void;
      /** Abre o formulário de manutenção já com esta máquina escolhida. */
      onRegisterMaintenance: () => void;
      /** Abre o diálogo de agendar (ou remarcar) a manutenção desta máquina. */
      onScheduleMaintenance: () => void;
      onCancelSchedule: () => void;
      /** Abre o diálogo de mudar a máquina de departamento. */
      onTransfer: () => void;
      onArchivedChange: (isArchived: boolean) => void;
      onBlockedChange: (isBlocked: boolean, reason?: string) => void;
      onRegenerateToken: () => void;
      /**
       * Baixa o pacote de instalação (.zip). Sem o token: ele só existe na hora em que é
       * gerado, então o instalador pergunta na máquina — ou a pessoa gera um novo, que já
       * vem no pacote. Opcional: sem ela, o menu não oferece o download.
       */
      onDownloadInstaller?: () => void;
      onDispose: (input: DisposeComputerInput) => void;
      onCreateDisposalReason?: (name: string) => Promise<string | undefined | void> | string | void;
      onRestore: () => void;
      onBack: () => void;
      /** Trocar de página vai BUSCAR no servidor — a tela não corta a lista por conta própria. */
      onAlertPageChange: (page: number) => void;
      onTicketPageChange: (page: number) => void;
    };
  };

  import { type ComputerLive } from '@template/shared/schemas/computer-live.schema';
  import { type Ticket } from '@template/shared/schemas/ticket.schema';
  import { ticketProblemTypeLabel } from '@template/shared/domain/ticket-catalog.util';
  import { ticketStatusLabel, ticketStatusTone } from '@template/shared/domain/ticket-status.util';

  /** Onde a pessoa está numa lista paginada, e de que tamanho é a lista inteira. */
  export type ListPaging = { page: number; pageSize: number; total: number };

  export type HardwareFact = { label: string; value: string };

  /**
   * Uma mudança de departamento em uma linha: "Recepção → Contábil".
   *
   * Os dois lados aparecem sempre, inclusive a prateleira: "saiu do nada para o fiscal" não
   * é uma frase que alguém entenda, e "Sem departamento → Fiscal" é.
   */
  export function transferRouteOf(transfer: Transfer): string {
    return `${placeLabelOf(transfer.fromDepartment)} → ${placeLabelOf(transfer.toDepartment)}`;
  }

  function placeLabelOf(department: string | null): string {
    return department ? departmentLabel(department as never) : 'Sem departamento';
  }

  /**
   * O NÚMERO DE AGORA — e o que fazer quando não há "agora".
   *
   * Havia um defeito aqui, e ele era do pior tipo: os cartões do alto liam a última AMOSTRA
   * gravada (um resumo periódico, de minutos atrás) e diziam "agora" em cima dela. O painel
   * ao vivo, logo abaixo, mostrava a leitura do segundo — e os dois números não batiam.
   * "Processador agora 100%" com "Processador — 37% no total" um centímetro abaixo.
   *
   * Então: a leitura AO VIVO manda, sempre que existe. Sem ela — agente desligado, máquina
   * fora do ar — sobra a última amostra, e aí o rótulo PARA de dizer "agora": passa a dizer
   * "na última leitura", porque é isso que é.
   */
  export type NowReading = {
    cpuPercent: number | null;
    memoryPercent: number | null;
    diskPercent: number | null;
    /** Verdadeiro quando o número é do segundo, e não um retrato guardado. */
    isLive: boolean;
  };

  export function nowReadingOf(
    live: ComputerLive | null,
    lastSample: ComputerSample | null,
  ): NowReading {
    if (live) {
      return {
        cpuPercent: live.cpu.percentTotal,
        memoryPercent: live.memory.usedPercent,
        diskPercent: totalDiskPercentOf(live.disks),
        isLive: true,
      };
    }

    return {
      cpuPercent: lastSample?.cpuPercent ?? null,
      memoryPercent: lastSample?.memoryPercent ?? null,
      diskPercent: lastSample?.diskPercent ?? null,
      isLive: false,
    };
  }

  /**
   * O disco do PARQUE DA MÁQUINA, somando os volumes — a mesma conta da amostra guardada.
   *
   * Somar, e não pegar o pior volume: é assim que o servidor calcula a amostra
   * (`computers.mapper`), e duas contas diferentes para o mesmo cartão fariam o número pular
   * ao agente cair, sem nada ter mudado na máquina.
   */
  export function totalDiskPercentOf(disks: ComputerLive['disks']): number | null {
    const total = disks.reduce((sum, disk) => sum + disk.totalBytes, 0);
    if (total === 0) return null;

    const used = disks.reduce((sum, disk) => sum + disk.usedBytes, 0);

    return (used / total) * 100;
  }

  /**
   * OS NÚCLEOS: os físicos e os lógicos, os dois.
   *
   * Só o lógico engana na hora de comprar e na hora de culpar a máquina: um i5 de 6 núcleos
   * com hyper-threading aparece como 12, e quem lê "12 núcleos" acha que a máquina é o dobro
   * do que é. Físico é quanto de silício existe; lógico é quantas filas o sistema enxerga.
   *
   * O agente pode informar um e não o outro (versão antiga, ou máquina virtual que esconde o
   * físico), e aí a tela diz o que sabe em vez de inventar o que falta.
   */
  export function coreCountOf(physical: number | null, logical: number | null): string {
    if (physical && logical) return `${physical} físicos · ${logical} lógicos`;
    if (physical) return `${physical} físicos`;
    if (logical) return `${logical} lógicos`;

    return '—';
  }

  /**
   * Os fatos de hardware, já em palavras.
   *
   * Exportado e puro para ter teste próprio: é aqui que "ainda não sei" (nulo) precisa virar
   * traço, e não "0 B" — uma máquina recém-cadastrada não tem disco de tamanho zero, ela tem
   * disco não medido, e as duas coisas levam a decisões diferentes.
   */
  export function hardwareFacts(computer: Computer): HardwareFact[] {
    const { hardware } = computer;
    const free = hardware.freeDiskBytes;

    return [
      { label: 'Sistema', value: hardware.os ?? '—' },
      { label: 'Processador', value: hardware.cpuModel ?? '—' },
      { label: 'Núcleos', value: coreCountOf(hardware.physicalCpus, hardware.logicalCpus) },
      { label: 'Memória', value: formatBytes(hardware.totalMemoryBytes) },
      {
        label: 'Disco',
        value: hardware.totalDiskBytes
          ? `${formatBytes(free)} livres de ${formatBytes(hardware.totalDiskBytes)}`
          : '—',
      },
      { label: 'Endereço na rede', value: hardware.localIp ?? '—' },
      { label: 'Endereço físico (MAC)', value: hardware.macAddress ?? '—' },
      { label: 'Ligada há', value: formatDuration(hardware.uptimeSeconds) },
      { label: 'Versão do agente', value: computer.agentVersion ?? '—' },
    ];
  }

  /** Quanto durou o episódio, em palavras — ou que ele ainda está acontecendo. */
  export function alertDurationLabel(alert: ComputerAlert): string {
    const seconds = alertDurationSeconds(alert.startedAt, alert.recoveredAt);

    return seconds === null ? 'Acontecendo agora' : formatDuration(seconds);
  }

  export function metricLabel(metric: AlertMetric): string {
    return alertMetricLabel(metric);
  }

  /**
   * O tom do cartão da nota, a partir da situação de saúde.
   *
   * O tom do selo e o do cartão saem da MESMA fonte: com dois mapas, a mesma máquina
   * apareceria vermelha no selo e amarela no cartão, e ninguém saberia qual acreditar.
   */
  const CARD_TONES = { good: 'success', attention: 'warning', critical: 'danger' } as const;
</script>

<script lang="ts">
  import Archive from '@lucide/svelte/icons/archive';
  import ArchiveRestore from '@lucide/svelte/icons/archive-restore';
  import Building2 from '@lucide/svelte/icons/building-2';
  import CircleCheck from '@lucide/svelte/icons/circle-check';
  import Cpu from '@lucide/svelte/icons/cpu';
  import Download from '@lucide/svelte/icons/download';
  import HardDrive from '@lucide/svelte/icons/hard-drive';
  import LockKeyhole from '@lucide/svelte/icons/lock-keyhole';
  import LockKeyholeOpen from '@lucide/svelte/icons/lock-keyhole-open';
  import MemoryStick from '@lucide/svelte/icons/memory-stick';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import UserRound from '@lucide/svelte/icons/user-round';
  import StickyNote from '@lucide/svelte/icons/sticky-note';
  import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
  import KeyRound from '@lucide/svelte/icons/key-round';
  import Pencil from '@lucide/svelte/icons/pencil';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import Undo2 from '@lucide/svelte/icons/undo-2';
  import Wrench from '@lucide/svelte/icons/wrench';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';

  import BackButton from '$lib/components/azuos-back-button/azuos-back-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import ComputerLivePanel from '../azuos-computer-live-panel/azuos-computer-live-panel.svelte';
  import ComputerProcessTable from '../azuos-computer-process-table/azuos-computer-process-table.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import PageHeader from '$lib/components/azuos-page-header/azuos-page-header.svelte';
  import PaginationBar from '$lib/components/azuos-pagination-bar/azuos-pagination-bar.svelte';
  import ContentCard from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import StatCardGrid from '$lib/components/azuos-stat-card-grid/azuos-stat-card-grid.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import TableViewToggle from '$lib/components/azuos-table-view-toggle/azuos-table-view-toggle.svelte';
  import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    TableText,
  } from '$lib/components/azuos-table/azuos-table';
  import UsageChart from '../azuos-usage-chart/azuos-usage-chart.svelte';
  import ComputerBlockDialog from '../azuos-computer-block-dialog/azuos-computer-block-dialog.svelte';
  import ComputerDisposalDialog from '$lib/components/azuos-computer-disposal-dialog/azuos-computer-disposal-dialog.svelte';
  import { Skeleton } from '$lib/components/azuos-skeleton/azuos-skeleton';
  import { personDisplayNameOf } from '$lib/hooks/use-people-directory/people-directory.svelte';
  import { useTableViewModel } from '$lib/hooks/use-table-view/use-table-view.svelte';
  import { cn } from '$lib/utils/cn';
  import { formatDateTime } from '$lib/utils/format-date';
  import MaintenanceScheduleCard from '../azuos-maintenance-schedule-card/azuos-maintenance-schedule-card.svelte';
  import { formatPercent, formatTimeAgo } from '$lib/utils/format-machine';

  /* O prop precisa de outro nome aqui dentro: um binding local chamado `state` faz o
     compilador ler `$state(...)` como inscrição numa store `state`, em vez da rune. */
  let { data, state: viewState, actions }: AzuosComputerDetailViewProps = $props();

  const tableView = useTableViewModel();

  const computer = $derived(data.computer);
  const facts = $derived(hardwareFacts(computer));
  const lastSample = $derived(data.samples.at(-1) ?? null);
  const live = $derived(data.live);

  /* "Vista há 2 h · 22/09/2026 14:00": quando a máquina deu notícia pela última vez. */
  const seenLabel = $derived(
    computer.lastSeenAt
      ? `${formatTimeAgo(computer.lastSeenAt)} · ${formatDateTime(computer.lastSeenAt)}`
      : formatTimeAgo(computer.lastSeenAt),
  );

  /* Os cartões do alto leem daqui, e não da última amostra: ver `nowReadingOf`. */
  const now = $derived(nowReadingOf(live, lastSample));
  const nowSuffix = $derived(now.isLive ? 'agora' : 'na última leitura');

  const points = $derived(
    data.samples.map((sample) => ({
      at: sample.sampledAt,
      cpuPercent: sample.cpuPercent,
      memoryPercent: sample.memoryPercent,
      diskPercent: sample.diskPercent,
    })),
  );

  /* Qual pergunta está na frente da tela. É estado VISUAL: não é dado, é qual peça está
     aberta — por isso pode morar aqui (CONTRIBUTING §3). */
  let pending = $state<
    'archive' | 'unarchive' | 'unblock' | 'token' | 'block' | 'dispose' | 'restore' | null
  >(null);

  /* Máquina descartada é SÓ LEITURA: editar, bloquear ou gerar token nela seria mexer no
     passado — o cadastro precisa continuar contando o que ela era quando saiu. */
  const disposed = $derived(isDisposed(computer));
  /* O prazo da preventiva sai do próprio histórico da ficha: é ele que a pessoa está vendo
     logo abaixo, então a conta bate com o que está na tela. */
  const lastPreventiveAt = $derived(lastPreventiveAtOf(data.maintenances));

  /* Baixar não pede confirmação: não muda nada na máquina, só entrega o arquivo. */
  function selectMenuAction(id: string): void {
    if (id === 'installer') {
      if (!viewState?.isDownloadingInstaller) actions.onDownloadInstaller?.();
      return;
    }
    pending = id as typeof pending;
  }

  function confirmPending(): void {
    if (pending === 'archive') actions.onArchivedChange(true);
    if (pending === 'unarchive') actions.onArchivedChange(false);
    if (pending === 'unblock') actions.onBlockedChange(false);
    if (pending === 'token') actions.onRegenerateToken();
    if (pending === 'restore') actions.onRestore();

    pending = null;
  }
</script>

<!-- Carregando, o bloco mostra linhas-esqueleto do tamanho de um item da lista: a ficha não pula
     quando o histórico chega. O rótulo diz O QUE está carregando, para o leitor de tela. -->
{#snippet loading(label: string)}
  <div role="status" aria-label={label} aria-busy="true" class="flex flex-col gap-3 py-1">
    {#each [0, 1, 2] as row (row)}
      <div class="flex items-start justify-between gap-3">
        <div class="flex flex-1 flex-col gap-1.5">
          <Skeleton class="h-4 w-2/3" />
          <Skeleton class="h-3 w-1/3" />
        </div>
        <Skeleton class="h-5 w-16" />
      </div>
    {/each}
  </div>
{/snippet}

<div class="flex w-full flex-col gap-6">
  <BackButton data={{ destination: data.backDestination ?? 'Máquinas' }} actions={{ onClick: actions.onBack }} />

  <!-- O molde da tela: o cabeçalho (nome e ações) vem solto, sobre o fundo; a identificação é
       o primeiro bloco, num card de conteúdo — e não o cabeçalho dentro de um card. -->
  <PageHeader
    data={{
      title: computer.displayName?.trim() || computer.hardware?.hostname?.trim() || computer.name,
      description: computer.hardware?.hostname?.trim() || computer.name,
    }}
  >
      {#if disposed}
        <ActionButton
          data={{ label: 'Devolver para Máquinas' }}
          ui={{ variant: 'secondary', icon: Undo2 }}
          state={{ isDisabled: viewState?.isSaving }}
          actions={{ onClick: () => (pending = 'restore') }}
        />
      {:else}
        <ActionButton
          data={{ label: 'Editar identificação' }}
          ui={{ variant: 'primary', icon: Pencil }}
          state={{ isDisabled: viewState?.isSaving }}
          actions={{ onClick: actions.onEdit }}
        />
        {#if !computer.isArchived}
          <ActionButton
            data={{ label: 'Transferir' }}
            ui={{ variant: 'secondary', icon: ArrowLeftRight }}
            state={{ isDisabled: viewState?.isSaving }}
            actions={{ onClick: actions.onTransfer }}
          />
        {/if}
        <ActionMenu
          data={{ label: 'Mais ações', items: [
            ...(actions.onDownloadInstaller ? [{ id: 'installer', label: viewState?.isDownloadingInstaller ? 'Montando o instalador…' : 'Baixar instalador (.zip)', icon: Download }] : []),
            { id: 'token', label: 'Gerar token novo', icon: KeyRound },
            { id: computer.isBlocked ? 'unblock' : 'block', label: computer.isBlocked ? 'Desbloquear' : 'Bloquear', icon: computer.isBlocked ? LockKeyholeOpen : LockKeyhole },
            { id: computer.isArchived ? 'unarchive' : 'archive', label: computer.isArchived ? 'Tirar do arquivo' : 'Arquivar', icon: computer.isArchived ? ArchiveRestore : Archive },
            ...(!computer.isArchived ? [{ id: 'dispose', label: 'Descartar', icon: Trash2, isDestructive: true, separatorBefore: true }] : []),
          ] }}
          state={{ isDisabled: viewState?.isSaving }}
          actions={{ onSelect: selectMenuAction }}
        />
      {/if}
  </PageHeader>

  <ContentCard
    data={{ label: 'Identificação', title: 'Identificação', meta: `Vista ${seenLabel}` }}
    ui={{ icon: Building2, iconTone: 'brand', className: 'min-w-0' }}
  >
    {#snippet body()}
    <dl class="grid gap-4 sm:grid-cols-2">
      <div class="flex min-w-0 items-start gap-2.5">
        <Building2 class="text-ink-500 mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div class="min-w-0">
          <dt class="text-ink-500 text-xs">Departamento</dt>
          <dd class="text-ink-900 mt-0.5 text-sm font-medium break-words">{computerDepartmentLabel(computer)}</dd>
        </div>
      </div>
      <div class="flex min-w-0 items-start gap-2.5">
        <UserRound class="text-ink-500 mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <div class="min-w-0">
          <dt class="text-ink-500 text-xs">Responsável</dt>
          <dd class="text-ink-900 mt-0.5 text-sm font-medium break-words">{computerResponsibleLabel(computer)}</dd>
        </div>
      </div>
      {#if computer.notes}
        <!-- A observação guarda também o responsável, o departamento e o local antigos, das
             migrações ("… anterior: <nome>"): as quebras de linha ficam, uma informação por linha. -->
        <div class="flex min-w-0 items-start gap-2.5 sm:col-span-2">
          <StickyNote class="text-ink-500 mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <div class="min-w-0">
            <dt class="text-ink-500 text-xs">Observação</dt>
            <dd class="text-ink-900 mt-0.5 text-sm font-medium break-words whitespace-pre-line">{computer.notes}</dd>
          </div>
        </div>
      {/if}
    </dl>

    <div class="flex flex-wrap items-center gap-2 pb-1">
      <StatusBadge
        data={{ label: healthStatusLabel(computer.healthStatus) }}
        ui={{ tone: healthStatusTone(computer.healthStatus) }}
      />
      {#if disposed && computer.disposalType}
        <StatusBadge
          data={{ label: `Descartada · ${disposalTypeLabel(computer.disposalType)}` }}
          ui={{ tone: disposalTypeTone(computer.disposalType) }}
        />
      {/if}
      {#if computer.isArchived}
        <StatusBadge data={{ label: 'Arquivada' }} ui={{ tone: 'neutral' }} />
      {/if}
      {#if computer.isBlocked}
        <StatusBadge data={{ label: 'Bloqueada' }} ui={{ tone: 'danger' }} />
      {/if}
      {#if computer.isOnline}
        <StatusBadge data={{ label: 'Online' }} ui={{ tone: 'success' }} />
      {:else}
        <StatusBadge data={{ label: 'Offline' }} ui={{ tone: 'neutral' }} />
      {/if}
    </div>
    {/snippet}
  </ContentCard>

  <!-- A falha de uma AÇÃO aparece aqui em cima, em vermelho, e fica até resolver: gravação
       que falha calada vira "o sistema não salva" (CONTRIBUTING §15). -->
  {#if viewState?.actionError}
    <ErrorState data={{ title: 'Não consegui salvar', message: viewState.actionError }} />
  {/if}
  {#if viewState?.installerError}
    <ErrorState data={{ title: 'Não consegui montar o instalador', message: viewState.installerError }} />
  {/if}

  {#if disposed && computer.disposalType}
    <p class="text-ink-700 bg-muted rounded-box px-3 py-2 text-sm">
      <span class="font-semibold">
        Fora de uso ({disposalTypeLabel(computer.disposalType)}) desde
        {formatDateTime(computer.disposedAt)}{computer.disposalReason ? ': ' : '.'}
      </span>{#if computer.disposalReason}{computer.disposalReason}{/if}
    </p>
  {/if}

  {#if computer.isBlocked && computer.blockReason}
    <p
      class="text-ink-700 rounded-box bg-muted px-3 py-2 text-sm"
    >
      <span class="font-semibold">Motivo do bloqueio:</span>
      {computer.blockReason}
    </p>
  {/if}

  <!-- O próximo compromisso de manutenção vem antes dos números: é a única coisa da ficha com
       data marcada, e o que pede ação primeiro. Máquina fora de uso não tem compromisso. -->
  {#if !disposed}
    <MaintenanceScheduleCard
      data={{ schedule: data.schedule ?? null, lastPreventiveAt }}
      state={{
        isLoading: viewState?.isScheduleLoading || viewState?.isMaintenancesLoading,
        isCancelling: viewState?.isCancellingSchedule,
        error: viewState?.scheduleError,
      }}
      actions={{
        onSchedule: actions.onScheduleMaintenance,
        onCancel: actions.onCancelSchedule,
        onRegister: actions.onRegisterMaintenance,
      }}
    />
  {/if}

  <StatCardGrid ui={{ className: 'lg:grid-cols-2 xl:grid-cols-4' }}>
    <ContentCard data={{ label: 'Condição dos recursos', title: 'Condição dos recursos', meta: 'Começa em 100 pontos. Perde 12 por aviso de atenção (RAM instalada abaixo de 8 GB, menos de 10% do disco livre ou mais de 30 dias sem reiniciar) e 25 por aviso crítico (menos de 5% do disco livre). Picos de uso de CPU e RAM aparecem nos alertas, mas não alteram esta pontuação.', highlight: { value: `${computer.healthScore}/100`, hint: 'Capacidade e condição da máquina' } }} ui={{ icon: ShieldCheck, iconTone: CARD_TONES[computer.healthStatus], className: '[&>div:last-child]:flex-col [&>div:last-child]:items-start' }} />
    <!-- O rótulo muda junto com a origem do número: com o agente ligado é "agora"; com ele
         fora do ar vira "na última leitura", porque é o que o número é. Um cartão que diz
         "agora" em cima de um retrato de minutos atrás faz decidir errado. -->
    <ContentCard data={{ label: `Processador ${nowSuffix}`, title: `Processador ${nowSuffix}`, highlight: { value: formatPercent(now.cpuPercent), hint: 'Uso total do processador' } }} ui={{ icon: Cpu, iconTone: 'info', className: '[&>div:last-child]:flex-col [&>div:last-child]:items-start' }} state={{ isLoading: viewState?.isSamplesLoading }} />
    <ContentCard data={{ label: `Memória ${nowSuffix}`, title: `Memória ${nowSuffix}`, highlight: { value: formatPercent(now.memoryPercent), hint: live ? `${formatBytes(live.memory.usedBytes)} de ${formatBytes(live.memory.totalBytes)}` : 'Memória em uso' } }} ui={{ icon: MemoryStick, iconTone: 'info', className: '[&>div:last-child]:flex-col [&>div:last-child]:items-start' }} state={{ isLoading: viewState?.isSamplesLoading }} />
    <ContentCard data={{ label: `Disco ${nowSuffix}`, title: `Disco ${nowSuffix}`, highlight: { value: formatPercent(now.diskPercent), hint: 'Espaço ocupado nos volumes' } }} ui={{ icon: HardDrive, iconTone: 'brand', className: '[&>div:last-child]:flex-col [&>div:last-child]:items-start' }} state={{ isLoading: viewState?.isSamplesLoading }} />
  </StatCardGrid>

  <!-- O que baixou a nota vem antes de tudo: é a razão de alguém abrir esta tela. -->
  <ContentCard data={{ label: 'O que precisa de atenção', title: 'O que precisa de atenção' }}>
{#snippet body()}
<div class="pb-1">
    {#if computer.warnings.length === 0}
      <div class="flex items-start gap-3">
        <CircleCheck class="text-success mt-0.5 size-5 shrink-0" aria-hidden="true" />
        <p class="text-ink-500 text-sm leading-relaxed">
          Nenhum aviso de condição dos recursos. Picos de uso ficam no histórico de alertas abaixo.
        </p>
      </div>
    {:else}
      <ul class="flex flex-col gap-2">
        {#each computer.warnings as warning, index (index)}
          <li class="flex items-start gap-2 text-sm">
            <StatusBadge
              data={{ label: warning.severity === 'critical' ? 'Crítico' : 'Atenção' }}
              ui={{ tone: warning.severity === 'critical' ? 'danger' : 'warning', size: 'sm' }}
            />
            <span class="text-ink-700 break-words">{warning.message}</span>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'O que está acontecendo agora', title: 'O que está acontecendo agora', meta: live ? `Lido ${formatTimeAgo(live.receivedAt)}` : null }}>
{#snippet body()}
<div class="pb-1">
    <ComputerLivePanel data={{ live }} state={{ isLoading: viewState?.isLiveLoading }} />
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Aplicativos que mais pesam', title: 'Aplicativos que mais pesam' }}>
{#snippet body()}
<div class="pb-1">
    <ComputerProcessTable
      data={{ processes: live?.processes ?? [] }}
      state={{ isLoading: viewState?.isLiveLoading }}
    />
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Uso das últimas 24 horas', title: 'Uso das últimas 24 horas' }}>
{#snippet body()}
<div class="pb-1">
    <UsageChart
      data={{ points }}
      state={{ isLoading: viewState?.isSamplesLoading }}
      ui={{ emptyLabel: 'Esta máquina ainda não enviou nenhuma leitura.' }}
    />
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'O que tem dentro', title: 'O que tem dentro' }}>
{#snippet body()}
<div class="pb-1">
    <dl class="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
      {#each facts as fact (fact.label)}
        <div class="min-w-0">
          <dt class="text-ink-500 text-xs">{fact.label}</dt>
          <dd class="text-ink-900 text-sm break-words">{fact.value}</dd>
        </div>
      {/each}
    </dl>
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Alertas', title: 'Alertas' }}>
{#snippet tools()}
      {#if data.alerts.length > 0}
        <TableViewToggle />
      {/if}
    {/snippet}
{#snippet body()}
<div class="pb-1">
    
    {#if viewState?.isAlertsLoading}
      {@render loading('Carregando os alertas…')}
    {:else if data.alerts.length === 0}
      <p class="text-ink-500 text-sm">
        Nenhum alerta registrado. Um alerta abre quando a medida passa do limite e fecha quando ela
        volta ao normal.
      </p>
    {:else}
      <!-- Em lista (celular, tablet, ou quem pediu cards): uma linha por episódio, separada pelo
           fio — o bloco já é o card, e card dentro de card é proibido. -->
      <ul
        class={cn('flex flex-col divide-y', !tableView.forceCards && 'xl:hidden')}
        data-slot="alert-cards-mobile"
      >
        {#each data.alerts as alert (alert.id)}
          <li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <div class="min-w-0 flex-1">
              <p class="text-ink-900 text-sm leading-tight font-medium">{metricLabel(alert.metric)}</p>
              <p class="text-ink-500 mt-1 text-xs leading-normal break-words">
                Pico {formatPercent(alert.peakValue)} · {formatDateTime(alert.startedAt)}
                {#if alert.causeProcess}
                  · Causa provável: <span class="font-mono">{alert.causeProcess}</span>
                {/if}
              </p>
            </div>
            <div class="shrink-0 pt-0.5">
              {#if alert.recoveredAt}
                <span class="text-ink-700 text-xs">{alertDurationLabel(alert)}</span>
              {:else}
                <StatusBadge data={{ label: 'Acontecendo agora' }} ui={{ tone: 'danger', size: 'sm' }} />
              {/if}
            </div>
          </li>
        {/each}
      </ul>

      <!-- Tabela para desktop (>= xl) -->
      <div
        class={cn('overflow-x-auto', tableView.forceCards ? 'hidden' : 'hidden xl:block')}
        data-slot="alert-table-desktop"
      >
        <Table class="min-w-[620px]" containerClass="rounded-none bg-transparent shadow-none">
          <TableHeader>
            <TableRow>
              <TableHead>Medida</TableHead>
              <TableHead>Pico</TableHead>
              <TableHead>Começou</TableHead>
              <TableHead>Durou</TableHead>
              <TableHead>Causa provável</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {#each data.alerts as alert (alert.id)}
              <TableRow>
                <TableCell class="font-medium text-ink-900">{metricLabel(alert.metric)}</TableCell>
                <TableCell class="tabular-nums text-ink-700">
                  {formatPercent(alert.peakValue)}
                </TableCell>
                <TableCell class="text-ink-500 whitespace-nowrap text-xs">
                  {formatDateTime(alert.startedAt)}
                </TableCell>
                <TableCell>
                  {#if alert.recoveredAt}
                    <span class="text-ink-700 text-xs">{alertDurationLabel(alert)}</span>
                  {:else}
                    <StatusBadge
                      data={{ label: 'Acontecendo agora' }}
                      ui={{ tone: 'danger', size: 'sm' }}
                    />
                  {/if}
                </TableCell>
                <TableCell class="text-ink-500 font-mono text-xs">
                  <TableText data={{ text: alert.causeProcess, empty: '—' }} ui={{ className: 'max-w-48' }} />
                </TableCell>
              </TableRow>
            {/each}
          </TableBody>
          {#snippet footer()}
            <span>Alertas automáticos gerados pelo agente</span>
          {/snippet}
        </Table>
      </div>

      <!-- A barra diz quantos episódios existem AO TODO, e não quantos vieram nesta página:
           sem isso a lista seria cortada em silêncio (CONTRIBUTING §15). Quem pagina é o
           servidor — ver `computersApi.alerts`. -->
      <PaginationBar
        data={{
          page: data.alertPaging.page,
          pageSize: data.alertPaging.pageSize,
          total: data.alertPaging.total,
          noun: ['alerta', 'alertas'],
        }}
        state={{ isLoading: viewState?.isAlertsLoading }}
        actions={{ onPageChange: actions.onAlertPageChange }}
      />
    {/if}
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Manutenções desta máquina', title: 'Manutenções desta máquina' }}>
{#snippet tools()}
      {#if !disposed}
        <ActionButton
          data={{ label: 'Registrar manutenção' }}
          ui={{ variant: 'secondary', size: 'sm', icon: Wrench }}
          actions={{ onClick: actions.onRegisterMaintenance }}
        />
      {/if}
    {/snippet}
{#snippet body()}
<div class="pb-1">
    

    {#if viewState?.isMaintenancesLoading}
      {@render loading('Carregando as manutenções…')}
    {:else if data.maintenances.length === 0}
      <p class="text-ink-500 text-sm">
        Nada registrado ainda. É por este histórico que se enxerga quando vale trocar a máquina em
        vez de remendar.
      </p>
    {:else}
      <ul class="flex flex-col divide-y">
        {#each data.maintenances as maintenance (maintenance.id)}
          <li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <!-- Quem fez, com a foto (pelo id; o registro antigo, pelo nome). -->
            {#if maintenance.performedBy}
              <PersonAvatar
                name={maintenance.performedBy.split(',')[0]?.trim() || maintenance.performedBy}
                personId={maintenance.performedByIds?.[0] ?? null}
                ui={{ size: 'sm', className: 'mt-0.5' }}
              />
            {/if}
            <div class="min-w-0 flex-1">
              <p class="text-ink-900 text-sm break-words leading-tight">
                {maintenance.description ?? '—'}
              </p>
              <p class="text-ink-500 text-xs mt-1 break-words leading-normal">
                {formatDateTime(maintenance.performedAt)}
                {#if maintenance.performedBy}
                  · {maintenance.performedBy}
                {/if}
              </p>
            </div>
            <div class="shrink-0 pt-0.5">
              <StatusBadge
                data={{ label: maintenanceTypeLabel(maintenance.type) }}
                ui={{ tone: maintenanceTypeTone(maintenance.type), size: 'sm' }}
              />
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Chamados desta máquina', title: 'Chamados desta máquina' }}>
{#snippet body()}
<div class="pb-1">

    {#if viewState?.isTicketsLoading}
      {@render loading('Carregando os chamados…')}
    {:else if data.tickets.length === 0}
      <p class="text-ink-500 text-sm">
        Nenhum chamado aponta para esta máquina. Quem atende é que faz esse vínculo, na tela de
        Chamados.
      </p>
    {:else}
      <ul class="divide-y">
        {#each data.tickets as ticket (ticket.id)}
          <li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            <!-- Quem abriu, com a foto: o rosto acha pelo nome no diretório. -->
            <PersonAvatar name={ticket.requesterName} ui={{ size: 'sm', className: 'mt-0.5' }} />
            <div class="min-w-0 flex-1">
              <p class="text-ink-900 text-sm break-words leading-tight">
                <span class="font-mono text-xs">{ticket.protocol}</span>
                · {ticketProblemTypeLabel(ticket.problemType)}
              </p>
              <p class="text-ink-500 text-xs mt-1 break-words leading-normal">
                {ticket.requesterName} · {formatDateTime(ticket.createdAt)}
              </p>
            </div>

            <div class="shrink-0 pt-0.5">
              <StatusBadge
                data={{ label: ticketStatusLabel(ticket.status) }}
                ui={{ tone: ticketStatusTone(ticket.status), size: 'sm' }}
              />
            </div>
          </li>
        {/each}
      </ul>

      <PaginationBar
        data={{
          page: data.ticketPaging.page,
          pageSize: data.ticketPaging.pageSize,
          total: data.ticketPaging.total,
          noun: ['chamado', 'chamados'],
        }}
        state={{ isLoading: viewState?.isTicketsLoading }}
        actions={{ onPageChange: actions.onTicketPageChange }}
      />
    {/if}
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Por onde esta máquina andou', title: 'Por onde esta máquina andou' }}>
{#snippet body()}
<div class="pb-1">

    {#if viewState?.isTransfersLoading}
      {@render loading('Carregando as transferências…')}
    {:else if data.transfers.length === 0}
      <p class="text-ink-500 text-sm">
        Nenhuma transferência registrada. Ao mudar a máquina de departamento pelo botão
        "Transferir", a mudança fica guardada aqui.
      </p>
    {:else}
      <ul class="flex flex-col divide-y">
        {#each data.transfers as transfer (transfer.id)}
          <li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            {#if transfer.responsible}
              <PersonAvatar name={transfer.responsible} ui={{ size: 'sm', className: 'mt-0.5' }} />
            {/if}
            <div class="min-w-0 flex-1">
              <p class="text-ink-900 text-sm break-words leading-tight">
                {transferRouteOf(transfer)}
              </p>
              <p class="text-ink-500 text-xs mt-1 break-words leading-normal">
                {formatDateTime(transfer.createdAt)}
                {#if transfer.responsible}
                  · {transfer.responsible}
                {/if}
                {#if transfer.note}
                  · {transfer.note}
                {/if}
              </p>
            </div>
            {#if transfer.peripheralsLeftBehind > 0}
              <div class="shrink-0 pt-0.5">
                <StatusBadge
                  data={{ label: `${transfer.peripheralsLeftBehind} peça(s) ficaram` }}
                  ui={{ tone: 'neutral', size: 'sm' }}
                />
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}
</ContentCard>

  <ContentCard data={{ label: 'Peças que esta máquina recebeu', title: 'Peças que esta máquina recebeu' }}>
{#snippet body()}
<div class="pb-1">

    {#if viewState?.isPartsLoading}
      {@render loading('Carregando as peças…')}
    {:else if data.partMovements.length === 0}
      <p class="text-ink-500 text-sm">
        Nenhuma peça do estoque foi ligada a esta máquina. Ao dar baixa numa peça, escolha a
        máquina e ela aparece aqui.
      </p>
    {:else}
      <ul class="flex flex-col divide-y">
        {#each data.partMovements as movement (movement.id)}
          {@const handlerName = movement.handledBy
            ? personDisplayNameOf({
                email: movement.handledBy.includes('@') ? movement.handledBy : null,
                name: movement.handledBy,
              })
            : null}
          <li class="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0">
            {#if movement.handledBy && handlerName}
              <PersonAvatar
                name={handlerName}
                email={movement.handledBy.includes('@') ? movement.handledBy : null}
                ui={{ size: 'sm', className: 'mt-0.5' }}
              />
            {/if}
            <div class="min-w-0 flex-1">
              <p class="text-ink-900 text-sm break-words leading-tight">{movement.partName}</p>
              <p class="text-ink-500 text-xs mt-1 break-words leading-normal">
                {formatDateTime(movement.createdAt)}
                {#if handlerName}
                  · {handlerName}
                {/if}
                {#if movement.note}
                  · {movement.note}
                {/if}
              </p>
            </div>
            <div class="shrink-0 pt-0.5">
              <StatusBadge
                data={{ label: `${movementTypeLabel(movement.type)} · ${movement.quantity}` }}
                ui={{ tone: movementTypeTone(movement.type), size: 'sm' }}
              />
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
{/snippet}
</ContentCard>
</div>

<ConfirmDialog
  data={{
    title: 'Arquivar esta máquina?',
    description: `${computer.hardware?.hostname?.trim() || computer.name} sai das listas do dia a dia, mas nada é apagado: o histórico dela continua aqui e ela pode voltar quando quiser.`,
    confirmLabel: 'Arquivar',
    confirmingLabel: 'Arquivando…',
  }}
  ui={{ tone: 'danger' }}
  state={{ isOpen: pending === 'archive', isConfirming: viewState?.isSaving }}
  actions={{ onConfirm: confirmPending, onCancel: () => (pending = null) }}
/>

<ConfirmDialog
  data={{
    title: 'Tirar esta máquina do arquivo?',
    description: `${computer.hardware?.hostname?.trim() || computer.name} volta a aparecer nas listas do dia a dia.`,
    confirmLabel: 'Tirar do arquivo',
    confirmingLabel: 'Salvando…',
  }}
  state={{ isOpen: pending === 'unarchive', isConfirming: viewState?.isSaving }}
  actions={{ onConfirm: confirmPending, onCancel: () => (pending = null) }}
/>

<ConfirmDialog
  data={{
    title: 'Desbloquear esta máquina?',
    description: `O agente de ${computer.hardware?.hostname?.trim() || computer.name} volta a ser aceito na próxima tentativa de conexão, e a máquina volta a enviar leituras.`,
    confirmLabel: 'Desbloquear',
    confirmingLabel: 'Salvando…',
  }}
  state={{ isOpen: pending === 'unblock', isConfirming: viewState?.isSaving }}
  actions={{ onConfirm: confirmPending, onCancel: () => (pending = null) }}
/>

<ConfirmDialog
  data={{
    title: 'Gerar um token novo?',
    description: `O token atual para de funcionar na hora, e o agente instalado em ${computer.hardware?.hostname?.trim() || computer.name} vai parar de enviar até ser reconfigurado com o código novo.`,
    confirmLabel: 'Gerar token novo',
    confirmingLabel: 'Gerando…',
  }}
  ui={{ tone: 'danger' }}
  state={{ isOpen: pending === 'token', isConfirming: viewState?.isSaving }}
  actions={{ onConfirm: confirmPending, onCancel: () => (pending = null) }}
/>

<ConfirmDialog
  data={{
    title: 'Devolver esta máquina para Máquinas?',
    description: `${computer.hardware?.hostname?.trim() || computer.name} volta para as listas do dia a dia, e o motivo do descarte é apagado. O histórico dela continua inteiro.`,
    confirmLabel: 'Devolver para Máquinas',
    confirmingLabel: 'Devolvendo…',
  }}
  state={{ isOpen: pending === 'restore', isConfirming: viewState?.isSaving }}
  actions={{ onConfirm: confirmPending, onCancel: () => (pending = null) }}
/>

<ComputerDisposalDialog
  data={{
    computerName: computer.hardware?.hostname?.trim() || computer.name,
    reasons: data.disposalReasons,
  }}
  state={{
    isOpen: pending === 'dispose',
    isConfirming: viewState?.isSaving,
    isCreatingReason: viewState?.isCreatingDisposalReason,
    reasonError: viewState?.disposalReasonError,
  }}
  actions={{
    onConfirm: (input) => {
      actions.onDispose(input);
      pending = null;
    },
    onCreateReason: actions.onCreateDisposalReason,
    onCancel: () => (pending = null),
  }}
/>

<ComputerBlockDialog
  data={{ computerName: computer.hardware?.hostname?.trim() || computer.name }}
  state={{ isOpen: pending === 'block', isConfirming: viewState?.isSaving }}
  actions={{
    onConfirm: (reason: string) => {
      actions.onBlockedChange(true, reason);
      pending = null;
    },
    onCancel: () => (pending = null),
  }}
/>
