import {
  networkEventTypeLabel,
  networkSeverityLabel,
} from '@template/shared/domain/network-event.util';
import { type NetworkEvent } from '@template/shared/schemas/network-event.schema';

import { type DataViewConfig } from '$lib/hooks/use-data-view/use-data-view.svelte';

/**
 * A DEFINIÇÃO DA TELA DE DADOS DA REDE — o que a busca olha, os quatro cards, os outros indicadores,
 * o TIPO DE AVISO em destaque e os filtros do painel. Tudo sai do que o evento JÁ TEM (tipo,
 * gravidade, link, provedor, origem, se foi resolvido). O PERÍODO (7, 30 ou 90 dias) continua no
 * cabeçalho e vai ao servidor: ele decide quais eventos vêm.
 *
 * Regra pura: o `useDataView` aplica, e o teste confere cada recorte.
 */

/** Os tipos de aviso que são instabilidade (o link no ar, mas ruim). */
const UNSTABLE_TYPES: readonly string[] = ['high_latency', 'packet_loss'];

/** Os campos da busca: o tipo, a gravidade, o título, a mensagem, o link, o provedor e a origem. */
export function networkSearchFields(event: NetworkEvent): string[] {
  return [
    networkEventTypeLabel(event.type),
    networkSeverityLabel(event.severity),
    event.title,
    event.message ?? '',
    event.linkName ?? '',
    event.provider ?? '',
    event.source,
  ];
}

export const networkDataViewConfig: DataViewConfig<NetworkEvent> = {
  searchFieldsOf: networkSearchFields,
  cards: [
    /* "Em aberto" e "Quedas" eram os atalhos dos cartões do topo. */
    { key: 'open', matches: (event) => event.resolvedAt === null },
    { key: 'outages', matches: (event) => event.type === 'wan_down' },
    { key: 'unstable', matches: (event) => UNSTABLE_TYPES.includes(event.type) },
    { key: 'resolved', matches: (event) => event.resolvedAt !== null },
  ],
  indicators: [
    { key: 'critical', matches: (event) => event.severity === 'critical' },
    { key: 'failover', matches: (event) => event.type === 'failover' },
    { key: 'manual', matches: (event) => event.source.trim().toLowerCase() === 'manual' },
  ],
  featuredFilter: {
    key: 'type',
    defaultValue: '',
    matches: (event, value) => event.type === value,
  },
  panelFilters: [
    { key: 'severity', defaultValue: '', matches: (event, value) => event.severity === value },
    { key: 'link', defaultValue: '', matches: (event, value) => event.linkName === value },
    { key: 'source', defaultValue: '', matches: (event, value) => event.source === value },
  ],
};
