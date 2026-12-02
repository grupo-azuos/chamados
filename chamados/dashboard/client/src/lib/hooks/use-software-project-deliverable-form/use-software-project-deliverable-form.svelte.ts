import { createForm } from '@tanstack/svelte-form';
import { createMutation, createQuery, useQueryClient } from '@tanstack/svelte-query';
import { type ProjectMapDeliverable } from '@template/shared/schemas/project-map.schema';
import {
  type SoftwareProjectDeliverable,
  type SoftwareProjectDeliverableForm,
  softwareProjectDeliverableFormSchema,
} from '@template/shared/schemas/software-project.schema';
import { writable } from 'svelte/store';

import { readError } from '$lib/api/http-client';
import { softwareProjectsApi } from '$lib/api/software-projects.api';
import { ticketsApi } from '$lib/api/tickets.api';
import { type AzuosPersonPickerPerson } from '$lib/components/azuos-person-picker-field/azuos-person-picker-field.svelte';
import { toFieldState } from '$lib/hooks/use-form-projection/use-form-projection.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { useNotice } from '$lib/hooks/use-notice/use-notice';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { TICKETS_QUERY_KEY } from '$lib/hooks/use-ticket-list/use-ticket-list.svelte';
import { type FormFieldState } from '$lib/types/form-field.type';

export type SoftwareProjectDeliverableField = keyof SoftwareProjectDeliverableForm;

export type DeliverableEditable = Pick<
  SoftwareProjectDeliverable | ProjectMapDeliverable,
  'id' | 'title' | 'description' | 'status' | 'dueDate' | 'ownerId' | 'ownerName'
>;

export type SoftwareProjectDeliverableFormModel = {
  data: {
    mode: 'create' | 'edit';
    fields: Record<SoftwareProjectDeliverableField, FormFieldState>;
    people: AzuosPersonPickerPerson[];
  };
  state: {
    isSubmitting: boolean;
    isDeleting: boolean;
    error: string | null;
  };
  actions: {
    onChange: (field: SoftwareProjectDeliverableField, value: string) => void;
    onBlur: (field: SoftwareProjectDeliverableField) => void;
    onSubmit: () => void;
    onDelete: () => void;
  };
};

export function resolveInitialDeliverableValues(
  deliverable: DeliverableEditable | null,
): SoftwareProjectDeliverableForm {
  if (!deliverable) {
    return {
      title: '',
      description: '',
      status: 'in_progress',
      dueDate: '',
      ownerId: '',
    };
  }

  return {
    title: deliverable.title,
    description: deliverable.description ?? '',
    status: deliverable.status,
    dueDate: deliverable.dueDate ?? '',
    ownerId: deliverable.ownerId ?? '',
  };
}

export function deliverablePeopleFor(
  people: readonly AzuosPersonPickerPerson[],
  deliverable: DeliverableEditable | null,
): AzuosPersonPickerPerson[] {
  const currentId = deliverable?.ownerId;
  if (!currentId || people.some((person) => person.id === currentId)) return [...people];

  return [
    ...people,
    { id: currentId, name: deliverable?.ownerName ?? 'Responsável atual', photo: null },
  ];
}

function saveDeliverable(
  projectId: number,
  deliverable: DeliverableEditable | null,
  values: SoftwareProjectDeliverableForm,
) {
  const payload = {
    title: values.title.trim(),
    description: values.description.trim() ? values.description.trim() : null,
    status: values.status,
    dueDate: values.dueDate.trim() ? values.dueDate.trim() : null,
    ownerId: values.ownerId || null,
  };
  if (deliverable) {
    return softwareProjectsApi.updateDeliverable(projectId, deliverable.id, payload);
  }

  return softwareProjectsApi.createDeliverable(projectId, payload);
}

export function useSoftwareProjectDeliverableFormModel({
  projectId,
  deliverable,
  onSaved,
}: {
  projectId: number;
  deliverable: DeliverableEditable | null;
  onSaved: () => void;
}): SoftwareProjectDeliverableFormModel {
  const queryClient = useQueryClient();
  const notice = useNotice();
  const isEdit = deliverable !== null;

  /* Só quem atende o módulo Sistema (admins de Sistema + super-admins), igual a Chamados. */
  const people = mirrorStore(
    createQuery(
      writable({
        queryKey: [...TICKETS_QUERY_KEY, 'assignee-options', 'sistema'],
        queryFn: () => ticketsApi.assigneeOptions('sistema'),
        staleTime: 5 * 60_000,
      }),
    ),
  );

  function invalidateProjectData() {
    void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
  }

  const saveMutation = mirrorStore(
    createMutation({
      mutationFn: (values: SoftwareProjectDeliverableForm) =>
        saveDeliverable(projectId, deliverable, values),
      onSuccess: () => {
        invalidateProjectData();
        notice.show(isEdit ? 'Entrega atualizada.' : 'Entrega cadastrada.');
        onSaved();
      },
    }),
  );

  const deleteMutation = mirrorStore(
    createMutation({
      mutationFn: async () => {
        if (!deliverable) return;
        await softwareProjectsApi.removeDeliverable(projectId, deliverable.id);
      },
      onSuccess: () => {
        invalidateProjectData();
        notice.show('Entrega removida.');
        onSaved();
      },
    }),
  );

  const form = createForm(() => ({
    defaultValues: resolveInitialDeliverableValues(deliverable),
    validators: { onChange: softwareProjectDeliverableFormSchema },
    onSubmit: async ({ value }) => {
      saveMutation.current.mutate(value);
    },
  }));

  const values = form.useSelector((state) => state.values);
  const fieldMeta = form.useSelector((state) => state.fieldMeta);
  const isSubmitted = form.useSelector((state) => state.submissionAttempts > 0);

  return {
    get data() {
      const directory: AzuosPersonPickerPerson[] = (people.current.data ?? []).map((person) => ({
        id: person.id,
        name: person.name,
        photo: person.avatarUrl ?? null,
      }));

      return {
        mode: (isEdit ? 'edit' : 'create') as 'create' | 'edit',
        fields: {
          title: toFieldState(values.current.title, fieldMeta.current.title, isSubmitted.current),
          description: toFieldState(
            values.current.description,
            fieldMeta.current.description,
            isSubmitted.current,
          ),
          status: toFieldState(
            values.current.status,
            fieldMeta.current.status,
            isSubmitted.current,
          ),
          dueDate: toFieldState(
            values.current.dueDate,
            fieldMeta.current.dueDate,
            isSubmitted.current,
          ),
          ownerId: toFieldState(
            values.current.ownerId,
            fieldMeta.current.ownerId,
            isSubmitted.current,
          ),
        },
        people: deliverablePeopleFor(directory, deliverable),
      };
    },
    get state() {
      return {
        isSubmitting: saveMutation.current.isPending,
        isDeleting: deleteMutation.current.isPending,
        error: readError(saveMutation.current.error ?? deleteMutation.current.error),
      };
    },
    actions: {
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
        if (saveMutation.current.isPending || deleteMutation.current.isPending) return;
        void form.handleSubmit();
      },
      onDelete: () => {
        if (!deliverable || saveMutation.current.isPending || deleteMutation.current.isPending) {
          return;
        }
        deleteMutation.current.mutate();
      },
    },
  };
}
