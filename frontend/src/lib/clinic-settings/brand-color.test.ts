// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  BRAND_COLORS,
  brandColorInfo,
  contrast,
  DEFAULT_BRAND_COLOR,
  isBrandColor,
} from './brand-color';

describe('a cor da clínica', () => {
  it.each(['#1976D2', '#abcdef', ' #ABCDEF '])('aceita %s', (color) => {
    expect(isBrandColor(color)).toBe(true);
  });

  it.each(['', '1976D2', '#FFF', '#12345G', '#1234567'])(
    'recusa "%s"',
    (color) => {
      expect(isBrandColor(color)).toBe(false);
    },
  );

  it.each([...BRAND_COLORS.map(({ hex }) => hex), '#FFFFFF', '#000000'])(
    'dá para ler texto em cima e no branco com %s',
    (hex) => {
      const { background, text, onWhite } = brandColorInfo(hex);
      expect(contrast(background, text)).toBeGreaterThanOrEqual(4);
      expect(contrast(onWhite, '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    },
  );

  it('usa texto escuro e escurece no branco uma cor clara', () => {
    const info = brandColorInfo('#F5C542');
    expect(info.text).toBe('#1A1A2E');
    expect(info.onWhite).not.toBe('#F5C542');
    expect(info.reading).toContain('texto escuro');
    expect(info.reading).toContain(info.onWhite);
  });

  it('mostra a cor padrão enquanto o código está incompleto', () => {
    expect(brandColorInfo('#12').background).toBe(DEFAULT_BRAND_COLOR);
  });
});
