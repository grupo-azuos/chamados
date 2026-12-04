/**
 * Os SOTAQUES de card do grupo — a única fonte de cor de card.
 *
 * Card é sempre a superfície da marca; a cor entra só como sotaque: a bolinha do ícone, o número,
 * a marca d'água e a bolinha do selo. São oito tons sóbrios (`--hue-*` no `lib/theme/tokens.css`),
 * que clareiam no tema escuro para manter o contraste. As classes são escritas por extenso porque o
 * Tailwind só gera a classe que ele LÊ no código.
 */
import { cn } from '$lib/utils/cn';
import { isHexColor, isLightColor } from '$lib/utils/company-color.util';

export type AzuosCardHue =
  'blue' | 'red' | 'yellow' | 'green' | 'steel' | 'plum' | 'slate' | 'copper';

/** Os nomes de estado que as telas já usam, cada um preso a um sotaque. */
export type AzuosCardSemanticTone =
  'danger' | 'warning' | 'info' | 'success' | 'brand' | 'neutral' | 'default';

/**
 * Uma cor que a PESSOA escolheu no seletor (`#rrggbb`). Ela aparece EXATAMENTE como foi escolhida:
 * quem escolhe a cor de uma etapa ou de um projeto quer ver aquela cor, não o tom mais parecido.
 */
export type AzuosPickedColor = `#${string}`;

export type AzuosCardTone = AzuosCardHue | AzuosCardSemanticTone | AzuosPickedColor;

/** A cor de um cadastro: um dos sotaques ou a cor exata que a pessoa escolheu. */
export type AzuosCardColor = AzuosCardHue | AzuosPickedColor;

export type AzuosCardToneClasses = {
  /** A bolinha do ícone: o sotaque cheio, com o ícone em `on-hue`. */
  dot: string;
  /** O texto no sotaque (o número grande). */
  text: string;
  /** Só o fundo no sotaque (a bolinha pequena do selo, a barra do gráfico). */
  swatch: string;
  /** A cor do sotaque como valor CSS, para a marca d'água e o hover colorido. */
  color: string;
  /**
   * O `style` que acompanha as classes: na cor escolhida pela pessoa, ele leva a cor para as
   * classes `*-hue-picked`; nos sotaques, é vazio. Vai no MESMO elemento das classes.
   */
  style: string;
};

const SEMANTIC_HUE: Record<AzuosCardSemanticTone, AzuosCardHue> = {
  danger: 'red',
  warning: 'yellow',
  info: 'steel',
  success: 'green',
  brand: 'blue',
  neutral: 'slate',
  default: 'slate',
};

const HUE_CLASSES: Record<AzuosCardHue, Omit<AzuosCardToneClasses, 'style'>> = {
  blue: {
    dot: 'bg-hue-blue text-on-hue',
    text: 'text-hue-blue',
    swatch: 'bg-hue-blue',
    color: 'var(--hue-blue)',
  },
  red: {
    dot: 'bg-hue-red text-on-hue',
    text: 'text-hue-red',
    swatch: 'bg-hue-red',
    color: 'var(--hue-red)',
  },
  /* O amarelo é claro: o ícone na bolinha é escuro (`on-yellow`), e não o `on-hue`; e como texto
     ele é o `-ink`: o amarelo do grupo, puro, no número do card (ver `--hue-yellow-ink`). */
  yellow: {
    dot: 'bg-hue-yellow text-on-yellow',
    text: 'text-hue-yellow-ink',
    swatch: 'bg-hue-yellow',
    color: 'var(--hue-yellow)',
  },
  green: {
    dot: 'bg-hue-green text-on-hue',
    text: 'text-hue-green',
    swatch: 'bg-hue-green',
    color: 'var(--hue-green)',
  },
  steel: {
    dot: 'bg-hue-steel text-on-hue',
    text: 'text-hue-steel',
    swatch: 'bg-hue-steel',
    color: 'var(--hue-steel)',
  },
  plum: {
    dot: 'bg-hue-plum text-on-hue',
    text: 'text-hue-plum',
    swatch: 'bg-hue-plum',
    color: 'var(--hue-plum)',
  },
  slate: {
    dot: 'bg-hue-slate text-on-hue',
    text: 'text-hue-slate',
    swatch: 'bg-hue-slate',
    color: 'var(--hue-slate)',
  },
  copper: {
    dot: 'bg-hue-copper text-on-hue',
    text: 'text-hue-copper',
    swatch: 'bg-hue-copper',
    color: 'var(--hue-copper)',
  },
};

/** Os sotaques, na ordem em que os gráficos e os seletores de cor os usam. */
export const CARD_HUES = Object.keys(HUE_CLASSES) as AzuosCardHue[];

/** O sotaque de um tom: o nome de estado vira o sotaque combinado; um sotaque passa direto. */
export function cardHueOf(tone: AzuosCardTone | null | undefined): AzuosCardHue {
  if (!tone) return 'slate';
  if (tone in SEMANTIC_HUE) return SEMANTIC_HUE[tone as AzuosCardSemanticTone];

  return CARD_HUES.includes(tone as AzuosCardHue) ? (tone as AzuosCardHue) : 'slate';
}

/** Se o tom é uma cor escolhida pela pessoa (`#rrggbb`), e não um sotaque. */
export function isPickedColor(tone: AzuosCardTone | null | undefined): tone is AzuosPickedColor {
  return isHexColor(tone);
}

/** As classes do sotaque de um tom; na cor escolhida pela pessoa, as classes da cor exata. */
export function cardToneClasses(tone: AzuosCardTone | null | undefined): AzuosCardToneClasses {
  if (isPickedColor(tone)) return pickedColorClasses(tone);

  return { ...HUE_CLASSES[cardHueOf(tone)], style: '' };
}

/* A cor exata entra pela variável `--hue-picked`, que as classes `*-hue-picked` leem. Cor clara
   (um amarelo, um rosa claro) leva o ícone escuro por cima, como o sotaque amarelo. */
function pickedColorClasses(color: AzuosPickedColor): AzuosCardToneClasses {
  return {
    dot: cn('bg-hue-picked', isLightColor(color) ? 'text-on-yellow' : 'text-on-hue'),
    text: 'text-hue-picked',
    swatch: 'bg-hue-picked',
    color,
    style: `--hue-picked: ${color};`,
  };
}

/**
 * O VÉU NO TOM: o sotaque a 16%, por cima do fundo. É o hover do card colorido e o fundo da pill
 * de nível da notificação — transparente de propósito, para o texto por cima seguir no tom do tema
 * (escuro no claro, claro no escuro) em vez de brigar com um fundo cheio.
 */
export function cardToneVeilOf(tone: AzuosCardTone | null | undefined): string {
  return `color-mix(in srgb, ${cardToneClasses(tone).color} 16%, transparent)`;
}

/**
 * A cor que a PESSOA escolheu (`#rrggbb`) vira o tom do cadastro EXATAMENTE como foi escolhida.
 * Sem cor válida, fica o sotaque de reserva.
 */
export function cardColorFromHex(
  hex: string | null | undefined,
  fallback: AzuosCardHue = 'slate',
): AzuosCardColor {
  return isHexColor(hex) ? (hex.toLowerCase() as AzuosPickedColor) : fallback;
}
