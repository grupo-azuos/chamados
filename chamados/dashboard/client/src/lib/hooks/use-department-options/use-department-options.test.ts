import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('$lib/api/departments.api', () => ({ departmentsApi: { catalog: vi.fn() } }));

import { departmentsApi } from '$lib/api/departments.api';
import Harness from './use-department-options-harness.test.svelte';
import { type DepartmentOptionsModel } from './use-department-options.svelte';

function mount(): DepartmentOptionsModel {
  let model!: DepartmentOptionsModel;
  render(Harness, { onReady: (ready: DepartmentOptionsModel) => (model = ready) });

  return model;
}

describe('useDepartmentOptionsModel', () => {
  beforeEach(() => vi.clearAllMocks());

  // feliz
  it('offers only the HR departments, without the fixed local ones', async () => {
    vi.mocked(departmentsApi.catalog).mockResolvedValue({
      rh: ['Contábil', 'Fiscal'],
      rhOptions: [
        { id: 3, name: 'Contábil' },
        { id: 7, name: 'Fiscal' },
      ],
      local: ['ANALYZE'],
      isRhAvailable: true,
    });
    const model = mount();

    await waitFor(() => expect(model.isLoading).toBe(false));

    expect(model.options).toEqual([
      { value: 'Contábil', label: 'Contábil' },
      { value: 'Fiscal', label: 'Fiscal' },
    ]);
    expect(model.isRhAvailable).toBe(true);
    expect(model.officialOptions).toEqual([
      { value: '3', label: 'Contábil' },
      { value: '7', label: 'Fiscal' },
    ]);
    expect(model).not.toHaveProperty('locationOptions');
  });

  // triste
  it('says HR is unavailable and offers no department instead of the fixed ones', async () => {
    vi.mocked(departmentsApi.catalog).mockResolvedValue({
      rh: [],
      rhOptions: [],
      local: ['ANALYZE', 'CERTIFICADO', 'RECEPÇÃO'],
      isRhAvailable: false,
    });
    const model = mount();

    await waitFor(() => expect(model.isRhAvailable).toBe(false));

    expect(model.options).toEqual([]);
    expect(model.officialOptions).toEqual([]);
  });

  // triste
  it('offers nothing while the HR list is still loading', () => {
    vi.mocked(departmentsApi.catalog).mockReturnValue(new Promise(() => {}));
    const model = mount();

    expect(model.isLoading).toBe(true);
    expect(model.isRhAvailable).toBe(true);
    expect(model.options).toEqual([]);
  });
});
