<script lang="ts">
  import Bell from '@lucide/svelte/icons/bell';
  import { type Component, untrack } from 'svelte';

  import { page } from '$app/state';
  import MyProfileView, {
    type MyProfileExtraSection,
  } from '$lib/components/azuos-my-profile-view/azuos-my-profile-view.svelte';
  import NotificationHistoryView from '$lib/components/azuos-notification-history-view/azuos-notification-history-view.svelte';
  import { useMyProfileModel } from '$lib/hooks/use-my-profile/use-my-profile.svelte';
  import {
    HISTORY_SEARCH_PARAM,
    useNotificationHistoryModel,
  } from '$lib/hooks/use-notification-history/use-notification-history.svelte';
  import type { PageData } from './$types';

  /**
   * MEU PERFIL na Central de Chamados — a mesma ficha dos 13 sistemas (`MyProfileView`), sem a
   * casca dos módulos.
   *
   * Quem só abre chamado não tem módulo nenhum, e o perfil do painel (`/profile`) mora dentro
   * da casca de módulo. Aqui a ficha é a mesma; muda só a moldura: a barra da Central (no
   * layout), que já leva de volta às outras telas. Módulos, WhatsApp e equipe ficam no perfil
   * do painel — são de quem atende, não de quem pede.
   */
  let { data }: { data: PageData } = $props();

  const profile = useMyProfileModel({ user: untrack(() => data.user) });

  /* As notificações de quem pede (o andamento dos chamados dela): o mesmo histórico do painel. O
     sininho da barra pede (`?notifications=all`) e ele abre com a lista inteira. */
  const notificationHistory = useNotificationHistoryModel({
    startExpanded: untrack(() => page.url.searchParams.get(HISTORY_SEARCH_PARAM) === 'all'),
  });

  const extraSections: MyProfileExtraSection[] = [
    { id: 'profile-notifications', label: 'Notificações', icon: Bell as Component, content: notificationHistorySection },
  ];
</script>

{#snippet notificationHistorySection()}
  <NotificationHistoryView
    data={notificationHistory.data}
    state={notificationHistory.state}
    actions={notificationHistory.actions}
  />
{/snippet}

<svelte:head>
  <title>Meu perfil — Central de Chamados TI</title>
</svelte:head>

<main class="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
  <MyProfileView
    data={profile.data}
    state={profile.state}
    actions={profile.actions}
    slots={{ extraSections }}
  />
</main>
