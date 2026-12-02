<script lang="ts">
  import { untrack, type Snippet } from 'svelte';

  import { page } from '$app/state';
  import ErrorState from '$lib/components/azuos-error-state/azuos-error-state.svelte';
  import NotificationBell from '$lib/components/azuos-notification-bell/azuos-notification-bell.svelte';
  import NotificationDialog from '$lib/components/azuos-notification-dialog/azuos-notification-dialog.svelte';
  import Toaster from '$lib/components/azuos-toaster/azuos-toaster.svelte';
  import { useMyProfileModel } from '$lib/hooks/use-my-profile/use-my-profile.svelte';
  import { useNotificationCenterModel } from '$lib/hooks/use-notification-center/use-notification-center.svelte';
  import { useSupportShellModel } from '$lib/hooks/use-support-shell/use-support-shell.svelte';
  import SupportNavbar from './components/azuos-support-navbar/azuos-support-navbar.svelte';
  import type { LayoutData } from './$types';

  /**
   * A CASCA da Central: a barra de cima, a mesma nas três telas (abrir, consultar, perfil).
   *
   * Mora no layout para não ser montada de novo a cada troca de tela — a foto da pessoa e o
   * tema ficam onde estão, só o conteúdo embaixo muda.
   */
  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  /* Só o nome e a foto, para o cartão da pessoa — a mesma fonte do perfil. */
  const profile = useMyProfileModel({ user: untrack(() => data.user) });
  const shell = useSupportShellModel();
  /* O sininho também na Central: quem abriu e os vinculados são avisados do andamento. */
  const notifications = useNotificationCenterModel({
    userId: untrack(() => data.user?.id ?? ''),
    historyHref: '/support/profile?notifications=all#profile-notifications',
  });
</script>

{#snippet bell()}
  <NotificationBell
    data={notifications.data}
    ui={{ placement: 'header' }}
    state={notifications.state}
    actions={notifications.actions}
  />
{/snippet}

<div class="bg-background flex min-h-screen flex-col">
  <SupportNavbar
    data={{ activeHref: page.url.pathname, person: profile.data.person, theme: shell.data.theme }}
    ui={{ notifications: bell }}
    state={{ isSigningOut: shell.state.isSigningOut }}
    actions={shell.actions}
  />

  {#if shell.state.signOutError}
    <div class="mx-auto w-full max-w-6xl px-4 pt-4 sm:px-6">
      <ErrorState data={{ message: shell.state.signOutError }} ui={{ variant: 'inline' }} />
    </div>
  {/if}

  {@render children()}

  <NotificationDialog
    data={{ items: notifications.data.dialogItems }}
    state={{ isOpen: notifications.state.isDialogOpen }}
    actions={{
      onOpen: notifications.actions.onOpen,
      onMarkRead: notifications.actions.onMarkRead,
      onClose: notifications.actions.onCloseDialog,
    }}
  />
  <Toaster />
</div>
