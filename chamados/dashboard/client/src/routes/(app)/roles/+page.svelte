<script lang="ts">
  import ArchivedList from '$lib/components/azuos-archived-list/azuos-archived-list.svelte';
  import { useArchivedRolesModel } from '$lib/hooks/use-archived-items/use-archived-items.svelte';
  import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
  import { ROLE_CONTEXT_LABELS } from '@template/shared/schemas/user.schema';

  import ConfirmDialog from '$lib/components/azuos-confirm-dialog/azuos-confirm-dialog.svelte';
  import { type RoleFormPerson } from '$lib/hooks/use-role-form/use-role-form.svelte';
  import { useRoleListModel } from '$lib/hooks/use-role-list/use-role-list.svelte';
  import RoleDataView from './components/azuos-role-data-view/azuos-role-data-view.svelte';
  import RoleFormSlot from './role-form-slot.svelte';
  import type { PageData } from './$types';

  let { data }: { data: PageData } = $props();

  /* A tela de dados dos acessos: uma linha por pessoa (o `useRolesModel` da ficha, por baixo). */
  const list = useRoleListModel();
  const archived = useArchivedRolesModel();

  type FormTarget = { role: InternalRole | null; person?: RoleFormPerson } | null;

  let formTarget = $state<FormTarget>(null);
</script>

<svelte:head>
  <title>Acessos por módulo</title>
</svelte:head>

<RoleDataView
  data={{
    ...list.data,
    currentUser: data.user
      ? {
          name: data.user.name,
          email: data.user.email,
          image: data.user.image,
          role: data.user.role,
          roles: data.user.roles,
        }
      : undefined,
  }}
  state={list.state}
  actions={{
    ...list.actions,
    onCreate: () => (formTarget = { role: null }),
    onGrantTo: (person) =>
      (formTarget = {
        role: null,
        person: { userId: person.userId, userEmail: person.userEmail, contexts: person.roles.map((r) => r.context) },
      }),
  }}
/>

<!-- O módulo tirado de alguém aparece aqui, fechado, com o "Desfazer" que devolve o acesso. -->
<ArchivedList
  data={{ ...archived.data, title: 'Módulos tirados' }}
  ui={{ className: 'mt-6' }}
  state={archived.state}
  actions={archived.actions}
/>

{#if formTarget}
  {#key formTarget.role?.id ?? formTarget.person?.userId ?? 'new'}
    <RoleFormSlot role={formTarget.role} person={formTarget.person} onClose={() => (formTarget = null)} />
  {/key}
{/if}

<ConfirmDialog
  data={{
    title: 'Tirar este módulo?',
    description: `"${list.data.pendingDelete?.userEmail || list.data.pendingDelete?.userId || ''}" deixa de ver ${list.data.pendingDelete ? ROLE_CONTEXT_LABELS[list.data.pendingDelete.context] : ''}. Abrir chamado e validar documento continuam disponíveis. Dá para devolver em "Módulos tirados".`,
    confirmLabel: 'Tirar módulo',
    confirmingLabel: 'Tirando…',
  }}
  state={{
    isOpen: list.data.pendingDelete !== null,
    isConfirming: list.state.isDeleting,
    error: list.state.deleteError,
  }}
  actions={{ onConfirm: list.actions.onConfirmDelete, onCancel: list.actions.onCancelDelete }}
/>
