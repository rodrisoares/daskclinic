/** As cores prontas da clínica. */
export const BRAND_COLORS = [
  { hex: '#1976D2', name: 'Azul' },
  { hex: '#7A2E5C', name: 'Vinho' },
  { hex: '#0F766E', name: 'Verde-petróleo' },
  { hex: '#B45309', name: 'Âmbar' },
  { hex: '#D6457A', name: 'Rosa' },
  { hex: '#F5C542', name: 'Amarelo' },
];

export const DEFAULT_BRAND_COLOR = BRAND_COLORS[0].hex;

const WHITE = '#FFFFFF';
const DARK = '#1A1A2E';
/** O contraste mínimo de um texto comum (WCAG AA). */
const MIN_CONTRAST = 4.5;

export const isBrandColor = (text: string): boolean =>
  /^#[0-9A-F]{6}$/i.test(text.trim());

const channels = (hex: string): number[] =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16));

function luminance(hex: string): number {
  const [red, green, blue] = channels(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrast(one: string, other: string): number {
  const [light, dark] = [luminance(one), luminance(other)].sort(
    (a, b) => b - a,
  );
  return (light + 0.05) / (dark + 0.05);
}

const darken = (hex: string, factor: number): string =>
  `#${channels(hex)
    .map((channel) =>
      Math.round(channel * factor)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`.toUpperCase();

export interface BrandColorInfo {
  background: string;
  /** A cor do texto em cima dela. */
  text: string;
  /** A cor de um texto em fundo branco: a própria ou um tom mais escuro. */
  onWhite: string;
  reading: string;
}

/** O que dá para ler com a cor. Uma cor inválida mostra a padrão. */
export function brandColorInfo(color: string): BrandColorInfo {
  const background = isBrandColor(color)
    ? color.trim().toUpperCase()
    : DEFAULT_BRAND_COLOR;
  const withWhite = contrast(background, WHITE);
  const withDark = contrast(background, DARK);
  const isWhite = withWhite >= withDark;
  let onWhite = background;
  for (
    let factor = 0.95;
    contrast(onWhite, WHITE) < MIN_CONTRAST && factor > 0.2;
    factor -= 0.05
  ) {
    onWhite = darken(background, factor);
  }
  const ratio = Math.max(withWhite, withDark).toFixed(1).replace('.', ',');
  return {
    background,
    text: isWhite ? WHITE : DARK,
    onWhite,
    reading:
      `Leitura garantida: sobre esta cor o sistema usa texto ${isWhite ? 'branco' : 'escuro'} (contraste ${ratio}:1). ` +
      (onWhite === background
        ? 'Em fundo branco, preços e links usam a própria cor.'
        : `Em fundo branco, preços e links saem num tom mais escuro (${onWhite}) para manter o contraste AA.`),
  };
}
