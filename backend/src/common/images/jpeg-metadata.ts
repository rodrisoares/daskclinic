/**
 * Tira os metadados de um JPEG sem recomprimir. As fotos saem do celular com o
 * modelo do aparelho, a data e a localização. A imagem não muda, e só a
 * orientação volta, para a foto não aparecer deitada.
 */

const SOI = 0xd8;
const EOI = 0xd9;
const SOS = 0xda;
const APP0 = 0xe0;
const APP1 = 0xe1;
const APP13 = 0xed;
const COM = 0xfe;
/** Os segmentos que saem: EXIF e XMP, IPTC e os comentários. */
const DROPPED: ReadonlySet<number> = new Set([APP1, APP13, COM]);
const EXIF_ID = Buffer.from('Exif\0\0', 'latin1');
const ORIENTATION_TAG = 0x0112;

/** Marcadores sem tamanho (RST0 a RST7 e TEM). */
const isStandalone = (marker: number) =>
  marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

/** A orientação (1 a 8) de um segmento EXIF, ou `null`. */
function readOrientation(segment: Buffer): number | null {
  // Marcador (2), tamanho (2), "Exif\0\0" (6) e o cabeçalho TIFF (8).
  if (segment.length < 18 || !segment.subarray(4, 10).equals(EXIF_ID)) {
    return null;
  }
  const tiff = segment.subarray(10);
  const order = tiff.toString('latin1', 0, 2);
  if (order !== 'II' && order !== 'MM') return null;
  const read16 = (at: number) =>
    order === 'II' ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at);
  const ifd = order === 'II' ? tiff.readUInt32LE(4) : tiff.readUInt32BE(4);
  if (ifd + 2 > tiff.length) return null;
  const count = read16(ifd);
  for (let i = 0; i < count; i += 1) {
    const entry = ifd + 2 + i * 12;
    if (entry + 12 > tiff.length) return null;
    if (read16(entry) !== ORIENTATION_TAG) continue;
    const value = read16(entry + 8);
    return value >= 1 && value <= 8 ? value : null;
  }
  return null;
}

/** Um EXIF só com a orientação. */
const orientationSegment = (orientation: number): Buffer =>
  Buffer.from([
    ...[0xff, APP1, 0x00, 0x22, ...EXIF_ID],
    ...[0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08],
    ...[0x00, 0x01, 0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01],
    ...[0x00, orientation, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  ]);

/** Os bytes sem os metadados, ou `null` se o arquivo não é um JPEG inteiro. */
export function stripJpegMetadata(bytes: Buffer): Buffer | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== SOI) return null;
  const kept: Buffer[] = [];
  let orientation: number | null = null;
  let hasImage = false;
  let pos = 2;
  while (!hasImage) {
    if (bytes[pos] !== 0xff) return null;
    // Bytes de preenchimento antes do marcador.
    while (bytes[pos + 1] === 0xff) pos += 1;
    if (pos + 4 > bytes.length) return null;
    const marker = bytes[pos + 1];
    if (marker === EOI) return null;
    if (marker === SOS) {
      // Daqui em diante é a imagem comprimida: segue igual.
      kept.push(bytes.subarray(pos));
      hasImage = true;
    } else if (isStandalone(marker)) {
      kept.push(bytes.subarray(pos, pos + 2));
      pos += 2;
    } else {
      const length = bytes.readUInt16BE(pos + 2);
      const end = pos + 2 + length;
      if (length < 2 || end > bytes.length) return null;
      const segment = bytes.subarray(pos, end);
      if (!DROPPED.has(marker)) kept.push(segment);
      else if (marker === APP1) {
        orientation = readOrientation(segment) ?? orientation;
      }
      pos = end;
    }
  }
  // A orientação vem logo no começo, mas depois do JFIF.
  const afterJfif = kept[0][1] === APP0 ? 1 : 0;
  return Buffer.concat([
    bytes.subarray(0, 2),
    ...kept.slice(0, afterJfif),
    ...(orientation && orientation !== 1
      ? [orientationSegment(orientation)]
      : []),
    ...kept.slice(afterJfif),
  ]);
}
