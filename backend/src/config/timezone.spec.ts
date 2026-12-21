import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { APP_TIME_ZONE, applyAppTimeZone, timeZoneProblem } from './timezone';

describe('timeZoneProblem', () => {
  it.each([undefined, '', '  ', 'UTC', 'Etc/UTC', ' UTC '])(
    'aceita o TZ %p',
    (TZ) => {
      expect(timeZoneProblem({ TZ })).toBeNull();
    },
  );

  it.each(['America/Sao_Paulo', 'America/Manaus', 'GMT-3', 'utc'])(
    'recusa o TZ %p, dizendo qual veio',
    (TZ) => {
      expect(timeZoneProblem({ TZ })).toBe(
        `TZ precisa ser UTC (ou ficar vazia), e não "${TZ}". A API grava as datas em UTC e mostra cada clínica no fuso dela.`,
      );
    },
  );
});

describe('applyAppTimeZone', () => {
  const original = process.env.TZ;

  afterEach(() => {
    process.env.TZ = original;
  });

  it('grava UTC no ambiente recebido', () => {
    const env: Record<string, string | undefined> = {};

    applyAppTimeZone(env);

    expect(env.TZ).toBe('UTC');
    expect(APP_TIME_ZONE).toBe('UTC');
  });

  // Num processo à parte: o Jest isola o `process.env` de cada arquivo, e o
  // fuso das datas só muda com o ambiente de verdade do processo.
  it('muda o fuso das datas do processo na hora', () => {
    const script = [
      "const { applyAppTimeZone } = require('./src/config/timezone.ts');",
      "const at = new Date('2026-12-21T02:30:00.000Z');",
      'const before = at.getHours();',
      'applyAppTimeZone();',
      'console.log(JSON.stringify({ before, after: at.getHours(), day: at.getDate() }));',
    ].join('\n');
    const result = spawnSync(
      process.execPath,
      ['--import', 'tsx', '-e', script],
      {
        cwd: resolve(__dirname, '..', '..'),
        env: { ...process.env, TZ: 'America/Sao_Paulo' },
        encoding: 'utf8',
      },
    );

    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toEqual({
      before: 23,
      after: 2,
      day: 21,
    });
  });

  it('os testes já rodam em UTC', () => {
    expect(original).toBe('UTC');
  });
});
