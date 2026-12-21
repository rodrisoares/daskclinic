import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadEnvFile } from './env-file';

describe('loadEnvFile', () => {
  let dir: string;
  const keys = ['ENV_FILE_TEST_A', 'ENV_FILE_TEST_B', 'ENV_FILE_TEST_C'];

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'env-file-'));
    for (const key of keys) delete process.env[key];
  });

  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
    for (const key of keys) delete process.env[key];
  });

  it('carrega as variáveis do arquivo, com aspas e caracteres especiais', () => {
    const file = join(dir, '.env');
    writeFileSync(
      file,
      [
        'ENV_FILE_TEST_A=um',
        'ENV_FILE_TEST_B="postgresql://u:a%40b@localhost:5432/x"',
        '# comentário',
        'ENV_FILE_TEST_C="com espaço # e cerquilha"',
      ].join('\n'),
    );

    expect(loadEnvFile(file)).toBe(true);
    expect(process.env.ENV_FILE_TEST_A).toBe('um');
    expect(process.env.ENV_FILE_TEST_B).toBe(
      'postgresql://u:a%40b@localhost:5432/x',
    );
    expect(process.env.ENV_FILE_TEST_C).toBe('com espaço # e cerquilha');
  });

  it('não passa por cima do que já está no ambiente', () => {
    const file = join(dir, '.env');
    writeFileSync(file, 'ENV_FILE_TEST_A=do-arquivo\nENV_FILE_TEST_B=dois\n');
    process.env.ENV_FILE_TEST_A = 'do-ambiente';

    loadEnvFile(file);

    expect(process.env.ENV_FILE_TEST_A).toBe('do-ambiente');
    expect(process.env.ENV_FILE_TEST_B).toBe('dois');
  });

  it('grava no ambiente recebido, sem tocar no process.env', () => {
    const file = join(dir, '.env');
    writeFileSync(file, 'ENV_FILE_TEST_A=um\nENV_FILE_TEST_B=dois\n');
    const env: Record<string, string | undefined> = { ENV_FILE_TEST_B: 'b' };

    loadEnvFile(file, env);

    expect(env).toEqual({ ENV_FILE_TEST_A: 'um', ENV_FILE_TEST_B: 'b' });
    expect(process.env.ENV_FILE_TEST_A).toBeUndefined();
  });

  it('sem o arquivo, segue sem erro e devolve false', () => {
    expect(loadEnvFile(join(dir, 'nao-existe.env'))).toBe(false);
  });

  it('repassa outros erros de leitura', () => {
    // Uma pasta no lugar do arquivo não é "arquivo ausente".
    expect(() => loadEnvFile(dir)).toThrow();
  });
});
