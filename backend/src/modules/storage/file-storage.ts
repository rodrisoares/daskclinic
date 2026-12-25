import { Injectable, Logger } from '@nestjs/common';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve } from 'node:path';
import { uploadsRoot } from './uploads-root';

/**
 * Os arquivos enviados, em disco. Cada um é gravado uma vez, com um nome novo,
 * e a chave dele é o caminho dentro da pasta, com `/`. As chaves são montadas
 * só com ids da API: nada do que a pessoa mandou entra nelas.
 */
@Injectable()
export class FileStorage {
  private readonly logger = new Logger(FileStorage.name);

  /** Falha se já houver um arquivo com esta chave. */
  async save(key: string, bytes: Buffer): Promise<void> {
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: 'wx' });
  }

  /** `null`: o arquivo não está no disco. */
  async read(key: string): Promise<Buffer | null> {
    try {
      return await readFile(this.pathOf(key));
    } catch (err: unknown) {
      if ((err as { code?: unknown }).code !== 'ENOENT') throw err;
      this.logger.warn('Um arquivo do banco não está na pasta dos arquivos.');
      return null;
    }
  }

  /**
   * Um arquivo que sobrou no disco não atrapalha ninguém: a falha só vai para o
   * log.
   */
  async remove(key: string): Promise<void> {
    try {
      await rm(this.pathOf(key), { force: true });
    } catch (err: unknown) {
      this.logger.warn(
        `Um arquivo trocado ficou no disco: ${(err as { code?: string }).code ?? 'erro'}.`,
      );
    }
  }

  /**
   * Grava o arquivo e depois o banco. Se o banco recusar, o arquivo novo sai do
   * disco; o antigo, que o `commit` devolve, só sai depois de tudo valer.
   */
  async replace(
    key: string,
    bytes: Buffer,
    commit: () => Promise<string | null>,
  ): Promise<void> {
    await this.save(key, bytes);
    let previous: string | null;
    try {
      previous = await commit();
    } catch (err: unknown) {
      await this.remove(key);
      throw err;
    }
    if (previous) await this.remove(previous);
  }

  private pathOf(key: string): string {
    const root = uploadsRoot();
    const path = resolve(root, ...key.split('/'));
    const inside = relative(root, path);
    if (!inside || inside.startsWith('..') || isAbsolute(inside)) {
      throw new Error('O caminho sai da pasta dos arquivos.');
    }
    return path;
  }
}
