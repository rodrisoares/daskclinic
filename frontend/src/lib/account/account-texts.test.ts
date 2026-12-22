// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { deviceText } from '@/lib/session/device-text';
import { activityText } from './activity-text';

describe('última atividade', () => {
  const now = new Date(2026, 11, 22, 14, 0).getTime();
  const before = (minutes: number) =>
    activityText(new Date(now - minutes * 60_000).toISOString(), now);

  it.each([
    [0, 'Agora'],
    [1, 'Há 1 minuto'],
    [59, 'Há 59 minutos'],
    [60, 'Há 1 hora'],
    [150, 'Há 2 horas'],
    [24 * 60, '21/12/2026, 14:00'],
  ])('%i minutos atrás: %s', (minutes, text) => {
    expect(before(minutes)).toBe(text);
  });

  it('com o relógio do aparelho atrasado, não conta para trás', () => {
    expect(before(-10)).toBe('Agora');
  });
});

it('o nome do aparelho, com o que o navegador contou', () => {
  expect(deviceText({ browser: 'Chrome', os: 'Windows 10/11' })).toBe(
    'Chrome no Windows 10 ou 11',
  );
  expect(deviceText({ browser: null, os: 'iOS' })).toBe('iOS');
  expect(deviceText({ browser: null, os: null })).toBe('Aparelho desconhecido');
});
