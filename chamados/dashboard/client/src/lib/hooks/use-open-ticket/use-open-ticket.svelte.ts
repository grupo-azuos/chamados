import {
  type DepartmentChoice,
  departmentFromText,
  departmentNames,
} from '@template/shared/domain/department.util';
import { createForm } from '@tanstack/svelte-form';
import { page } from '$app/state';
import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { formatPhoneInput } from '@template/shared/domain/phone.util';
import {
  type TicketArea,
  withRegisteredProblemType,
} from '@template/shared/domain/ticket-catalog.util';
import {
  invitePhoneForForm,
  TICKET_INVITE_PARAM,
  type TicketInvite,
} from '@template/shared/domain/ticket-invite.util';
import { refuseScreenshot } from '@template/shared/domain/screenshot-catalog.util';
import { buildWhatsAppLink } from '@template/shared/domain/ticket-whatsapp.util';
import { type TicketPerson } from '@template/shared/schemas/ticket-person.schema';
import {
  type OpenedTicket as ApiOpenedTicket,
  type Ticket,
  ticketFormSchema,
  type TicketFormValues,
  type TicketAssigneeOption,
  type RequesterDefaults,
} from '@template/shared/schemas/ticket.schema';

import {
  accountOrigin,
  accountProfileApi,
  type AccountProfile,
} from '$lib/api/account-profile.api';
import { authApi } from '$lib/api/auth.api';
import { departmentsApi } from '$lib/api/departments.api';
import { readError } from '$lib/api/http-client';
import { ticketsApi } from '$lib/api/tickets.api';
import { toFieldState } from '$lib/hooks/use-form-projection/use-form-projection.svelte';
import {
  DEPARTMENTS_QUERY_KEY,
  useDepartmentOptionsModel,
} from '$lib/hooks/use-department-options/use-department-options.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { type FormFieldState } from '$lib/types/form-field.type';
import { writable } from 'svelte/store';

export type OpenTicketField =
  | 'requesterName'
  | 'area'
  | 'department'
  | 'problemType'
  | 'anydeskId'
  | 'priority'
  | 'contactPhone'
  | 'description'
  | 'projectId'
  | 'customSystemName'
  | 'assigneeId';

/** O que a pessoa vê depois de abrir: o protocolo para anotar. */
export type OpenedTicket = {
  protocol: string;
  /** O link para a pessoa mandar o protocolo a si mesma — o plano B de quando o bot não enviou. */
  whatsAppLink: string | null;
  /** O bot já mandou o protocolo para o WhatsApp dela. Com isto, o botão do link nem aparece. */
  isNoticeSent: boolean;
};

export type OpenTicketModel = {
  data: {
    fields: Record<OpenTicketField, FormFieldState>;
    notifyWhatsapp: boolean;
    /** O nome do print escolhido, para a pessoa conferir o que vai anexar. */
    screenshotName: string | null;
    /** Os anexos escolhidos, ainda não enviados. Some quando o chamado é aberto. */
    attachments: File[];
    opened: OpenedTicket | null;
    systemProjects: { value: string; label: string }[];
    /** Os tipos de problema da área escolhida, com os cadastrados na hora. */
    problemTypes: { value: string; label: string }[];
    /** Somente os departamentos cadastrados no RH. */
    departmentOptions: DepartmentChoice[];
    /** Quem atende a área escolhida — as opções de "com quem você quer falar". */
    assignees: { value: string; label: string }[];
    /**
     * O convite, quando a pessoa chegou pelo link do WhatsApp: com quem ela está abrindo o
     * chamado e em quais áreas. Nulo no caminho normal.
     */
    invite: { assigneeName: string; areas: TicketArea[] } | null;
    /** As pessoas vinculadas escolhidas, e quem pode ser escolhido. */
    watcherIds: string[];
    peopleOptions: TicketPerson[];
  };
  state: {
    isSubmitting: boolean;
    error: string | null;
    /** A recusa do PRINT — formato fora da lista ou maior que o teto. Separada da de anexo:
        são campos diferentes, e misturar as duas faria a tela apontar o campo errado. */
    screenshotError: string | null;
    attachmentError: string | null;
    systemProjectsLoading: boolean;
    systemProjectsError: string | null;
    /** O link do WhatsApp não vale mais (vencido ou alterado). O formulário abre normal, sem ele. */
    inviteError: string | null;
    /** O nome veio da conta da pessoa no admin-console, e não se muda aqui. */
    isNameLocked: boolean;
  };
  actions: {
    onChange: (field: OpenTicketField, value: string) => void;
    onBlur: (field: OpenTicketField) => void;
    onNotifyChange: (notify: boolean) => void;
    onScreenshotChange: (file: File | null) => void;
    onAttachmentsChange: (files: File[]) => void;
    onAttachmentError: (message: string | null) => void;
    onWatchersChange: (ids: string[]) => void;
    /** "Cadastrar" da busca do tipo: grava o tipo na hora e já o escolhe. */
    onRegisterProblemType: (name: string) => void;
    onSubmit: () => void;
    onOpenAnother: () => void;
  };
};

const EMPTY_VALUES: TicketFormValues = {
  requesterName: '',
  /* Nasce vazia de propósito — é a PRIMEIRA escolha da pessoa, numa etapa própria com três
     cards (ver `open-ticket-form`). Um padrão escondido faria alguém abrir em "Infra" sem
     ter escolhido nada. O cast é o preço de representar "ainda não escolhida" num campo cujo
     contrato só aceita as três áreas de verdade — o envio nunca sai daqui sem a pessoa ter
     clicado um card, e aí o valor já é um dos três. */
  area: '' as TicketFormValues['area'],
  department: '',
  problemType: 'network',
  anydeskId: '',
  priority: 'medium',
  contactPhone: '',
  notifyWhatsapp: false,
  description: '',
  projectId: '',
  customSystemName: '',
  assigneeId: '',
  watcherIds: [],
};

/**
 * O que o formulário traz, completado pela ficha da pessoa no admin-console: telefone, cargo e
 * departamento de lá valem primeiro. O departamento de lá é texto livre ("Depto. Fiscal") e só
 * entra quando bate com um da lista — chute colocaria o chamado na estatística errada.
 */
export function withAccountProfile(
  defaults: RequesterDefaults,
  account: AccountProfile | null,
  names: readonly string[],
): RequesterDefaults {
  if (!account) return defaults;

  return {
    ...defaults,
    phone: account.profile.phone ?? defaults.phone,
    department: departmentFromText(account.profile.department, names) ?? defaults.department,
    jobTitle: account.profile.jobTitle ?? defaults.jobTitle,
  };
}

/**
 * O formulário de abrir chamado para qualquer usuário autenticado.
 *
 * Depois de abrir, a tela troca de assunto: em vez do formulário, mostra o protocolo. Esse é
 * o único dado que a pessoa precisa guardar, e enterrá-lo num aviso que some em três segundos
 * é a forma mais certa de ela voltar sem saber o número.
 */
export function useOpenTicketModel(): OpenTicketModel {
  const departments = useDepartmentOptionsModel();
  let screenshot = $state<File | null>(null);
  /* Os arquivos só existem enquanto o formulário está aberto: eles viajam junto com o
     chamado, num envio só, e não há onde guardá-los antes de o chamado existir. */
  let attachments = $state<File[]>([]);
  /* A recusa da ESCOLHA, separada da falha de enviar: uma é sobre o arquivo, a outra é
     sobre a rede, e misturá-las faria a tela dizer a coisa errada. */
  let attachmentError = $state<string | null>(null);
  let screenshotError = $state<string | null>(null);
  let opened = $state<OpenedTicket | null>(null);

  const queryClient = useQueryClient();

  const projects = mirrorStore(
    createQuery(
      writable({
        queryKey: ['public', 'ticket-system-project-options'],
        queryFn: () => ticketsApi.systemProjectOptions(),
      }),
    ),
  );

  const save = mirrorStore(
    createMutation({
      mutationFn: (values: TicketFormValues) => ticketsApi.create(values, screenshot, attachments),
      onSuccess: (ticket: ApiOpenedTicket) => {
        opened = {
          protocol: ticket.protocol,
          whatsAppLink: buildNotice(ticket),
          /* Na fila conta como enviado: o servidor entrega em seguida e tenta de novo se o
             WhatsApp estiver fora — o link manual só atrapalharia. */
          isNoticeSent: ticket.openingNotice === 'sent' || ticket.openingNotice === 'queued',
        };
      },
    }),
  );

  const form = createForm(() => ({
    defaultValues: { ...EMPTY_VALUES },
    /* As MESMAS regras que o servidor usa para validar o corpo. Uma regra, duas pontas: a
       mensagem que aparece embaixo do campo é a mesma que a API devolveria.

       UM validador só, em `onChange`, e isso é correção de defeito. O TanStack Form guarda
       o erro de cada gatilho (`change`, `blur`, `submit`) num lugar separado, e digitar só
       revalida o de `change`: com o schema também em `onSubmit`, o erro de um envio vazio
       ficava PRESO no campo — a pessoa digitava, o aviso continuava lá e o formulário
       recusava enviar. O envio já roda o validador de `change`; quem decide se o erro
       APARECE é `toFieldState` (só depois de mexer no campo ou tentar enviar). */
    validators: { onChange: ticketFormSchema },
    onSubmit: ({ value }: { value: TicketFormValues }) => {
      save.current.mutate(value);
    },
  }));

  const values = form.useSelector((state) => state.values);
  const fieldMeta = form.useSelector((state) => state.fieldMeta);
  const isSubmitted = form.useSelector((state) => state.submissionAttempts > 0);

  /* Os responsáveis dependem da ÁREA, que a pessoa escolhe no primeiro passo. Busca própria, e
     não uma consulta com a área na chave: as opções de uma consulta já criada não trocam
     sozinhas quando a área muda. Falhou? A lista fica vazia e o campo some — escolher o
     responsável é opcional, e a falta dele não pode impedir ninguém de pedir socorro. */
  let assignees = $state<TicketAssigneeOption[]>([]);

  /* O convite do WhatsApp (`/support?invite=…`). Lido uma vez, na chegada: ele preenche o
     responsável, o telefone e — quando o responsável atende uma área só — a área. Link que não
     vale mais não trava nada: a pessoa abre o chamado pelo formulário normal. */
  let invite = $state<TicketInvite | null>(null);
  let inviteError = $state<string | null>(null);
  const inviteToken = page.url.searchParams.get(TICKET_INVITE_PARAM);
  if (inviteToken) {
    void ticketsApi
      .invite(inviteToken)
      .then((received) => {
        invite = received;
        form.setFieldValue('assigneeId', received.assignee.id);
        form.setFieldValue('notifyWhatsapp', true);
        const phone = invitePhoneForForm(received.phone);
        if (phone) form.setFieldValue('contactPhone', formatPhoneInput(phone));
        const [onlyArea, ...others] = received.areas;
        if (onlyArea && others.length === 0) form.setFieldValue('area', onlyArea);
      })
      .catch((error: unknown) => {
        inviteError = readError(error) ?? 'Este link não vale mais. Peça outro pelo WhatsApp.';
      });
  }
  /* OS DADOS DA PESSOA LOGADA, do admin-console: o nome (travado — é a identidade, e o chamado
     fica ligado a ela), o telefone e o departamento (sugeridos; a pessoa corrige). Falhou? O
     formulário abre como antes, para digitar: o perfil é ajuda, não condição para pedir
     socorro. Guardados para o "abrir outro chamado" voltar preenchido. */
  let requester = $state<RequesterDefaults | null>(null);
  const applyRequester = (defaults: RequesterDefaults) => {
    form.setFieldValue('requesterName', defaults.name);
    const phone = invitePhoneForForm(defaults.phone);
    if (phone && !values.current.contactPhone)
      form.setFieldValue('contactPhone', formatPhoneInput(phone));
    if (defaults.department) form.setFieldValue('department', defaults.department);
  };
  /* A ficha vem direto do admin-console, com a sessão que a pessoa já tem — as mesmas chaves de
     cache da tela "Meu perfil". Sem ficha, vale o que a nossa API sabe. */
  const accountProfile = () =>
    queryClient
      .fetchQuery({
        queryKey: ['auth', 'config'],
        queryFn: () => authApi.config(),
        staleTime: Infinity,
      })
      .then((config) =>
        queryClient.fetchQuery({
          queryKey: ['account', 'me', 'profile'],
          queryFn: () => accountProfileApi.me(accountOrigin(config.accountUrl)),
          retry: false,
          staleTime: 5 * 60 * 1000,
        }),
      )
      .catch(() => null);
  const knownDepartments = () =>
    queryClient
      .fetchQuery({
        queryKey: DEPARTMENTS_QUERY_KEY,
        queryFn: () => departmentsApi.catalog(),
        staleTime: 5 * 60 * 1000,
      })
      .then(departmentNames)
      .catch(() => []);
  void Promise.all([ticketsApi.requesterDefaults(), accountProfile(), knownDepartments()])
    .then(([defaults, account, names]) => {
      requester = withAccountProfile(
        { ...defaults, department: departmentFromText(defaults.department, names) },
        account,
        names,
      );
      applyRequester(requester);
    })
    .catch(() => undefined);

  /* Quem pode ser vinculado: todo mundo ativo do admin-console. Falhou? O campo some — vincular
     é opcional, e a falta da lista não impede ninguém de pedir socorro. */
  let peopleOptions = $state<TicketPerson[]>([]);
  void queryClient
    .fetchQuery({
      queryKey: ['tickets', 'people-options'],
      queryFn: () => ticketsApi.peopleOptions(),
      staleTime: 5 * 60 * 1000,
    })
    .then((options) => {
      peopleOptions = options;
    })
    .catch(() => undefined);

  /* Os tipos de problema também dependem da área, e pelo mesmo motivo têm busca própria.
     Falhou? Fica a lista fixa da área, que a tela já conhece. */
  let problemTypes = $state<{ value: string; label: string }[]>([]);
  /* A lista recarrega só quando a ÁREA muda — e não a cada tecla do formulário: recarregar
     depois de cadastrar um tipo trazia a cópia antiga e o tipo novo sumia da lista. */
  const problemTypeArea = $derived(values.current.area);
  /* Os tipos cadastrados por esta tela — não é estado de tela, só memória para a lista. */
  const registeredTypes: { area: string; option: { value: string; label: string } }[] = [];
  $effect(() => {
    const area = problemTypeArea;
    problemTypes = [];
    if (!area) return;

    let isCurrent = true;
    void queryClient
      .fetchQuery({
        queryKey: ['tickets', 'problem-type-options', area],
        queryFn: () => ticketsApi.problemTypeOptions(area),
        staleTime: 60_000,
      })
      .then((options) => {
        /* Os cadastrados nesta tela entram de novo: a lista pode chegar DEPOIS do cadastro. */
        if (isCurrent)
          problemTypes = registeredTypes
            .filter((registered) => registered.area === area)
            .reduce(
              (list, registered) => withRegisteredProblemType(list, registered.option),
              options,
            );
      })
      .catch(() => undefined);

    return () => {
      isCurrent = false;
    };
  });

  /* CADASTRAR o tipo na hora: entra na lista de todos daquela área no clique, e já fica
     escolhido aqui. Falhou? O nome fica no campo e o tipo nasce ao abrir o chamado. */
  const registerProblemType = (name: string) => {
    const area = values.current.area;
    form.setFieldValue('problemType', name);
    if (!area) return;

    void ticketsApi
      .registerProblemType(area, name)
      .then(async (option) => {
        registeredTypes.push({ area, option });
        problemTypes = withRegisteredProblemType(problemTypes, option);
        form.setFieldValue('problemType', option.value);
        await queryClient.invalidateQueries({ queryKey: ['tickets', 'problem-type-options'] });
      })
      .catch(() => undefined);
  };

  $effect(() => {
    const area = values.current.area;
    assignees = [];
    if (!area) return;

    let isCurrent = true;
    void queryClient
      .fetchQuery({
        queryKey: ['public', 'ticket-assignee-options', area],
        queryFn: () => ticketsApi.assigneeOptions(area),
        staleTime: 60_000,
      })
      .then((options) => {
        if (isCurrent) assignees = options;
      })
      .catch(() => undefined);

    return () => {
      isCurrent = false;
    };
  });

  const fieldOf = (field: OpenTicketField) =>
    toFieldState(values.current[field], fieldMeta.current[field], isSubmitted.current);

  return {
    get data() {
      return {
        fields: {
          requesterName: fieldOf('requesterName'),
          area: fieldOf('area'),
          department: fieldOf('department'),
          problemType: fieldOf('problemType'),
          anydeskId: fieldOf('anydeskId'),
          priority: fieldOf('priority'),
          contactPhone: fieldOf('contactPhone'),
          description: fieldOf('description'),
          projectId: fieldOf('projectId'),
          customSystemName: fieldOf('customSystemName'),
          assigneeId: fieldOf('assigneeId'),
        },
        notifyWhatsapp: values.current.notifyWhatsapp,
        screenshotName: screenshot?.name ?? null,
        attachments,
        opened,
        invite: invite ? { assigneeName: invite.assignee.name, areas: invite.areas } : null,
        assignees: assignees.map((option) => ({ value: option.id, label: option.name })),
        problemTypes,
        systemProjects: (projects.current.data ?? []).map((project) => ({
          value: String(project.id),
          label: project.name,
        })),
        departmentOptions: departments.options,
        watcherIds: values.current.watcherIds ?? [],
        /* Quem abre pode aparecer na lista: o servidor o deixa de fora, porque ele já é do
           chamado por ter aberto. */
        peopleOptions,
      };
    },
    get state() {
      return {
        isSubmitting: save.current.isPending,
        error: readError(save.current.error),
        screenshotError,
        attachmentError,
        systemProjectsLoading: projects.current.isPending,
        systemProjectsError: projects.current.isError ? readError(projects.current.error) : null,
        inviteError,
        isNameLocked: requester !== null,
      };
    },
    actions: {
      onChange: (field, value) => {
        /* O nome é o da conta: o chamado fica ligado à pessoa, e o servidor ignora outro nome. */
        if (field === 'requesterName' && requester) return;
        /* Quem chegou pelo link do WhatsApp já escolheu com quem falar: trocar de área (que
           limpa o responsável) não pode desfazer essa escolha. */
        const kept = field === 'assigneeId' && value === '' && invite ? invite.assignee.id : value;
        form.setFieldValue(field, kept as never);
      },
      /* `validateField` só marca o campo como "tocado" quando existe um `form.Field` montado
         — e esses hooks nunca montam um, só chamam `setFieldValue`/`validateField` direto.
         Sem marcar aqui, o erro nunca aparecia ao SAIR do campo, só depois de um envio (ver
         `toFieldState`, em form-projection.svelte.ts). */
      onRegisterProblemType: registerProblemType,
      onBlur: (field) => {
        form.setFieldMeta(field, (prev) => ({ ...prev, isTouched: true }));
        void form.validateField(field, 'change');
      },
      onNotifyChange: (notify) => form.setFieldValue('notifyWhatsapp', notify),
      onWatchersChange: (ids) => form.setFieldValue('watcherIds', ids),
      /**
       * Julga o print NA ESCOLHA, com a MESMA regra que a API aplicaria (#13) — sem isto, um
       * PDF escolhido pelo "Todos os arquivos" do seletor do sistema (o `accept` do campo é
       * só uma sugestão, o navegador deixa trocar) ficava parado na tela como se tivesse
       * dado certo, e só o envio inteiro — segundos depois — dizia que não servia.
       */
      onScreenshotChange: (file) => {
        if (!file) {
          screenshot = null;
          screenshotError = null;
          return;
        }

        const refusal = refuseScreenshot({ contentType: file.type, sizeBytes: file.size });
        if (refusal) {
          screenshotError = refusal.message;
          return;
        }

        screenshot = file;
        screenshotError = null;
      },
      onAttachmentsChange: (files: File[]) => (attachments = files),
      onAttachmentError: (message: string | null) => (attachmentError = message),
      onSubmit: () => void form.handleSubmit(),
      /* Abrir outro chamado é um formulário NOVO, do zero: reaproveitar os valores do
         anterior faria a pessoa abrir sem querer o mesmo chamado duas vezes. */
      onOpenAnother: () => {
        opened = null;
        screenshot = null;
        attachments = [];
        attachmentError = null;
        screenshotError = null;
        save.current.reset();
        form.reset();
        if (requester) applyRequester(requester);
      },
    },
  };
}

/** O link que a pessoa usa para guardar o protocolo no próprio WhatsApp. */
function buildNotice(ticket: Ticket): string | null {
  if (!ticket.notifyWhatsapp) return null;

  return buildWhatsAppLink(
    ticket.contactPhone,
    `Protocolo do meu chamado: ${ticket.protocol}. Guarde este número para acompanhar.`,
  );
}
