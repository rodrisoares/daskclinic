/**
 * Tira de um PNG os textos, o EXIF e a data, sem recomprimir. O programa que
 * exporta um logo costuma gravar ali o autor, o aparelho e o caminho do arquivo.
 */

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
/** Tamanho (4), nome (4) e conferência (4) de cada bloco. */
const CHUNK_OVERHEAD = 12;
/**
 * Os blocos opcionais que mudam o desenho: transparência, cores, tamanho do
 * ponto e animação. Os outros opcionais saem.
 */
const DRAWN: ReadonlySet<string> = new Set([
  ...['tRNS', 'gAMA', 'cHRM', 'sRGB', 'iCCP', 'cICP', 'sBIT', 'bKGD', 'pHYs'],
  ...['acTL', 'fcTL', 'fdAT'],
]);
/** Os obrigatórios começam com maiúscula. */
const isCritical = (name: string) => /^[A-Z]/.test(name);

export const isPng = (bytes: Buffer): boolean =>
  bytes.subarray(0, SIGNATURE.length).equals(SIGNATURE);

/** Os bytes sem os metadados, ou `null` se o arquivo não é um PNG inteiro. */
export function stripPngMetadata(bytes: Buffer): Buffer | null {
  if (!isPng(bytes)) return null;
  const kept: Buffer[] = [bytes.subarray(0, SIGNATURE.length)];
  let pos = SIGNATURE.length;
  while (pos + CHUNK_OVERHEAD <= bytes.length) {
    const end = pos + CHUNK_OVERHEAD + bytes.readUInt32BE(pos);
    if (end > bytes.length) return null;
    const name = bytes.toString('latin1', pos + 4, pos + 8);
    if (pos === SIGNATURE.length && name !== 'IHDR') return null;
    if (isCritical(name) || DRAWN.has(name)) {
      kept.push(bytes.subarray(pos, end));
    }
    // O que vier depois do fim da imagem não é dela.
    if (name === 'IEND') return Buffer.concat(kept);
    pos = end;
  }
  return null;
}
