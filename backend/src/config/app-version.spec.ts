import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  appVersion,
  resetAppVersionCache,
  resolveAppVersion,
} from './app-version';

describe('resolveAppVersion', () => {
  const none = () => null;

  it('usa o APP_VERSION do ambiente primeiro', () => {
    expect(
      resolveAppVersion(
        { APP_VERSION: ' v1.2.3 ', npm_package_version: '0.0.1' },
        () => '9.9.9',
      ),
    ).toBe('v1.2.3');
  });

  it('sem ele, a versão do npm, e depois a do package.json', () => {
    expect(resolveAppVersion({ npm_package_version: '0.0.1' }, none)).toBe(
      '0.0.1',
    );
    expect(resolveAppVersion({}, () => '0.0.2')).toBe('0.0.2');
  });

  it('sem nenhuma, "dev"', () => {
    expect(resolveAppVersion({ APP_VERSION: '  ' }, none)).toBe('dev');
  });

  it('lê a do package.json da pasta em que a API roda', () => {
    expect(resolveAppVersion({})).toMatch(/^\d+\.\d+\.\d+/);
    const cwd = jest.spyOn(process, 'cwd').mockReturnValue('/nao-existe');
    expect(resolveAppVersion({})).toBe('dev');
    cwd.mockRestore();
  });

  it('um package.json sem a versão também vira "dev"', () => {
    const folder = mkdtempSync(join(tmpdir(), 'daskclinic-versao-'));
    writeFileSync(join(folder, 'package.json'), '{"version":1}');
    const cwd = jest.spyOn(process, 'cwd').mockReturnValue(folder);
    expect(resolveAppVersion({})).toBe('dev');
    cwd.mockRestore();
    rmSync(folder, { recursive: true });
  });

  it('corta no tamanho da coluna de versão', () => {
    expect(resolveAppVersion({ APP_VERSION: 'x'.repeat(60) }, none)).toBe(
      'x'.repeat(40),
    );
  });
});

describe('appVersion', () => {
  afterEach(() => {
    resetAppVersionCache();
  });

  it('lê uma vez e guarda', () => {
    const original = process.env.APP_VERSION;
    try {
      process.env.APP_VERSION = 'primeira';
      expect(appVersion()).toBe('primeira');
      process.env.APP_VERSION = 'segunda';
      expect(appVersion()).toBe('primeira');
      resetAppVersionCache();
      expect(appVersion()).toBe('segunda');
    } finally {
      if (original === undefined) delete process.env.APP_VERSION;
      else process.env.APP_VERSION = original;
    }
  });
});
