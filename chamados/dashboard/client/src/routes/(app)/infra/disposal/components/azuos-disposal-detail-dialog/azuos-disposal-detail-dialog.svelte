<!--
  @component
  DETALHES DO ITEM DESCARTADO — abre ao clicar em qualquer card ou linha do Descarte e exibe o
  máximo de dados e metadados do registro: descarte, observação completa, máquina vinculada
  (hardware, rede, responsável, notas), peça do estoque (categoria, condição, saldos) e chamado
  vinculado (protocolo, situação, solicitante, responsável, descrição).

  Função pura de props: não busca na API e não navega.
-->
<script lang="ts" module>
  import { computerKindLabel } from '@template/shared/domain/computer-kind.util';
  import {
    disposalOriginLabel,
    disposalOriginTone,
    disposalTypeLabel,
    disposalTypeTone,
  } from '@template/shared/domain/disposal.util';
  import {
    partCategoryLabel,
    partConditionLabel,
    partConditionTone,
  } from '@template/shared/domain/part-catalog.util';
  import {
    ticketDepartmentLabel,
    ticketProblemTypeLabel,
  } from '@template/shared/domain/ticket-catalog.util';
  import {
    ticketPriorityLabel,
    ticketPriorityTone,
    ticketStatusLabel,
    ticketStatusTone,
  } from '@template/shared/domain/ticket-status.util';
  import {
    type DisposalComputerMeta,
    type DisposalEntry,
    type DisposalPartMeta,
    type DisposalTicketMeta,
  } from '@template/shared/schemas/disposal.schema';

  import {
    personDisplayNameOf,
    personIdByEmail,
  } from '$lib/hooks/use-people-directory/people-directory.svelte';
  import { formatDateTime } from '$lib/utils/format-date';
  import { formatBytes } from '$lib/utils/format-machine';

  export type AzuosDisposalDetailDialogProps = {
    data: {
      entry: DisposalEntry | null;
    };
    state?: {
      canRegister?: boolean;
    };
    actions: {
      onClose: () => void;
      onOpenComputer?: (computerId: number) => void;
      onOpenTicket?: (ticketId: number) => void;
      onOpenParts?: () => void;
      onEdit?: (entry: DisposalEntry) => void;
      onAskRestore?: (entry: DisposalEntry) => void;
    };
  };

  export type DetailFact = {
    label: string;
    value: string;
    person?: { name: string; id?: string | null; email?: string | null };
    isMono?: boolean;
  };

  const PLATFORM_LABELS: Record<string, string> = {
    windows: 'Windows',
    linux: 'Linux',
    darwin: 'macOS',
  };

  function pushFact(
    facts: DetailFact[],
    label: string,
    value: string | null | undefined,
    extra: Partial<Pick<DetailFact, 'person' | 'isMono'>> = {},
  ): void {
    const clean = value?.trim();
    if (!clean) return;
    facts.push({ label, value: clean, ...extra });
  }

  function buildPerson(
    raw: string | null | undefined,
    id?: string | null,
  ): { name: string; id: string | null; email: string | null } | null {
    const clean = raw?.trim() ?? '';
    const email = clean.includes('@') ? clean : null;
    const resolvedId = id ?? personIdByEmail(email);
    const name = personDisplayNameOf({ id: resolvedId, email, name: clean }) || clean;

    return name ? { name, id: resolvedId, email } : null;
  }

  function pushPersonFact(
    facts: DetailFact[],
    label: string,
    raw: string | null | undefined,
    id?: string | null,
  ): void {
    const person = buildPerson(raw, id);
    if (!person) return;
    facts.push({ label, value: person.name, person });
  }

  function isDistinctCode(code: string | null, categoryLabel: string | null): boolean {
    const clean = code?.trim();
    if (!clean) return false;
    if (!categoryLabel) return true;

    return clean.toLocaleLowerCase('pt-BR') !== categoryLabel.toLocaleLowerCase('pt-BR');
  }

  function osLabelOf(meta: DisposalComputerMeta): string | null {
    if (meta.os?.trim()) return meta.os.trim();
    const platform = meta.platform?.trim().toLowerCase();

    return platform ? (PLATFORM_LABELS[platform] ?? meta.platform) : null;
  }

  /** Os dados gerais do descarte, omitindo campos vazios ou redundantes. */
  export function disposalGeneralFacts(entry: DisposalEntry): DetailFact[] {
    const categoryLabel = entry.category ? partCategoryLabel(entry.category) : null;
    const facts: DetailFact[] = [
      { label: 'Origem', value: disposalOriginLabel(entry.origin) },
      { label: 'Motivo', value: disposalTypeLabel(entry.type) },
      { label: 'Quantidade', value: `${entry.quantity} un.` },
      { label: 'Descartado em', value: formatDateTime(entry.disposedAt) },
    ];
    if (isDistinctCode(entry.code, categoryLabel)) {
      pushFact(facts, 'Código / referência', entry.code, { isMono: entry.origin === 'computer' });
    }
    pushFact(facts, 'Categoria', categoryLabel);
    pushFact(facts, 'Departamento', entry.department);
    pushPersonFact(facts, 'Responsável', entry.responsibleName, entry.responsibleId);
    pushPersonFact(facts, 'Registrado por', entry.createdBy);
    if (entry.updatedAt) pushFact(facts, 'Última alteração', formatDateTime(entry.updatedAt));
    if (entry.updatedBy && entry.updatedBy !== entry.createdBy) {
      pushPersonFact(facts, 'Alterado por', entry.updatedBy);
    }
    facts.push({ label: 'Registro interno', value: entry.key, isMono: true });

    return facts;
  }

  /** Metadados de hardware, rede e identificação da máquina. */
  export function disposalComputerFacts(meta: DisposalComputerMeta): DetailFact[] {
    const facts: DetailFact[] = [];
    pushFact(facts, 'Nome de exibição', meta.displayName);
    pushFact(facts, 'Hostname', meta.name, { isMono: true });
    pushFact(facts, 'Tipo', meta.kind ? computerKindLabel(meta.kind) : null);
    pushFact(facts, 'Departamento', meta.department);
    pushPersonFact(facts, 'Responsável', meta.responsibleName, meta.responsibleId);
    pushFact(facts, 'Sistema operacional', osLabelOf(meta));
    pushFact(facts, 'Processador', meta.cpuModel);
    if (meta.totalMemoryBytes) {
      pushFact(facts, 'Memória RAM', formatBytes(meta.totalMemoryBytes));
    }
    if (meta.totalDiskBytes) {
      pushFact(facts, 'Disco total', formatBytes(meta.totalDiskBytes));
    }
    pushFact(facts, 'IP local', meta.localIp, { isMono: true });
    pushFact(facts, 'Endereço MAC', meta.macAddress, { isMono: true });
    pushFact(facts, 'Agente', meta.agentVersion, { isMono: true });
    if (meta.lastSeenAt) {
      pushFact(facts, 'Última comunicação', formatDateTime(meta.lastSeenAt));
    }

    return facts;
  }

  /** Metadados da peça do Estoque e da baixa registrada. */
  export function disposalPartFacts(meta: DisposalPartMeta): DetailFact[] {
    const facts: DetailFact[] = [
      { label: 'Peça no estoque', value: meta.name },
      { label: 'Categoria', value: partCategoryLabel(meta.category) },
      { label: 'Condição', value: partConditionLabel(meta.condition) },
      { label: 'Saldo atual no estoque', value: `${meta.balance} un.` },
    ];
    if (meta.balanceAfter !== null) {
      facts.push({ label: 'Saldo logo após a baixa', value: `${meta.balanceAfter} un.` });
    }
    pushPersonFact(facts, 'Manuseado por', meta.handledBy);

    return facts;
  }

  /** Metadados do chamado vinculado ao descarte. */
  export function disposalTicketFacts(meta: DisposalTicketMeta): DetailFact[] {
    const facts: DetailFact[] = [
      { label: 'Protocolo', value: meta.protocol, isMono: true },
    ];
    pushPersonFact(facts, 'Solicitante', meta.requesterName);
    pushFact(facts, 'Departamento', ticketDepartmentLabel(meta.department));
    pushFact(facts, 'Tipo de problema', ticketProblemTypeLabel(meta.problemType));
    pushFact(facts, 'Aberto em', formatDateTime(meta.createdAt));
    pushPersonFact(facts, 'Responsável pelo atendimento', meta.assignee);

    return facts;
  }

  function revertLabelOf(entry: DisposalEntry): string {
    if (entry.origin === 'computer') return 'Voltar para Máquinas';
    if (entry.origin === 'part') return 'Estornar para o estoque';

    return 'Remover do descarte';
  }
</script>

<script lang="ts">
  import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
  import Monitor from '@lucide/svelte/icons/monitor';
  import Package from '@lucide/svelte/icons/package';
  import Pencil from '@lucide/svelte/icons/pencil';
  import TicketIcon from '@lucide/svelte/icons/ticket';
  import Undo2 from '@lucide/svelte/icons/undo-2';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import {
    Dialog,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from '$lib/components/azuos-dialog/azuos-dialog';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import DialogContent from '$lib/components/azuos-responsive-dialog-content/azuos-responsive-dialog-content.svelte';
  import StatusBadge from '$lib/components/azuos-status-badge/azuos-status-badge.svelte';
  import { cn } from '$lib/utils/cn';

  let { data, state: dialogState, actions }: AzuosDisposalDetailDialogProps = $props();

  const entry = $derived(data.entry);
  const canWrite = $derived(dialogState?.canRegister !== false);
  const generalFacts = $derived(entry ? disposalGeneralFacts(entry) : []);
  const computerFacts = $derived(entry?.computerMeta ? disposalComputerFacts(entry.computerMeta) : []);
  const partFacts = $derived(entry?.partMeta ? disposalPartFacts(entry.partMeta) : []);
  const ticketFacts = $derived(entry?.ticketMeta ? disposalTicketFacts(entry.ticketMeta) : []);
</script>

{#snippet factGrid(facts: DetailFact[])}
  <dl class="grid grid-cols-1 gap-x-8 gap-y-4 sm:grid-cols-2">
    {#each facts as fact (fact.label)}
      <div class="min-w-0">
        <dt class="text-muted-foreground text-xs font-medium">{fact.label}</dt>
        <dd
          class={cn(
            'text-foreground mt-1 min-w-0 text-sm wrap-anywhere',
            fact.isMono && 'font-mono text-xs',
          )}
        >
          {#if fact.person}
            <div class="flex min-w-0 items-center gap-2">
              <PersonAvatar
                name={fact.person.name}
                personId={fact.person.id ?? null}
                email={fact.person.email ?? null}
                ui={{ size: 'sm' }}
              />
              <span class="min-w-0 flex-1 wrap-anywhere">{fact.value}</span>
            </div>
          {:else}
            {fact.value}
          {/if}
        </dd>
      </div>
    {/each}
  </dl>
{/snippet}

{#if entry}
  <Dialog
    open={true}
    onOpenChange={(isOpen: boolean) => (isOpen ? undefined : actions.onClose())}
  >
    <DialogContent class="max-h-[88vh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <div class="flex flex-wrap items-center gap-2 pr-8">
          <StatusBadge
            data={{ label: disposalOriginLabel(entry.origin) }}
            ui={{ tone: disposalOriginTone(entry.origin), size: 'sm' }}
          />
          <StatusBadge
            data={{ label: disposalTypeLabel(entry.type) }}
            ui={{ tone: disposalTypeTone(entry.type), size: 'sm' }}
          />
          {#if entry.quantity > 1}
            <StatusBadge data={{ label: `${entry.quantity} un.` }} ui={{ tone: 'neutral', size: 'sm' }} />
          {/if}
          {#if entry.archive}
            <StatusBadge data={{ label: 'Estornado' }} ui={{ tone: 'neutral', size: 'sm' }} />
          {/if}
        </div>
        <DialogTitle class="mt-1 break-words">{entry.name}</DialogTitle>
        <DialogDescription>
          Detalhes completos e metadados do registro de descarte.
        </DialogDescription>
      </DialogHeader>

      <div class="divide-border flex min-w-0 flex-col divide-y">
        <section class="flex min-w-0 flex-col gap-3.5 pb-5" aria-label="Dados do descarte">
          <h3 class="text-foreground text-sm font-semibold">Dados do descarte</h3>
          {@render factGrid(generalFacts)}

          <div class="rounded-box bg-muted px-3.5 py-3">
            <span class="text-muted-foreground block text-xs font-medium">Observação</span>
            <p class="text-foreground mt-1 text-sm wrap-anywhere whitespace-pre-line">
              {entry.reason?.trim() || 'Sem observação registrada.'}
            </p>
          </div>
        </section>

        {#if entry.computerMeta || entry.computerId}
          <section class="flex min-w-0 flex-col gap-3.5 py-5" aria-label="Metadados da máquina">
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 items-center gap-2">
                <Monitor class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <h3 class="text-foreground text-sm font-semibold">
                  {entry.origin === 'computer' ? 'Metadados da máquina descartada' : 'Máquina relacionada'}
                </h3>
              </div>
              {#if entry.computerId && actions.onOpenComputer}
                <ActionButton
                  data={{ label: 'Abrir ficha da máquina' }}
                  ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
                  actions={{ onClick: () => actions.onOpenComputer?.(entry.computerId!) }}
                />
              {/if}
            </div>

            {#if computerFacts.length > 0}
              {@render factGrid(computerFacts)}
            {:else if entry.computerLabel}
              <p class="text-foreground text-sm wrap-anywhere">{entry.computerLabel}</p>
            {/if}

            {#if entry.computerMeta?.notes}
              <div class="rounded-box bg-muted px-3.5 py-3">
                <span class="text-muted-foreground block text-xs font-medium">Notas da máquina</span>
                <p class="text-foreground mt-1 text-sm wrap-anywhere whitespace-pre-line">
                  {entry.computerMeta.notes}
                </p>
              </div>
            {/if}
          </section>
        {/if}

        {#if entry.partMeta || entry.partId}
          <section class="flex min-w-0 flex-col gap-3.5 py-5" aria-label="Metadados do estoque">
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <Package class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <h3 class="text-foreground text-sm font-semibold">
                  {entry.origin === 'part' ? 'Metadados da peça do estoque' : 'Peça do estoque relacionada'}
                </h3>
                {#if entry.partMeta}
                  <StatusBadge
                    data={{ label: partConditionLabel(entry.partMeta.condition) }}
                    ui={{ tone: partConditionTone(entry.partMeta.condition), size: 'sm' }}
                  />
                {/if}
              </div>
              {#if actions.onOpenParts}
                <ActionButton
                  data={{ label: 'Abrir no Estoque' }}
                  ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
                  actions={{ onClick: actions.onOpenParts }}
                />
              {/if}
            </div>

            {#if partFacts.length > 0}
              {@render factGrid(partFacts)}
            {:else if entry.partName}
              <p class="text-foreground text-sm wrap-anywhere">{entry.partName}</p>
            {/if}
          </section>
        {/if}

        {#if entry.ticketMeta || entry.ticketId}
          <section class="flex min-w-0 flex-col gap-3.5 py-5 last:pb-1" aria-label="Chamado vinculado">
            <div class="flex min-w-0 flex-wrap items-center justify-between gap-2">
              <div class="flex min-w-0 flex-wrap items-center gap-2">
                <TicketIcon class="text-muted-foreground size-4 shrink-0" aria-hidden="true" />
                <h3 class="text-foreground text-sm font-semibold">
                  Chamado vinculado{entry.ticketProtocol ? ` · ${entry.ticketProtocol}` : ''}
                </h3>
                {#if entry.ticketMeta}
                  <StatusBadge
                    data={{ label: ticketStatusLabel(entry.ticketMeta.status) }}
                    ui={{ tone: ticketStatusTone(entry.ticketMeta.status), size: 'sm' }}
                  />
                  <StatusBadge
                    data={{ label: ticketPriorityLabel(entry.ticketMeta.priority) }}
                    ui={{ tone: ticketPriorityTone(entry.ticketMeta.priority), size: 'sm' }}
                  />
                {/if}
              </div>
              {#if entry.ticketId && actions.onOpenTicket}
                <ActionButton
                  data={{ label: `Abrir ${entry.ticketProtocol ?? 'chamado'}` }}
                  ui={{ variant: 'secondary', size: 'sm', icon: ArrowUpRight }}
                  actions={{ onClick: () => actions.onOpenTicket?.(entry.ticketId!) }}
                />
              {/if}
            </div>

            {#if ticketFacts.length > 0}
              {@render factGrid(ticketFacts)}
            {/if}

            {#if entry.ticketMeta?.description}
              <div class="rounded-box bg-muted px-3.5 py-3">
                <span class="text-muted-foreground block text-xs font-medium">Descrição do chamado</span>
                <p class="text-foreground mt-1 text-sm wrap-anywhere whitespace-pre-line">
                  {entry.ticketMeta.description}
                </p>
              </div>
            {/if}
          </section>
        {/if}
      </div>

      <DialogFooter class="flex-wrap items-center gap-2 sm:justify-between">
        <div class="flex flex-wrap gap-2">
          {#if canWrite && entry.origin === 'manual' && actions.onEdit}
            <ActionButton
              data={{ label: 'Editar' }}
              ui={{ variant: 'secondary', icon: Pencil }}
              actions={{ onClick: () => actions.onEdit?.(entry) }}
            />
          {/if}
          {#if canWrite && entry.canRevert && actions.onAskRestore}
            <ActionButton
              data={{ label: revertLabelOf(entry) }}
              ui={{ variant: 'secondary', icon: Undo2 }}
              actions={{ onClick: () => actions.onAskRestore?.(entry) }}
            />
          {/if}
        </div>
        <ActionButton
          data={{ label: 'Fechar' }}
          ui={{ variant: 'primary' }}
          actions={{ onClick: actions.onClose }}
        />
      </DialogFooter>
    </DialogContent>
  </Dialog>
{/if}
