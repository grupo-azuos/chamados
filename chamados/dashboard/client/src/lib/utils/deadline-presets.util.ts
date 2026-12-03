import { addDays } from '@template/shared/domain/task-flow.util';

export type DeadlinePresetKey = 'today' | 'tomorrow' | 'in_3_days' | 'in_7_days' | 'in_15_days';

export type DeadlinePreset = {
  key: DeadlinePresetKey;
  label: string;
  iso: string;
  isDisabled: boolean;
};

const PRESET_SPECS: readonly { key: DeadlinePresetKey; label: string; offsetDays: number }[] = [
  { key: 'today', label: 'Hoje', offsetDays: 0 },
  { key: 'tomorrow', label: 'Amanhã', offsetDays: 1 },
  { key: 'in_3_days', label: 'Em 3 dias', offsetDays: 3 },
  { key: 'in_7_days', label: 'Em 7 dias', offsetDays: 7 },
  { key: 'in_15_days', label: 'Em 15 dias', offsetDays: 15 },
];

const ISO_DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Normaliza uma data ISO (`YYYY-MM-DD`) ou retorna `null` se vazia/inválida. */
export function normalizeIsoDay(value: string | null | undefined): string | null {
  if (!value) return null;
  const clean = value.split('T')[0] ?? '';

  return ISO_DAY_PATTERN.test(clean) ? clean : null;
}

/**
 * Opções rápidas de prazo (só data) a partir do dia de referência (`todayIso`).
 * Atalhos anteriores a `minDate` ficam desabilitados para não violar a data de início.
 */
export function deadlinePresetsOf(
  todayIso: string,
  minDate?: string | null,
): DeadlinePreset[] {
  const min = normalizeIsoDay(minDate);

  return PRESET_SPECS.map((spec) => {
    const iso = addDays(todayIso, spec.offsetDays);

    return {
      key: spec.key,
      label: spec.label,
      iso,
      isDisabled: Boolean(min && iso < min),
    };
  });
}
