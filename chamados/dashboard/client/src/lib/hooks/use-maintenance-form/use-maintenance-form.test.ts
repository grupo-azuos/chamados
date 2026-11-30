import { type ComputerListItem } from '@template/shared/schemas/computer.schema';
import { type Maintenance } from '@template/shared/schemas/maintenance.schema';
import { render, waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '$lib/api/http-client';
import Harness from './use-maintenance-form-harness.test.svelte';
import { personIdsByNames, type MaintenanceFormModel } from './use-maintenance-form.svelte';

vi.mock('$lib/api/maintenances.api', () => ({
  maintenancesApi: { create: vi.fn(), update: vi.fn() },
}));

vi.mock('$lib/api/computers.api', () => ({
  computersApi: { list: vi.fn() },
}));

vi.mock('$lib/api/tickets.api', () => ({
  ticketsApi: {
    staffOptions: vi.fn().mockResolvedValue([
      { id: 'u-suporte', name: 'Suporte TI', avatarUrl: null },
      { id: 'u-ana', name: 'Ana Souza', avatarUrl: null },
    ]),
  },
}));

const { maintenancesApi } = await import('$lib/api/maintenances.api');
const { computersApi } = await import('$lib/api/computers.api');

const GB = 1024 ** 3;

function computer(over: Partial<ComputerListItem> = {}): ComputerListItem {
  return {
    ticketsThisMonth: 0,
    preventiveStatus: 'ok',
    lastPreventiveAt: '2026-10-01T12:00:00.000Z',
    activeAlerts: 0,
    activeAlertMetrics: [],
    id: 3,
    name: 'CONTABIL-03',
    displayName: 'Contábil — mesa do fechamento',
    responsibleId: 'person-daniela-prado',
    responsibleName: 'Daniela Prado',
    responsibleAvatarUrl: null,
    departmentId: 2,
    departmentName: 'Contábil',
    notes: null,
    kind: 'desktop',
    hardware: {
      os: null,
      platform: null,
      platformVersion: null,
      kernelVersion: null,
      arch: null,
      cpuModel: null,
      logicalCpus: null,
      physicalCpus: null,
      totalMemoryBytes: 8 * GB,
      macAddress: null,
      localIp: null,
      totalDiskBytes: null,
      freeDiskBytes: null,
      uptimeSeconds: null,
      bootTime: null,
    },
    healthScore: 100,
    healthStatus: 'good',
    warnings: [],
    isOnline: false,
    lastSeenAt: null,
    agentVersion: null,
    isArchived: false,
    isBlocked: false,
    blockReason: null,
    disposedAt: null,
    disposalType: null,
    disposalReason: null,
    createdAt: '2026-05-01T12:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    ...over,
  };
}

function maintenance(over: Partial<Maintenance> = {}): Maintenance {
  return {
    id: 5,
    computerId: 3,
    computerName: 'CONTABIL-03',
    computerDisplayName: 'Contábil — mesa do fechamento',
    computerDepartment: 'contabil',
    otherMachine: null,
    type: 'corrective',
    description: 'Cooler substituído.',
    performedBy: 'Suporte TI',
    performedAt: '2026-09-20T12:00:00.000Z',
    createdAt: '2026-09-20T13:00:00.000Z',
    createdBy: 'suporte@azuos.local',
    updatedAt: null,
    updatedBy: null,
    archive: null,
    ...over,
  };
}

function mountModel(
  props: {
    maintenance?: Maintenance | null;
    computerId?: number | null;
    onSaved?: () => void;
  } = {},
): MaintenanceFormModel {
  let model!: MaintenanceFormModel;
  render(Harness, {
    props: { ...props, onReady: (ready: MaintenanceFormModel) => (model = ready) },
  });

  return model;
}

describe('useMaintenanceFormModel', () => {
  beforeEach(() => {
    vi.mocked(computersApi.list).mockResolvedValue({
      items: [computer(), computer({ id: 1, name: 'RECEPCAO-01', displayName: null })],
      total: 2,
      page: 1,
      pageSize: 200,
    });
    vi.mocked(maintenancesApi.create).mockResolvedValue(maintenance());
    vi.mocked(maintenancesApi.update).mockResolvedValue(maintenance());
  });

  // feliz
  it('offers the machines by the nickname people use, with the technical name along', async () => {
    const model = mountModel();

    await waitFor(() => expect(model.data.machines).toHaveLength(2));
    expect(model.data.machines[0]?.label).toBe('Contábil — mesa do fechamento (CONTABIL-03)');
    expect(model.data.machines[1]?.label).toBe('RECEPCAO-01');
    /* O diálogo de busca mostra o nome, o código da etiqueta e o departamento de cada uma. */
    expect(model.data.machines[0]).toMatchObject({
      name: 'Contábil — mesa do fechamento',
      code: 'CONTABIL-03',
      department: 'Contábil',
    });
    expect(model.data.machines[1]).toMatchObject({ name: 'RECEPCAO-01', code: 'RECEPCAO-01' });
  });

  it('starts on the machine the reminder pointed at', () => {
    const model = mountModel({ computerId: 3 });

    expect(model.data.fields.computerId.value).toBe('3');
  });

  /* A data do campo é só AAAA-MM-DD. Assumir meia-noite faria o serviço feito no dia 20
     aparecer como dia 19 em qualquer fuso a oeste de Londres. */
  it('sends the service date at midday, so it never slips a day', async () => {
    const model = mountModel({ computerId: 3 });

    model.actions.onChange('performedAt', '2026-09-20');
    model.actions.onSubmit();

    await waitFor(() =>
      expect(maintenancesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ performedAt: '2026-09-20T12:00:00.000Z' }),
      ),
    );
  });

  it('drops the hand-typed equipment when a machine was chosen', async () => {
    const model = mountModel({ computerId: 3 });

    model.actions.onChange('otherMachine', 'Impressora');
    model.actions.onSubmit();

    await waitFor(() =>
      expect(maintenancesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ computerId: 3, otherMachine: null }),
      ),
    );
  });

  it('turns the person chosen into who did it, and finds the person of an old record by name', async () => {
    const model = mountModel({ maintenance: maintenance() });

    await waitFor(() => expect(model.data.fields.performedByIds.value).toBe('u-suporte'));
    expect(model.data.people.map((person) => person.name)).toEqual(['Suporte TI', 'Ana Souza']);
    model.actions.onChange('performedByIds', 'u-ana,u-suporte');
    model.actions.onSubmit();

    await waitFor(() =>
      expect(maintenancesApi.update).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ performedByIds: ['u-ana', 'u-suporte'] }),
      ),
    );
  });

  it('edits the existing record instead of creating another one', async () => {
    const model = mountModel({ maintenance: maintenance() });

    model.actions.onChange('description', 'Troquei o cooler e a pasta térmica');
    model.actions.onSubmit();

    await waitFor(() =>
      expect(maintenancesApi.update).toHaveBeenCalledWith(
        5,
        expect.objectContaining({ description: 'Troquei o cooler e a pasta térmica' }),
      ),
    );
    expect(maintenancesApi.create).not.toHaveBeenCalled();
  });

  // triste
  /* Sem máquina e sem equipamento escrito o registro não diz de quem é — e o formulário
     recusa antes de chamar a API. */
  it('refuses a record that names no equipment, without calling the API', async () => {
    const model = mountModel();

    model.actions.onChange('computerId', '');
    model.actions.onSubmit();

    await waitFor(() => expect(model.data.fields.otherMachine.error).not.toBeNull());
    expect(maintenancesApi.create).not.toHaveBeenCalled();
  });

  it('shows why the server refused, keeping the form alive', async () => {
    vi.mocked(maintenancesApi.create).mockRejectedValue(
      new ApiError(422, 'A máquina escolhida não existe mais.'),
    );
    const onSaved = vi.fn();
    const model = mountModel({ computerId: 3, onSaved });

    model.actions.onSubmit();

    await waitFor(() => expect(model.state.error).toBe('A máquina escolhida não existe mais.'));
    expect(onSaved).not.toHaveBeenCalled();
  });
});

describe('useMaintenanceFormModel — blur and the record being corrected', () => {
  beforeEach(() => {
    vi.mocked(computersApi.list).mockResolvedValue({
      items: [computer()],
      total: 1,
      page: 1,
      pageSize: 100,
    });
  });

  // triste
  it('shows the error of a field as soon as the person leaves it empty', async () => {
    const model = mountModel();

    model.actions.onChange('performedAt', '');
    model.actions.onBlur('performedAt');

    await waitFor(() => expect(model.data.fields.performedAt.error).not.toBeNull());
  });

  // feliz
  it('opens an equipment outside the inventory with blanks for what was never filled', () => {
    const model = mountModel({
      maintenance: maintenance({
        computerId: null,
        otherMachine: 'Impressora',
        description: null,
        performedBy: null,
      }),
    });

    expect(model.data.mode).toBe('edit');
    expect(model.data.fields.computerId.value).toBe('');
    expect(model.data.fields.otherMachine.value).toBe('Impressora');
    expect(model.data.fields.description.value).toBe('');
    expect(model.data.fields.performedByIds.value).toBe('');
  });
});

describe('useMaintenanceFormModel — equipment without a machine', () => {
  beforeEach(() => {
    vi.mocked(maintenancesApi.create).mockReset();
    vi.mocked(maintenancesApi.create).mockResolvedValue(maintenance());
    vi.mocked(computersApi.list).mockResolvedValue({
      items: [computer()],
      total: 1,
      page: 1,
      pageSize: 200,
    });
  });

  // feliz
  it('sends the hand-typed equipment when no machine was chosen', async () => {
    const model = mountModel();

    model.actions.onChange('otherMachine', '  Impressora da recepção  ');
    model.actions.onSubmit();

    await waitFor(() =>
      expect(maintenancesApi.create).toHaveBeenCalledWith(
        expect.objectContaining({ computerId: null, otherMachine: 'Impressora da recepção' }),
      ),
    );
  });
});

describe('personIdsByNames', () => {
  // feliz
  it('finds everyone an old record named, without caring about case or spaces', () => {
    const list = [
      { id: 'u-ana', name: 'Ana Souza' },
      { id: 'u-caio', name: 'Caio Reis' },
    ];

    expect(personIdsByNames(list, 'ana souza,  Caio Reis ')).toEqual(['u-ana', 'u-caio']);
  });

  // triste
  it('leaves out a name nobody has', () => {
    expect(personIdsByNames([{ id: 'u-ana', name: 'Ana Souza' }], 'Fulano de Fora')).toEqual([]);
  });
});
