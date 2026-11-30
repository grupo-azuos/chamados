<script module lang="ts">
  import { defineMeta } from '@storybook/addon-svelte-csf';
  import BarChart3 from '@lucide/svelte/icons/chart-column';
  import Cpu from '@lucide/svelte/icons/cpu';
  import ListChecks from '@lucide/svelte/icons/list-checks';
  import Server from '@lucide/svelte/icons/server';
  import Settings from '@lucide/svelte/icons/settings';
  import Wrench from '@lucide/svelte/icons/wrench';
  import { fn } from 'storybook/test';

  import AppShell from './azuos-app-shell.svelte';
  import NotificationBell, {
    type NotificationBellPlacement,
  } from '../azuos-notification-bell/azuos-notification-bell.svelte';

  /* Uma notificação inventada, para o sininho ter número. */
  const bellItems = [
    {
      id: '0196f3e8-0000-7000-8000-00000000a001',
      topic: 'ticket.assigned' as const,
      severity: 'important' as const,
      title: 'Chamado CH-0042 é seu',
      body: 'Impressora: a impressora da recepção não puxa papel.',
      action: { label: 'Abrir o chamado', to: '/infra/tickets/42' },
      createdAt: new Date().toISOString(),
      readAt: null,
    },
  ];

  const actions = { onOpenProfile: fn() };

  const manyItems = [
    { key: 'tickets', label: 'Chamados', to: '/tickets', icon: ListChecks, context: 'infra', feature: 'tickets' },
    { key: 'reports', label: 'Relatórios', to: '/reports', icon: BarChart3, context: 'infra', feature: 'reports' },
    {
      key: 'settings',
      label: 'Configurações',
      to: '/settings',
      icon: Settings,
      context: 'infra', feature: 'settings',
    },
  ] as const;

  const user = { name: 'Ana Souza', email: 'ana@empresa.com.br', role: 'Administrador' };

  const { Story } = defineMeta({
    title: 'Components/AzuosAppShell',
    component: AppShell,
    parameters: { layout: 'fullscreen' },
  });
</script>

<Story name="Default" asChild>
  <AppShell data={{ user }} state={{ activeKey: 'tickets' }} {actions}>
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<!-- Vários itens, com contador. Os contadores vêm prontos por `data` — a casca não busca nada. -->
<Story name="WithBadges" asChild>
  <AppShell
    ui={{ items: manyItems }}
    data={{ user, badges: { tickets: 3, reports: 12 } }}
    state={{ activeKey: 'tickets' }}
  >
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<!-- Recolhida: os rótulos saem e sobra tela para o conteúdo. -->
<Story name="Collapsed" asChild>
  <AppShell
    ui={{ items: manyItems }}
    data={{ user, badges: { tickets: 3, reports: 12 } }}
    state={{ isCollapsed: true, activeKey: 'tickets' }}
  >
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<!-- Quem atende mais de uma área: as pastilhas de contexto ficam no cabeçalho, ao lado do
     botão do menu, com a área atual acesa. São os três contextos do sistema — não existe
     "Todas as áreas": cada um tem o seu menu. -->
<Story name="WithAreaContext" asChild>
  <AppShell
    data={{
      user,
      areaOptions: [
        { value: 'infra', label: 'Infraestrutura', icon: Server },
        { value: 'sistema', label: 'Sistema', icon: Cpu },
        { value: 'manutencao', label: 'Manutenção', icon: Wrench },
      ],
    }}
    state={{ activeKey: 'tickets', areaContext: 'manutencao' }}
    {actions}
  >
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<!-- No celular, abra o menu para ver uma linha por módulo, com ícone e nome. -->
<Story name="MobileAreaContext" globals={{ viewport: { value: 'celular', isRotated: false } }} asChild>
  <AppShell
    data={{
      user,
      areaOptions: [
        { value: 'infra', label: 'Infraestrutura', icon: Server },
        { value: 'sistema', label: 'Sistema', icon: Cpu },
        { value: 'manutencao', label: 'Manutenção', icon: Wrench },
      ],
    }}
    state={{ areaContext: 'infra' }}
    {actions}
  >
    <div class="text-ink-700 p-8 text-sm">Abra o menu para escolher um módulo pelo nome.</div>
  </AppShell>
</Story>

<!-- Com a foto do admin-console no rodapé, no lugar das iniciais. -->
<Story name="WithAvatar" asChild>
  <AppShell
    data={{ user: { ...user, avatarUrl: 'https://i.pravatar.cc/96?img=47' } }}
    state={{ activeKey: 'tickets' }}
    {actions}
  >
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<!-- Sem identidade: o rodapé não quebra. -->
<Story name="WithoutUser" asChild>
  <AppShell>
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>

<Story name="WithSignOut" asChild>
  <AppShell data={{ user }} actions={{ ...actions, onSignOut: fn() }}>
    <div class="p-4 text-sm">O botão Sair fica no rodapé do menu.</div>
  </AppShell>
</Story>

<Story name="SignOutFailed" asChild>
  <AppShell
    data={{ user }}
    state={{ logoutError: 'Não consegui encerrar a sessão no admin-console. Tente novamente.' }}
    actions={{ ...actions, onSignOut: fn() }}
  >
    <div class="p-4 text-sm">O erro aparece no menu para permitir uma nova tentativa.</div>
  </AppShell>
</Story>

<!-- Caso limite: conteúdo mais alto que a tela não deve empurrar o menu para fora. -->
<Story name="TallContent" asChild>
  <AppShell data={{ user }} state={{ activeKey: 'tickets' }}>
    <div class="text-ink-700 space-y-4 p-8 text-sm">
      {#each Array.from({ length: 30 }, (_, index) => index) as index (index)}
        <p>Linha de conteúdo {index + 1}, só para esticar a tela.</p>
      {/each}
    </div>
  </AppShell>
</Story>

{#snippet bell(placement: NotificationBellPlacement)}
  <NotificationBell
    data={{ items: bellItems, unread: 3 }}
    ui={{ placement }}
    actions={{ onOpen: fn(), onMarkAllRead: fn() }}
  />
{/snippet}

<!-- Com o sininho: sempre o item logo acima do perfil (no celular, no topo do conteúdo). -->
<Story name="WithNotifications" asChild>
  <AppShell ui={{ items: manyItems, notifications: bell }} data={{ user }} state={{ activeKey: 'tickets' }} {actions}>
    <div class="text-ink-700 p-8 text-sm">Conteúdo da rota entra aqui.</div>
  </AppShell>
</Story>
