import { SvelteDate } from 'svelte/reactivity';
import { createForm } from '@tanstack/svelte-form';
import { createMutation, useQueryClient } from '@tanstack/svelte-query';
import {
  type SoftwareScheduleEvent,
  type SoftwareScheduleForm,
  softwareScheduleFormSchema,
} from '@template/shared/schemas/software-schedule.schema';

import { readError } from '$lib/api/http-client';
import { softwareScheduleApi } from '$lib/api/software-schedule.api';
import { toFieldState } from '$lib/hooks/use-form-projection/use-form-projection.svelte';
import { SOFTWARE_PROJECTS_QUERY_KEY } from '$lib/hooks/use-software-project-list/use-software-project-list.svelte';
import { SOFTWARE_SCHEDULE_QUERY_KEY } from '$lib/hooks/use-software-schedule/use-software-schedule.svelte';
import { mirrorStore } from '$lib/hooks/use-mirror-store/use-mirror-store.svelte';
import { type FormFieldState } from '$lib/types/form-field.type';

export type SoftwareScheduleFormField = keyof SoftwareScheduleForm;

export type SoftwareScheduleFormModel = {
  data: {
    mode: 'create' | 'edit';
    fields: Record<SoftwareScheduleFormField, FormFieldState>;
  };
  state: {
    isSubmitting: boolean;
    error: string | null;
  };
  actions: {
    onChange: (field: SoftwareScheduleFormField, value: string) => void;
    onBlur: (field: SoftwareScheduleFormField) => void;
    onSubmit: () => void;
  };
};

function resolveInitialScheduleValues(
  event: SoftwareScheduleEvent | null,
  defaultDate?: string,
  defaultStartTime = '09:00',
  todayIso = new SvelteDate().toISOString().slice(0, 10),
): SoftwareScheduleForm {
  if (!event) {
    return {
      kind: 'appointment',
      title: '',
      category: 'other',
      color: 'blue',
      date: defaultDate ?? todayIso,
      startTime: defaultStartTime,
      endTime: oneHourAfter(defaultStartTime),
      projectId: null,
      note: '',
    };
  }

  return {
    kind: event.kind,
    title: event.title,
    category: event.category,
    color: event.color,
    date: event.date,
    startTime: event.startTime,
    /* O registro não tem fim; se a pessoa trocar para compromisso, ele começa com uma hora. */
    endTime: event.endTime ?? oneHourAfter(event.startTime),
    projectId: event.projectId,
    note: event.note ?? '',
  };
}

/* O agendamento novo nasce com uma hora de duração: "09:00" → "10:00". Perto da meia-noite, o
   fim fica em 23:59 para não virar o dia. */
export function oneHourAfter(time: string): string {
  const [hours = 0, minutes = 0] = time.split(':').map(Number);
  if (hours >= 23) return '23:59';

  return `${String(hours + 1).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * O valor como o formulário guarda. O seletor de sistema entrega o id como texto ("2", ou ""
 * para "Nenhum"), mas o formulário guarda número ou nulo: texto ali reprovava a validação sem
 * mostrar erro em campo nenhum, e o botão Salvar simplesmente não fazia nada.
 */
export function toScheduleFormValue(field: SoftwareScheduleFormField, value: string) {
  if (field !== 'projectId') return value;

  return value ? Number(value) : null;
}

/** O que vai para a API. O registro marca só o momento: o fim que estava no formulário fica. */
export function toScheduleEventPayload(values: SoftwareScheduleForm) {
  return {
    kind: values.kind,
    title: values.title,
    category: values.category,
    color: values.color,
    date: values.date,
    startTime: values.startTime,
    endTime: values.kind === 'record' ? null : values.endTime,
    projectId: values.projectId ? Number(values.projectId) : null,
    note: values.note ? values.note.trim() : null,
  };
}

function saveScheduleEvent(event: SoftwareScheduleEvent | null, values: SoftwareScheduleForm) {
  const payload = toScheduleEventPayload(values);

  if (event) {
    return softwareScheduleApi.update(event.id, payload);
  }

  return softwareScheduleApi.create(payload);
}

export function useSoftwareScheduleFormModel({
  event,
  defaultDate,
  defaultStartTime,
  afterSave,
  onSaved,
}: {
  event: SoftwareScheduleEvent | null;
  defaultDate?: string;
  /** O horário em que a pessoa clicou na grade, quando foi por lá que ela abriu. */
  defaultStartTime?: string;
  /** Trabalho extra logo após criar/salvar o item (ex.: vincular tarefas escolhidas na criação). */
  afterSave?: (saved: SoftwareScheduleEvent) => Promise<void>;
  onSaved: () => void;
}): SoftwareScheduleFormModel {
  const queryClient = useQueryClient();
  const isEdit = event !== null;

  const mutation = mirrorStore(
    createMutation({
      mutationFn: async (values: SoftwareScheduleForm) => {
        const saved = await saveScheduleEvent(event, values);
        if (afterSave) await afterSave(saved);
        return saved;
      },
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_SCHEDULE_QUERY_KEY });
        void queryClient.invalidateQueries({ queryKey: SOFTWARE_PROJECTS_QUERY_KEY });
        onSaved();
      },
    }),
  );

  const initialValues = resolveInitialScheduleValues(event, defaultDate, defaultStartTime);

  const form = createForm(() => ({
    defaultValues: initialValues,
    validators: {
      onChange: softwareScheduleFormSchema,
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
      return {
        mode: (isEdit ? 'edit' : 'create') as 'create' | 'edit',
        fields: {
          kind: toFieldState(values.current.kind, fieldMeta.current.kind, isSubmitted.current),
          title: toFieldState(values.current.title, fieldMeta.current.title, isSubmitted.current),
          category: toFieldState(
            values.current.category,
            fieldMeta.current.category,
            isSubmitted.current,
          ),
          color: toFieldState(values.current.color, fieldMeta.current.color, isSubmitted.current),
          date: toFieldState(values.current.date, fieldMeta.current.date, isSubmitted.current),
          startTime: toFieldState(
            values.current.startTime,
            fieldMeta.current.startTime,
            isSubmitted.current,
          ),
          endTime: toFieldState(
            values.current.endTime,
            fieldMeta.current.endTime,
            isSubmitted.current,
          ),
          projectId: toFieldState(
            values.current.projectId ? String(values.current.projectId) : '',
            fieldMeta.current.projectId,
            isSubmitted.current,
          ),
          note: toFieldState(values.current.note, fieldMeta.current.note, isSubmitted.current),
        },
      };
    },
    get state() {
      return {
        isSubmitting: mutation.current.isPending,
        error: readError(mutation.current.error),
      };
    },
    actions: {
      onChange: (field, value) => {
        form.setFieldValue(field, toScheduleFormValue(field, value) as never);
        form.setFieldMeta(field, (prev) => ({ ...prev, isTouched: true }));
        void form.validateField(field, 'change');
      },
      onBlur: (field) => {
        form.setFieldMeta(field, (prev) => ({ ...prev, isTouched: true }));
        void form.validateField(field, 'change');
      },
      onSubmit: () => {
        void form.handleSubmit();
      },
    },
  };
}
