<script lang="ts">
  import { goto } from '$app/navigation';
  import { page } from '$app/state';
  import FolderCode from '@lucide/svelte/icons/folder-code';
  import { canEditSystem } from '@template/shared/domain/system-access.util';
  import { type SoftwareProjectDeliverable } from '@template/shared/schemas/software-project.schema';

  import BackButton from '$lib/components/azuos-back-button/azuos-back-button.svelte';
  import EmptyState from '$lib/components/azuos-empty-state/azuos-empty-state.svelte';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import LoadingState from '$lib/components/azuos-loading-state/azuos-loading-state.svelte';
  import { useBackTarget } from '$lib/hooks/use-navigation-stack/use-navigation-stack.svelte';
  import { useSoftwareProjectDetailModel } from '$lib/hooks/use-software-project-detail/use-software-project-detail.svelte';
  import ProjectDetailView from '../components/azuos-project-detail-view/azuos-project-detail-view.svelte';
  import ProjectDeliverableSlot from '../project-deliverable-slot.svelte';
  import ProjectFormSlot from '../project-form-slot.svelte';

  /**
   * A rota só compõe: chama o model e entrega para a view (CONTRIBUTING §3).
   */
  const projectId = $derived(Number(page.params.id));
  const detail = useSoftwareProjectDetailModel(Number(page.params.id));
  const back = useBackTarget({ to: '/system/projects', destination: 'os projetos' });
  const canEdit = $derived(canEditSystem(page.data.user));

  let isProjectFormOpen = $state(false);
  let deliverableDialog = $state<{
    open: true;
    deliverable: SoftwareProjectDeliverable | null;
  } | null>(null);
</script>

<svelte:head>
  <title>{detail.data.project?.name ?? 'Sistema'}</title>
</svelte:head>

{#if detail.state.isMissing}
  <div class="mx-auto w-full max-w-3xl">
    <EmptyState
      data={{ title: 'Sistema não encontrado', description: 'Ele pode ter sido excluído.' }}
      ui={{ icon: FolderCode }}
    >
      <BackButton data={{ destination: back.destination }} actions={{ onClick: back.onBack }} />
    </EmptyState>
  </div>
{:else if detail.state.error}
  <div class="mx-auto w-full max-w-3xl">
    <ErrorState
      data={{ title: 'Não consegui carregar o sistema', message: detail.state.error }}
      actions={{ onRetry: detail.actions.onRetry }}
    />
  </div>
{:else if detail.state.isLoading || !detail.data.project}
  <LoadingState data={{ label: 'Carregando o sistema…' }} />
{:else}
  <ProjectDetailView
    data={{ ...detail.data, project: detail.data.project, backDestination: back.destination }}
    state={{ ...detail.state, canEdit }}
    actions={{
      onFilterChange: detail.actions.onFilterChange,
      onSync: detail.actions.onSync,
      onBack: back.onBack,
      onOpenTicket: (ticket) => goto(`/system/tickets/${ticket.id}`),
      onEditProject: canEdit ? () => (isProjectFormOpen = true) : undefined,
      onAddDeliverable: canEdit
        ? () => (deliverableDialog = { open: true, deliverable: null })
        : undefined,
      onEditDeliverable: canEdit
        ? (deliverable) => (deliverableDialog = { open: true, deliverable })
        : undefined,
      onDeliverableStatusChange: canEdit ? detail.actions.onDeliverableStatusChange : undefined,
    }}
  />

  {#if isProjectFormOpen}
    <ProjectFormSlot project={detail.data.project} onClose={() => (isProjectFormOpen = false)} />
  {/if}

  {#if deliverableDialog}
    <ProjectDeliverableSlot
      {projectId}
      projectName={detail.data.project.name}
      deliverable={deliverableDialog.deliverable}
      onClose={() => (deliverableDialog = null)}
    />
  {/if}
{/if}
