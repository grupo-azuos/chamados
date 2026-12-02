/**
 * "Ver sempre em cards" — uma preferência do SISTEMA, não de uma tela: quem prefere cards liga
 * uma vez e toda tabela do painel (as que já tinham modo cards no celular) passa a abrir assim,
 * em qualquer largura. Como o tema (`lib/theme`), o `$state` vive no escopo do MÓDULO:
 * compartilhado por quem importar, e não copiado por tela.
 *
 * CARDS POR PADRÃO (padrão de tela de dados, skill `ui-standards`): quem nunca tocou no botão vê
 * a grade de cards em qualquer largura. Quem escolhe a lista grava `auto` — a lista no computador e
 * os cards no celular, onde a tabela não cabe.
 */

export type TableView = 'auto' | 'cards';

const STORAGE_KEY = 'azuos-table-view';

function loadInitial(): TableView {
  if (typeof window === 'undefined') return 'cards';

  return window.localStorage.getItem(STORAGE_KEY) === 'auto' ? 'auto' : 'cards';
}

let view = $state<TableView>(loadInitial());

export function useTableViewModel() {
  return {
    get view() {
      return view;
    },
    /** O que cada tela pergunta: "devo forçar cards, mesmo tendo espaço para a tabela?" */
    get forceCards() {
      return view === 'cards';
    },
    actions: {
      onToggle: () => {
        view = view === 'cards' ? 'auto' : 'cards';
        if (typeof window !== 'undefined') window.localStorage.setItem(STORAGE_KEY, view);
      },
    },
  };
}
