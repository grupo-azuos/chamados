<!--
  @component
  OS ACESSOS POR MÓDULO na TELA DE DADOS do grupo (`AzuosDataView`, skill `ui-standards`): quem é
  de Infraestrutura, de Sistema e de Manutenção — uma linha por pessoa, com os módulos dela.

  - Antes dos números: o cartão de quem está usando, com os módulos dela (`AzuosRoleListView` sem a
    equipe — o mesmo cartão da ficha "Meu perfil").
  - Cards principais: Sistema, Infraestrutura, Manutenção (quem tem o módulo) e Com os três.
  - Outros indicadores: Um módulo só e Fora do diretório.
  - Barra: a busca avançada, o PAPEL no sistema em destaque e o "Filtros" com quem liberou.
  - Lista: cards (padrão, paginados) ou a tabela (rola). A pessoa não tem ficha: o card e a linha
    não abrem nada; dar e tirar módulo moram no menu de três pontinhos — só para o Super Admin.

  Função pura de props: não busca nada e não navega.
-->
<script lang="ts" module>
  import { type InternalRole } from '@template/shared/schemas/internal-role.schema';
  import { ROLE_CONTEXT_LABELS, ROLE_CONTEXTS, type ContextRoles } from '@template/shared/schemas/user.schema';

  import { type FilterPanelField } from '$lib/components/azuos-filter-panel/azuos-filter-panel.svelte';
  import { type RolePerson } from '$lib/components/azuos-role-list-view/azuos-role-list-view.svelte';
  import { type DataViewActions, type DataViewListState } from '$lib/hooks/use-data-view/use-data-view.svelte';
  import { type RoleRow } from '$lib/hooks/use-role-list/role-data-view.util';
  import { type RoleListView as RoleListState } from '$lib/hooks/use-role-list/use-role-list.svelte';

  export type AzuosRoleDataViewProps = {
    data: {
      currentUser?: { name: string; email: string; image?: string | null; role: string; roles?: Partial<ContextRoles> };
      people: RoleRow[];
      visiblePeople: RoleRow[];
      roleLabels: string[];
      creators: string[];
      view: RoleListState;
    };
    state: DataViewListState & { error: string | null };
    actions: DataViewActions & {
      onRetry: () => void;
      onCreate: () => void;
      /** Abre o "Liberar módulo" já com esta pessoa escolhida. */
      onGrantTo?: (person: RolePerson) => void;
      onAskDelete: (role: InternalRole) => void;
    };
  };

  /** O papel no sistema, à vista ao lado da busca. */
  export function roleLabelField(value: string, labels: string[]): FilterPanelField {
    return {
      key: 'roleLabel',
      label: 'Papel',
      control: 'select',
      ariaLabel: 'Filtrar por papel no sistema',
      allLabel: 'Todos os papéis',
      value,
      options: labels.map((label) => ({ value: label, label })),
    };
  }

  /** O painel "Todos os filtros": quem liberou o módulo. */
  export function rolePanelFields(values: Record<string, string>, creators: string[]): FilterPanelField[] {
    return [
      {
        key: 'creator',
        label: 'Liberado por',
        control: 'select',
        ariaLabel: 'Filtrar por quem liberou',
        allLabel: 'Qualquer pessoa',
        value: values.creator ?? '',
        options: creators.map((creator) => ({ value: creator, label: creator })),
      },
    ];
  }

</script>

<script lang="ts">
  import Info from '@lucide/svelte/icons/info';
  import Layers from '@lucide/svelte/icons/layers';
  import MonitorCog from '@lucide/svelte/icons/monitor-cog';
  import Plus from '@lucide/svelte/icons/plus';
  import Server from '@lucide/svelte/icons/server';
  import ShieldCheck from '@lucide/svelte/icons/shield-check';
  import UserX from '@lucide/svelte/icons/user-x';
  import Wrench from '@lucide/svelte/icons/wrench';
  import X from '@lucide/svelte/icons/x';
  import SquareStack from '@lucide/svelte/icons/square-stack';

  import ActionButton from '$lib/components/azuos-action-button/azuos-action-button.svelte';
  import ActionMenu from '$lib/components/azuos-action-menu/azuos-action-menu.svelte';
  import ContentCard, {
    type AzuosContentCardMenuItem,
  } from '$lib/components/azuos-content-card/azuos-content-card.svelte';
  import DataView from '$lib/components/azuos-data-view/azuos-data-view.svelte';
  import PersonAvatar from '$lib/components/azuos-person-avatar/azuos-person-avatar.svelte';
  import RoleListView, { contextTone } from '$lib/components/azuos-role-list-view/azuos-role-list-view.svelte';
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

  let { data, state, actions }: AzuosRoleDataViewProps = $props();

  const view = $derived(data.view);
  const canManage = $derived(!data.currentUser || data.currentUser.role === 'superadmin');

  const summaryCards = $derived([
    { key: 'sistema', label: 'Sistema', value: view.cardCounts.sistema ?? 0, icon: MonitorCog, tone: contextTone('sistema') },
    { key: 'infra', label: 'Infraestrutura', value: view.cardCounts.infra ?? 0, icon: Server, tone: contextTone('infra') },
    { key: 'manutencao', label: 'Manutenção', value: view.cardCounts.manutencao ?? 0, icon: Wrench, tone: contextTone('manutencao') },
    { key: 'all', label: 'Com os três', value: view.cardCounts.all ?? 0, icon: Layers, tone: 'success' as const },
  ]);

  const indicators = $derived([
    { key: 'single', label: 'Um módulo só', count: view.indicatorCounts.single ?? 0, tone: 'steel' as const, icon: SquareStack },
    { key: 'outside', label: 'Fora do diretório', count: view.indicatorCounts.outside ?? 0, tone: 'warning' as const, icon: UserX },
  ]);

  /* O menu da pessoa: tirar cada módulo e dar mais um — só para o Super Admin. */
  function menuItemsOf(person: RoleRow): AzuosContentCardMenuItem[] {
    if (!canManage) return [];

    const canGrant = Boolean(actions.onGrantTo) && person.roles.length < ROLE_CONTEXTS.length;
    const removals = person.roles.map((role, index) => ({
      id: `remove:${role.id}`,
      label: `Tirar o módulo ${ROLE_CONTEXT_LABELS[role.context]}`,
      icon: X,
      isDestructive: true,
      separatorBefore: index === 0 && canGrant,
    }));

    return canGrant ? [{ id: 'grant', label: 'Adicionar módulo', icon: Plus }, ...removals] : removals;
  }

  function chooseAction(id: string, person: RoleRow) {
    if (id === 'grant') return actions.onGrantTo?.(person);

    const role = person.roles.find((item) => `remove:${item.id}` === id);
    if (role) actions.onAskDelete(role);
  }
</script>

{#snippet moduleBadges(person: RoleRow)}
  <div class="flex flex-wrap items-center gap-1.5">
    {#each person.roles as role (role.id)}
      <StatusBadge data={{ label: ROLE_CONTEXT_LABELS[role.context] }} ui={{ tone: contextTone(role.context), size: 'sm' }} />
    {/each}
  </div>
{/snippet}

<DataView
  data={{
    title: 'Acessos por módulo',
    description:
      'Quem é de Infraestrutura, de Sistema e de Manutenção. O que cada um pode lá dentro vem do papel no admin-console: Administrador mexe em tudo, Gestor e Usuário só consultam.',
    noun: ['pessoa', 'pessoas'],
    gender: 'feminine',
    cards: summaryCards,
    selectedCardKey: view.cardKey,
    indicators,
    selectedIndicatorKeys: view.indicatorKeys,
    search: { value: view.search, placeholder: 'Nome, e-mail, papel, módulo ou quem liberou' },
    featured: roleLabelField(view.featuredValue, data.roleLabels),
    panelFields: rolePanelFields(view.panelValues, data.creators),
    panelActiveCount: view.panelActiveCount,
    paging: view.paging,
    empty: {
      title: 'Nenhum módulo liberado',
      description: 'Sem módulo, a pessoa só abre chamado e valida documento. Libere o módulo de quem atende cada área.',
    },
  }}
  ui={{ emptyIcon: ShieldCheck }}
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
    {#if canManage}
      <ActionButton data={{ label: 'Liberar módulo' }} ui={{ icon: Plus }} actions={{ onClick: actions.onCreate }} />
    {/if}
  {/snippet}

  {#snippet emptyAction()}
    {#if canManage}
      <ActionButton data={{ label: 'Liberar o primeiro módulo' }} ui={{ icon: Plus }} actions={{ onClick: actions.onCreate }} />
    {/if}
  {/snippet}

  {#snippet intro()}
    <!-- Quem está usando, com os módulos dela: o mesmo cartão da ficha "Meu perfil". -->
    {#if data.currentUser}
      <RoleListView
        data={{ currentUser: data.currentUser, roles: [], total: 0, filter: { search: '', context: '' } }}
        ui={{ showTeam: false }}
        state={{ isLoading: false, isEmpty: false, isFilteredOut: false, error: null }}
        actions={{
          onCreate: actions.onCreate,
          onAskDelete: actions.onAskDelete,
          onSearchChange: () => {},
          onContextChange: () => {},
          onClearFilters: () => {},
          onRetry: actions.onRetry,
        }}
      />
    {/if}
    {#if !canManage}
      <p class="text-muted-foreground flex items-center gap-2 text-sm">
        <Info class="size-4 shrink-0" aria-hidden="true" />
        <span>Modo de visualização da equipe. Só o <strong>Super Admin</strong> libera e tira módulos.</span>
      </p>
    {/if}
  {/snippet}

  {#snippet cards()}
    {#each data.visiblePeople as person (person.userId)}
      <!-- O cartão de registro com o rosto no lugar do ícone. A pessoa não tem ficha: o card não
           abre nada; dar e tirar módulo ficam no menu de três pontinhos. -->
      <ContentCard
        data={{
          label: person.displayName,
          title: person.displayName,
          meta: [person.roleLabel, person.userEmail !== person.displayName ? person.userEmail : null]
            .filter(Boolean)
            .join(' · '),
          footer: person.creators.length > 0 ? { title: `Liberado por: ${person.creators.join(', ')}` } : null,
          menu: { label: `Ações de ${person.displayName}`, items: menuItemsOf(person) },
        }}
        ui={{ slot: 'role-card' }}
        actions={{ onMenuSelect: (id) => chooseAction(id, person) }}
      >
        {#snippet leading()}
          <PersonAvatar
            name={person.displayName}
            avatarUrl={person.user?.image}
            personId={person.userId}
            email={person.userEmail}
            ui={{ size: 'md' }}
          />
        {/snippet}
        {#snippet body()}
          <span class="text-muted-foreground text-xs font-medium">{person.roles.length > 1 ? 'Módulos' : 'Módulo'}</span>
          {@render moduleBadges(person)}
        {/snippet}
      </ContentCard>
    {/each}
  {/snippet}

  {#snippet table()}
    <div class="min-w-0" data-slot="role-table-desktop">
      <Table class="min-w-[640px]">
        <TableHeader>
          <TableRow>
            <TableHead>Pessoa</TableHead>
            <TableHead>Módulos</TableHead>
            <TableHead>Liberado por</TableHead>
            {#if canManage}
              <TableActionsHead />
            {/if}
          </TableRow>
        </TableHeader>
        <TableBody>
          {#each data.visiblePeople as person (person.userId)}
            <TableRow>
              <TableCell>
                <div class="flex items-center gap-3">
                  <PersonAvatar
                    name={person.displayName}
                    avatarUrl={person.user?.image}
                    personId={person.userId}
                    email={person.userEmail}
                    ui={{ size: 'md' }}
                  />
                  <div class="min-w-0">
                    <span class="text-foreground block font-medium">
                      <TableText data={{ text: person.displayName }} ui={{ className: 'max-w-72' }} />
                    </span>
                    <span class="text-muted-foreground block text-xs">{person.roleLabel}</span>
                  </div>
                </div>
              </TableCell>
              <TableCell>{@render moduleBadges(person)}</TableCell>
              <TableCell class="text-muted-foreground font-mono text-xs">
                <TableText data={{ text: person.creators.join(', '), empty: '—' }} ui={{ className: 'max-w-48' }} />
              </TableCell>
              {#if canManage}
                <TableActionsCell>
                  <ActionMenu
                    data={{ label: `Ações de ${person.displayName}`, items: menuItemsOf(person) }}
                    ui={{ isIconOnly: true }}
                    actions={{ onSelect: (id) => chooseAction(id, person) }}
                  />
                </TableActionsCell>
              {/if}
            </TableRow>
          {/each}
        </TableBody>
      </Table>
    </div>
  {/snippet}
</DataView>
