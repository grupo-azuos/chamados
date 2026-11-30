import { render, screen } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import tokensCss from '$lib/theme/tokens.css?raw';

import Harness from './azuos-table-harness.test.svelte';

describe('AzuosTable', () => {
  // feliz
  it('draws a real table with header, rows and actions', () => {
    render(Harness);

    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Peça' })).toBeInTheDocument();
    expect(screen.getByRole('cell', { name: 'Memória 8 GB' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Ver histórico' })).toBeInTheDocument();
  });

  /* A aparência da casa mora aqui, não no `ui/table`: superfície de cartão por fora. */
  it('wraps the table in a card surface', () => {
    const { container } = render(Harness);

    const surface = container.querySelector('[data-slot="table-surface"]');
    expect(surface?.className).toContain('rounded-surface');
    expect(surface?.className).toContain('shadow-card');
  });

  it('shows the footer with the source and the count', () => {
    render(Harness, { props: { hasFooter: true } });

    expect(screen.getByText('Estoque de peças')).toBeInTheDocument();
    expect(screen.getByText('1 peça')).toBeInTheDocument();
  });

  /* Texto comprido quebra na célula; só a célula de ações fica numa linha só. */
  it('lets cell text wrap and keeps the screen class', () => {
    render(Harness, { props: { cellClass: 'font-medium' } });

    const cell = screen.getByRole('cell', { name: 'Memória 8 GB' });
    expect(cell.className).toContain('whitespace-normal');
    expect(cell.className).toContain('font-medium');
  });

  // triste
  it('draws no footer when the screen gives none', () => {
    render(Harness);

    expect(screen.queryByText('Estoque de peças')).toBeNull();
  });

  it('lets the screen drop the surface when the table already lives in a card', () => {
    const { container } = render(Harness, {
      props: { containerClass: 'rounded-none border-0 shadow-none' },
    });

    const surface = container.querySelector('[data-slot="table-surface"]');
    expect(surface?.className).toContain('rounded-none');
    expect(surface?.className).not.toContain('rounded-surface');
  });

  // feliz
  /* A ação da linha é a coluna estreita presa à direita, e o clique nela não abre a linha. */
  it('keeps the row actions in a narrow sticky column that does not open the row', async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    render(Harness, { props: { onRowClick } });

    const button = screen.getByRole('button', { name: 'Mais ações' });
    const cell = button.closest('[data-slot="table-actions-cell"]');
    expect(cell?.className).toContain('table-sticky-end');
    expect(cell?.className).toContain('w-px');
    await user.click(button);

    expect(onRowClick).not.toHaveBeenCalled();
    const head = document.querySelector('[data-slot="table-actions-head"]');
    expect(head).toHaveTextContent('Ações');
    expect(head?.querySelector('.sr-only')).not.toBeNull();
  });

  // feliz
  /* A linha acende como UMA superfície: o véu é o mesmo no mouse, no menu aberto e na linha
     escolhida, e a célula presa acende nesses mesmos estados, com a mesma duração da linha. */
  it('lights the sticky actions cell together with the row, with the same veil', () => {
    render(Harness);

    const row = screen.getByRole('button', { name: 'Mais ações' }).closest('tr');
    expect(row?.className).toContain('hover:bg-hover-veil');
    expect(row?.className).toContain('has-aria-expanded:bg-hover-veil');
    expect(row?.className).toContain('data-[state=selected]:bg-hover-veil');
    expect(row?.className).toContain('transition-colors');

    const sticky = tokensCss.slice(tokensCss.indexOf('@utility table-sticky-end'));
    const rule = sticky.slice(0, sticky.indexOf('\n}\n'));
    expect(rule).toContain('transition-property: box-shadow');
    expect(rule).toContain('var(--default-transition-duration');
    expect(rule).toContain("tr[data-state='selected'] > &");
    expect(rule).toContain("tr:has([aria-expanded='true']) > &");
  });

  // triste
  /* Uma segunda camada de fundo (`background-image`) não anima: acendia de uma vez, fora do tempo
     da linha. Ela não pode voltar, nem o cinza próprio do shadcn na linha. */
  it('draws no second background layer on the sticky cell, nor the shadcn grey on the row', () => {
    render(Harness);

    const row = screen.getByRole('button', { name: 'Mais ações' }).closest('tr');
    expect(row?.className).not.toContain('bg-muted');
    const sticky = tokensCss.slice(tokensCss.indexOf('@utility table-sticky-end'));
    const rule = sticky.slice(0, sticky.indexOf('\n}\n'));
    expect(rule).not.toContain('background-image');
  });

  // feliz
  it('cuts long cell text in one line, with the column ceiling', () => {
    const { container } = render(Harness);

    const text = container.querySelector('[data-slot="table-text"] > span');
    expect(text).toHaveTextContent('Placa-mãe com nome comprido');
    expect(text?.className).toContain('truncate');
    expect(text?.className).toContain('max-w-72');
  });

  // triste
  it('shows the dash for an empty cell text', () => {
    render(Harness);

    expect(screen.getByText('-')).toBeInTheDocument();
  });

  it('writes the header as a sentence, not in spaced capitals', () => {
    render(Harness);

    const head = screen.getByRole('columnheader', { name: 'Peça' });
    expect(head.className).not.toContain('uppercase');
  });

  // feliz
  /* A linha que abre: o clique em qualquer célula abre o registro, e no teclado ela entra no Tab
     e abre com Enter ou Espaço. */
  it('opens the record from any cell and from the keyboard', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(Harness, { props: { onOpen } });

    const row = screen.getByText('Fonte 500 W').closest('tr')!;
    expect(row).toHaveAttribute('tabindex', '0');
    expect(row.className).toContain('cursor-pointer');
    await user.click(screen.getByText('Fonte 500 W'));
    expect(onOpen).toHaveBeenCalledTimes(1);

    row.focus();
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(onOpen).toHaveBeenCalledTimes(3);
  });

  // triste
  /* O que tem ação própria dentro da linha faz só a sua ação: o botão da célula, o da coluna de
     ações e o Enter num botão de dentro não abrem o registro junto. A linha sem `onOpen` não entra
     no Tab. */
  it('does not open from a button inside the row, and a plain row stays out of the Tab order', async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    render(Harness, { props: { onOpen } });

    await user.click(screen.getByRole('button', { name: 'Ver extrato' }));
    await user.click(screen.getByRole('button', { name: 'Ações da fonte' }));
    screen.getByRole('button', { name: 'Ver extrato' }).focus();
    await user.keyboard('{Enter}');

    expect(onOpen).not.toHaveBeenCalled();
    expect(screen.getByText('Memória 8 GB').closest('tr')).not.toHaveAttribute('tabindex');
  });
});
