import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import { FileStorage } from './file-storage';
import { quotaBytes } from './quota';
import { uploadsRoot, uploadsRootProblem } from './uploads-root';

const GB = 1024 ** 3;
const before = process.env.UPLOADS_DIR;
const storage = new FileStorage();
const bytes = Buffer.from('conteúdo');
let root: string;
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'daskclinic-'));
  process.env.UPLOADS_DIR = root;
  jest.spyOn(Logger.prototype, 'warn').mockImplementation();
});
afterEach(async () => {
  jest.restoreAllMocks();
  process.env.UPLOADS_DIR = before;
  await rm(root, { recursive: true, force: true });
});

it('a cota é de 2 GB, com mais 1 GB por vaga a mais', () => {
  expect([1, 2, 5].map(quotaBytes)).toEqual([2 * GB, 3 * GB, 6 * GB]);
});

it('a pasta vem do ambiente, com um padrão', async () => {
  expect(uploadsRoot({})).toBe(resolve('uploads'));
  expect(uploadsRoot({ UPLOADS_DIR: '  ' })).toBe(resolve('uploads'));
  expect(uploadsRootProblem({ UPLOADS_DIR: root })).toBeNull();
  const file = join(root, 'arquivo');
  await writeFile(file, '');
  expect(uploadsRootProblem({ UPLOADS_DIR: file })).toMatch(/Use uma pasta/);
});

it('grava uma vez só, lê e apaga', async () => {
  await storage.save('a/b/c.png', bytes);
  expect(await storage.read('a/b/c.png')).toEqual(bytes);
  await expect(storage.save('a/b/c.png', bytes)).rejects.toThrow('EEXIST');
  await storage.remove('a/b/c.png');
  await storage.remove('a/b/c.png');
  expect(await storage.read('a/b/c.png')).toBeNull();
});

it('nada sai da pasta', async () => {
  for (const key of ['../fora.png', 'a/../../fora.png', '']) {
    await expect(storage.save(key, bytes)).rejects.toThrow('sai da pasta');
  }
});

it('uma pasta no lugar do arquivo é uma falha de verdade ao ler', async () => {
  await storage.save('a/b.png', bytes);
  await expect(storage.read('a')).rejects.toThrow('EISDIR');
  // Ao apagar, só vai para o log.
  await expect(storage.remove('a')).resolves.toBeUndefined();
});

describe('trocar um arquivo', () => {
  it('o antigo só sai depois de o banco valer', async () => {
    await storage.save('velho.png', bytes);
    await storage.replace('novo.png', bytes, async () => {
      expect((await readdir(root)).sort()).toEqual(['novo.png', 'velho.png']);
      return 'velho.png';
    });
    expect(await readdir(root)).toEqual(['novo.png']);
  });

  it('se o banco recusa, o novo sai e o antigo fica', async () => {
    await storage.save('velho.png', bytes);
    await expect(
      storage.replace('novo.png', bytes, () =>
        Promise.reject(new Error('cota')),
      ),
    ).rejects.toThrow('cota');
    expect(await readdir(root)).toEqual(['velho.png']);
  });
});
