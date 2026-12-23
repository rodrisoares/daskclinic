// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { THEME_COLORS } from '@/lib/theme/theme';
import css from './theme-colors.css?raw';

type Rgba = [r: number, g: number, b: number, a: number];

function readBlock(selector: string): Map<string, string> {
  const body = new RegExp(`^${selector} \\{([\\s\\S]*?)^\\}`, 'm').exec(css);
  return new Map(
    [...(body?.[1] ?? '').matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [
      match[1],
      match[2],
    ]),
  );
}

const THEMES = { claro: readBlock(':root'), escuro: readBlock('\\.dark') };

function parse(value: string | undefined): Rgba {
  const hex = /^#([0-9a-f]{6})$/.exec(value ?? '');
  if (hex) {
    const number = parseInt(hex[1], 16);
    return [number >> 16, (number >> 8) & 255, number & 255, 1];
  }
  const rgb = /^rgb\((\d+) (\d+) (\d+) \/ (\d+)%\)$/.exec(value ?? '');
  if (!rgb) throw new Error(`Cor não reconhecida: ${value}`);
  const [r, g, b, a] = rgb.slice(1).map(Number);
  return [r, g, b, a / 100];
}

function over([r, g, b, a]: Rgba, base: Rgba): Rgba {
  const mix = (top: number, bottom: number) => top * a + bottom * (1 - a);
  return [mix(r, base[0]), mix(g, base[1]), mix(b, base[2]), 1];
}

function luminance([r, g, b]: Rgba): number {
  const [lr, lg, lb] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

/** O contraste entre duas cores. A de fundo pode ser translúcida, sobre outra. */
function contrast(
  theme: Map<string, string>,
  text: string,
  background: string,
  base = 'surface',
): number {
  const back = over(parse(theme.get(background)), parse(theme.get(base)));
  const front = over(parse(theme.get(text)), back);
  const [light, dark] = [luminance(front), luminance(back)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}

const STATUSES = [
  'solicitado',
  'agendado',
  'confirmado',
  'chegou',
  'em-atendimento',
  'finalizado',
  'faltou',
  'cancelado',
].map((name) => [`status-${name}-text`, `status-${name}-bg`] as const);

const AVATARS = [
  ...['rosa', 'azul', 'verde', 'lilas', 'laranja'].map((name) => `pro-${name}`),
  'team-cinza',
  'team-agua',
].map((name) => [`${name}-text`, `${name}-bg`] as const);

/** Texto sobre fundo: 4,5:1. O terceiro nome é o que fica atrás do translúcido. */
const TEXT_PAIRS: (readonly [text: string, back: string, base?: string])[] = [
  ['text', 'surface-root'],
  ['text', 'surface'],
  ['text-label', 'surface'],
  ['text-subtle', 'surface-overlay'],
  ['text-muted', 'surface'],
  ['text-muted', 'surface-nav'],
  ['text-muted', 'surface-overlay'],
  ['text-muted', 'surface-root'],
  ['text-muted', 'search'],
  ['text-placeholder', 'surface-input'],
  ['text-subtle', 'input-disabled'],
  ['nav-text', 'surface-nav'],
  ['nav-text', 'nav-hover', 'surface-nav'],
  ['nav-bar-text', 'surface-nav'],
  ['nav-active-text', 'surface-active', 'surface-nav'],
  ['nav-active-text', 'surface-active', 'surface-overlay'],
  ['brand-foreground', 'brand'],
  ['brand-foreground', 'brand-hover'],
  ['link', 'surface'],
  ['link', 'surface-overlay'],
  ['error-text', 'surface-overlay'],
  ['error-foreground', 'error'],
  ['button-danger-foreground', 'button-danger'],
  ['success-soft-text', 'success-soft'],
  ['error-soft-text', 'error-soft'],
  ['warning-soft-text', 'warning-soft'],
  ['warning-strong-text', 'warning-strong'],
  ['info-text', 'info-soft'],
  ['info-text', 'surface-active'],
  ...['neutral', 'success', 'warning', 'danger', 'info'].map(
    (tone) => [`tag-${tone}-text`, `tag-${tone}-bg`] as const,
  ),
  ['error-text', 'surface'],
  ['text', 'surface-raised-2'],
  ['text-placeholder', 'surface-raised-2'],
  ['text-label', 'surface-raised'],
  ['toast-foreground', 'surface-inverse'],
  ['toast-action', 'surface-inverse'],
  ['promo-text', 'promo-end'],
  ['success-text', 'surface'],
  ...STATUSES,
  ...AVATARS,
];

/** Bordas de campo e anel de foco: 3:1. */
const SHAPE_PAIRS = [
  ['input-border', 'surface'],
  ['input-border-error', 'surface'],
  ['switch-off', 'surface'],
  ['switch-off', 'surface-overlay'],
  ['toast-success', 'surface-inverse'],
  ['toast-error', 'surface-inverse'],
  ['focus-ring', 'surface-root'],
  ['focus-ring', 'surface-nav'],
  ['focus-ring', 'surface-overlay'],
] as const;

describe.each(Object.entries(THEMES))('cores do tema %s', (_name, theme) => {
  it.each(TEXT_PAIRS.map(([text, back, base]) => ({ text, back, base })))(
    'texto $text sobre $back: 4,5:1',
    ({ text, back, base }) => {
      expect(contrast(theme, text, back, base)).toBeGreaterThanOrEqual(4.5);
    },
  );

  it.each(SHAPE_PAIRS)('%s sobre %s: 3:1', (shape, back) => {
    expect(contrast(theme, shape, back)).toBeGreaterThanOrEqual(3);
  });
});

describe('variáveis', () => {
  it('os dois temas têm as mesmas', () => {
    expect([...THEMES.escuro.keys()]).toEqual([...THEMES.claro.keys()]);
  });

  it('a barra do navegador tem a cor da barra do topo', () => {
    expect(THEME_COLORS.light).toBe(THEMES.claro.get('surface'));
    expect(THEME_COLORS.dark).toBe(THEMES.escuro.get('surface'));
  });
});
