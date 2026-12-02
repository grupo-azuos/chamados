import { type ComputerListItem } from '@template/shared/schemas/computer.schema';

/**
 * Uma MÁQUINA INVENTADA para os testes e as histórias das telas de computador (inventário,
 * descarte): cada teste diz só o que muda. Nada aqui é dado real.
 */
const GB = 1024 ** 3;

export function computerOf(over: Partial<ComputerListItem> = {}): ComputerListItem {
  return {
    ticketsThisMonth: 0,
    preventiveStatus: 'ok',
    lastPreventiveAt: '2026-10-01T12:00:00.000Z',
    activeAlerts: 0,
    activeAlertMetrics: [],
    id: 9,
    name: 'RECEPCAO-09',
    displayName: 'Recepção — micro do balcão',
    responsibleId: 'person-exemplo',
    responsibleName: 'Pessoa Exemplo',
    responsibleAvatarUrl: null,
    departmentId: null,
    departmentName: null,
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
      totalMemoryBytes: 4 * GB,
      macAddress: null,
      localIp: null,
      totalDiskBytes: null,
      freeDiskBytes: null,
      uptimeSeconds: null,
      bootTime: null,
    },
    healthScore: 88,
    healthStatus: 'attention',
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
