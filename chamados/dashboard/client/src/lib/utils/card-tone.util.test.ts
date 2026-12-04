import { describe, expect, it } from 'vitest';

import {
  CARD_HUES,
  cardColorFromHex,
  cardHueOf,
  cardToneClasses,
  cardToneVeilOf,
} from './card-tone.util';

describe('cardToneVeilOf', () => {
  // feliz
  it('mixes the accent at 16% over transparent', () => {
    expect(cardToneVeilOf('yellow')).toBe('color-mix(in srgb, var(--hue-yellow) 16%, transparent)');
  });

  // triste
  it('falls back to the neutral accent without a tone', () => {
    expect(cardToneVeilOf(null)).toContain('var(--hue-slate)');
  });
});

describe('card tone', () => {
  // feliz
  it('maps every state name to its accent and keeps an accent as it is', () => {
    expect(cardHueOf('danger')).toBe('red');
    expect(cardHueOf('warning')).toBe('yellow');
    expect(cardHueOf('info')).toBe('steel');
    expect(cardHueOf('success')).toBe('green');
    expect(cardHueOf('brand')).toBe('blue');
    expect(cardHueOf('plum')).toBe('plum');
  });

  it('gives every accent its dot, text, swatch and colour, all from tokens', () => {
    expect(CARD_HUES).toHaveLength(8);
    for (const hue of CARD_HUES) {
      /* O amarelo é claro: o ícone na bolinha dele é escuro (`on-yellow`), e como texto ele é o
         `-ink`, para não sumir no tema claro. */
      const isYellow = hue === 'yellow';
      const onHue = isYellow ? 'text-on-yellow' : 'text-on-hue';
      expect(cardToneClasses(hue)).toEqual({
        dot: `bg-hue-${hue} ${onHue}`,
        text: isYellow ? 'text-hue-yellow-ink' : `text-hue-${hue}`,
        swatch: `bg-hue-${hue}`,
        color: `var(--hue-${hue})`,
        style: '',
      });
    }
  });

  it('keeps a picked colour exactly as the person chose it', () => {
    expect(cardColorFromHex('#EA580C')).toBe('#ea580c');
    expect(cardColorFromHex('#6b7280')).toBe('#6b7280');
  });

  it('paints a picked colour through the picked token, with its own style', () => {
    expect(cardToneClasses('#1d4ed8')).toEqual({
      dot: 'bg-hue-picked text-on-hue',
      text: 'text-hue-picked',
      swatch: 'bg-hue-picked',
      color: '#1d4ed8',
      style: '--hue-picked: #1d4ed8;',
    });
    expect(cardToneVeilOf('#1d4ed8')).toBe('color-mix(in srgb, #1d4ed8 16%, transparent)');
  });

  it('puts a dark icon over a light picked colour', () => {
    expect(cardToneClasses('#fde68a').dot).toBe('bg-hue-picked text-on-yellow');
  });

  // triste
  it('falls back to slate for nothing, an unknown name or a broken colour', () => {
    expect(cardHueOf(undefined)).toBe('slate');
    expect(cardHueOf('purple' as never)).toBe('slate');
    expect(cardColorFromHex('vermelho')).toBe('slate');
    expect(cardColorFromHex(null)).toBe('slate');
    expect(cardColorFromHex('#12', 'blue')).toBe('blue');
    expect(cardToneClasses('slate').style).toBe('');
  });
});
