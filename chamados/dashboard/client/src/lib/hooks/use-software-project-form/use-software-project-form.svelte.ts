import { createForm } from '@tanstack/svelte-form';
import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import {
  softwareProjectColorHex,
  softwareProjectStatusLabel,
} from '@template/shared/domain/software-project.util';
import {
  type SoftwareProject,
  type SoftwareProjectForm,
  softwareProjectFormSchema,
  type SoftwareProjectStatusOption,
} from '@template/shared/schemas/software-project.schema';
import { type TicketAssigneeOption } from '@template/shared/schemas/ticket.schema';
import { writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
import { toFieldState } from '$lib/hooks/use-form-projection/use-form-projection.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { TICKETS_QUERY_KEY } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';
import { type FormFieldState } from '$lib/types/form-field.type';

export type SoftwareProjectFormField = keyof SoftwareProjectForm;

export type ResponsibleOption = { value: string; label: string };

/** A situação atual não some enquanto o cadastro carrega ou quando a busca falha. */
export function statusOptionsFor(
  options: SoftwareProjectStatusOption[],
  current: string,
): SoftwareProjectStatusOption[] {
  if (!current || options.some((option) => option.value === current)) return options;
  return [...options, { value: current, label: softwareProjectStatusLabel(current) }];
}

export type SoftwareProjectFormModel = {
  data: {
    mode: 'create' | 'edit';
    fields: Record<SoftwareProjectFormField, FormFieldState>;
    /** Quem pode responder pelo sistema (com foto para o campo de pessoa). */
    responsiblePeople: AzuosPersonPickerPerson[];
    /** Mantido para compatibilidade de testes legados. */
    responsibleOptions: ResponsibleOption[];
    statusOptions: SoftwareProjectStatusOption[];
  };
  state: {
    isSubmitting: boolean;
    error: string | null;
    isLoadingStatuses: boolean;
    isCreatingStatus: boolean;
    statusError: string | null;
  };
  actions: {
    onChange: (field: SoftwareProjectFormField, value: string) => void;
    onBlur: (field: SoftwareProjectFormField) => void;
    onSubmit: () => void;
    onCreateStatus: (name: string) => void;
  };
};

function resolveInitialProjectValues(project: SoftwareProject | null): SoftwareProjectForm {
  if (!project) {
    return {
      name: '',
      description: '',
      repositoryUrl: '',
      status: '',
      color: softwareProjectColorHex('blue'),
      responsibleId: '',
      targetDate: '',
      currentFocus: '',
    };
  }
  return {
    name: project.name,
    description: project.description ?? '',
    repositoryUrl: project.repositoryUrl,
    status: project.status,
    color: softwareProjectColorHex(project.color),
    responsibleId: project.responsibleId ?? '',
    targetDate: project.targetDate ?? '',
    currentFocus: project.currentFocus ?? '',
  };
}

/**
 * Quem pode responder pelo sistema (com foto quando existir). Quem já responde pelo sistema e
 * deixou de atender Sistema continua na lista para o campo não aparecer vazio na edição.
 */
export function responsiblePeopleFor(
  attendants: readonly TicketAssigneeOption[],
  project: SoftwareProject | null,
): AzuosPersonPickerPerson[] {
  const people: AzuosPersonPickerPerson[] = attendants.map((attendant) => ({
    id: attendant.id,
    name: attendant.name,
    photo: attendant.avatarUrl ?? null,
  }));
  const current = project?.responsibleId;
  if (!current || people.some((person) => person.id === current)) return people;

  return [...people, { id: current, name: project?.responsibleName ?? 'Responsável atual', photo: null }];
}

export function responsibleOptionsFor(
  attendants: readonly TicketAssigneeOption[],
  project: SoftwareProject | null,
): ResponsibleOption[] {
  const people = responsiblePeopleFor(attendants, project);

  return [
    { value: '', label: '(Sem responsável)' },
    ...people.map((person) => ({ value: person.id, label: person.name })),
  ];
}

function saveProject(project: SoftwareProject | null, values: SoftwareProjectForm) {
  const payload = {
    name: values.name,
    description: values.description.trim() ? values.description.trim() : null,
    repositoryUrl: values.repositoryUrl,
    status: values.status,
    color: values.color,
    /* Vazio é "sem responsável": vai como nulo, que o servidor lê como "tirar". */
    responsibleId: values.responsibleId || null,
    targetDate: values.targetDate.trim() ? values.targetDate.trim() : null,
    currentFocus: values.currentFocus.trim() ? values.currentFocus.trim() : null,
  };
  if (project) {
    return softwareProjectsApi.update(project.id, payload);
  }
  return softwareProjectsApi.create(payload);
}

export function useSoftwareProjectFormModel({
  project,
  onSaved,
}: {
  project: SoftwareProject | null;
  onSaved: () => void;
}): SoftwareProjectFormModel {
  const queryClient = useQueryClient();
  const isEdit = project !== null;
  const statusQueryKey = ['software-project-statuses'];
  const statuses = mirrorStore(
    createQuery(writable({ queryKey: statusQueryKey, queryFn: softwareProjectsApi.statusOptions })),
  );
  const registerStatus = mirrorStore(
    createMutation({
      mutationFn: (name: string) => softwareProjectsApi.registerStatus(name),
      onSuccess: (option: SoftwareProjectStatusOption) => {
        queryClient.setQueryData<SoftwareProjectStatusOption[]>(statusQueryKey, (previous = []) => [
          ...previous.filter((item) => item.value !== option.value),
          option,
        ]);
        form.setFieldValue('status', option.value);
        form.setFieldMeta('status', (meta) => ({ ...meta, isTouched: true }));
        void form.validateField('status', 'change');
        void queryClient.invalidateQueries({ queryKey: statusQueryKey });
      },
    }),
  );

  const attendants = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'assignee-options', 'sistema'],
        queryFn: () => ticketsApi.assigneeOptions('sistema'),
      }),
    ),
  );

  const mutation = mirrorStore(
    createMutation({
      mutationFn: (values: SoftwareProjectForm) => saveProject(project, values),
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
        onSaved();
      },
    }),
  );

  const initialValues = resolveInitialProjectValues(project);

  const form = createForm(() => ({
    defaultValues: initialValues,
    validators: {
      onChange: softwareProjectFormSchema,
    },
    onSubmit: async ({ value }) => {
      mutation.current.mutate(value);
    },
  }));

  const values = form.useSelector((state) => state.values);
  const fieldMeta = form.useSelector((state) => state.fieldMeta);
  const isSubmitted = form.useSelector((state) => state.submissionAttempts > 0);

  return {
    get data() {
      const attendantList = attendants.current.data ?? [];
      return {
        mode: (isEdit ? 'edit' : 'create') as 'create' | 'edit',
        fields: {
          name: toFieldState(values.current.name, fieldMeta.current.name, isSubmitted.current),
          description: toFieldState(
            values.current.description,
            fieldMeta.current.description,
            isSubmitted.current,
          ),
          repositoryUrl: toFieldState(
            values.current.repositoryUrl,
            fieldMeta.current.repositoryUrl,
            isSubmitted.current,
          ),
          status: toFieldState(
            values.current.status,
            fieldMeta.current.status,
            isSubmitted.current,
          ),
          color: toFieldState(values.current.color, fieldMeta.current.color, isSubmitted.current),
          responsibleId: toFieldState(
            values.current.responsibleId,
            fieldMeta.current.responsibleId,
            isSubmitted.current,
          ),
          targetDate: toFieldState(
            values.current.targetDate,
            fieldMeta.current.targetDate,
            isSubmitted.current,
          ),
          currentFocus: toFieldState(
            values.current.currentFocus,
            fieldMeta.current.currentFocus,
            isSubmitted.current,
          ),
        },
        responsiblePeople: responsiblePeopleFor(attendantList, project),
        responsibleOptions: responsibleOptionsFor(attendantList, project),
        statusOptions: statusOptionsFor(statuses.current.data ?? [], values.current.status),
      };
    },
    get state() {
      return {
        isSubmitting: mutation.current.isPending || registerStatus.current.isPending,
        error: readError(mutation.current.error),
        isLoadingStatuses: statuses.current.isPending,
        isCreatingStatus: registerStatus.current.isPending,
        statusError: readError(registerStatus.current.error) ?? readError(statuses.current.error),
      };
    },
    actions: {
      onCreateStatus: (name) => {
        if (!registerStatus.current.isPending) registerStatus.current.mutate(name);
      },
      onChange: (field, value) => {
        form.setFieldValue(field, value as never);
        form.setFieldMeta(field, (prev) => ({ ...prev, isTouched: true }));
        void form.validateField(field, 'change');
      },
      onBlur: (field) => {
        form.setFieldMeta(field, (prev) => ({ ...prev, isTouched: true }));
        void form.validateField(field, 'change');
      },
      onSubmit: () => {
        if (registerStatus.current.isPending) return;
        void form.handleSubmit();
      },
    },
  };
}
