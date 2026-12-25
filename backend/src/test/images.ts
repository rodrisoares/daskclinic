/** Imagens pequenas para os testes. Só a estrutura delas é de verdade. */

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

export const pngChunk = (name: string, content: Buffer): Buffer => {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(content.length, 0);
  head.write(name, 4, 'latin1');
  return Buffer.concat([head, content, Buffer.alloc(4)]);
};

/** Um PNG com `size` bytes ao todo, fora os blocos a mais. */
export const png = (size = 64, ...chunks: Buffer[]): Buffer =>
  Buffer.concat([
    Buffer.from(PNG_SIGNATURE),
    pngChunk('IHDR', Buffer.alloc(13, 1)),
    ...chunks,
    pngChunk('IDAT', Buffer.alloc(size - 57, 7)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);

export const segment = (marker: number, content: Buffer): Buffer => {
  const head = Buffer.from([0xff, marker, 0, 0]);
  head.writeUInt16BE(content.length + 2, 2);
  return Buffer.concat([head, content]);
};

/** Um EXIF com a orientação e um texto que não pode sair no arquivo. */
export function exif(orientation: number, order: 'II' | 'MM' = 'MM'): Buffer {
  const tiff = Buffer.alloc(26);
  tiff.write(order, 0, 'latin1');
  const w16 = (value: number, at: number) =>
    order === 'II'
      ? tiff.writeUInt16LE(value, at)
      : tiff.writeUInt16BE(value, at);
  const w32 = (value: number, at: number) =>
    order === 'II'
      ? tiff.writeUInt32LE(value, at)
      : tiff.writeUInt32BE(value, at);
  w16(42, 2);
  w32(8, 4);
  w16(1, 8);
  w16(0x0112, 10);
  w16(3, 12);
  w32(1, 14);
  w16(orientation, 18);
  return segment(
    0xe1,
    Buffer.concat([
      Buffer.from('Exif\0\0', 'latin1'),
      tiff,
      Buffer.from('GPS-SECRETO'),
    ]),
  );
}

export const JFIF = segment(0xe0, Buffer.from('JFIF\0', 'latin1'));
export const SCAN = Buffer.concat([
  segment(0xda, Buffer.alloc(6)),
  Buffer.from([1, 2, 3, 0xff, 0xd9]),
]);

export const jpeg = (...segments: Buffer[]): Buffer =>
  Buffer.concat([
    Buffer.from([0xff, 0xd8]),
    JFIF,
    ...segments,
    segment(0xdb, Buffer.alloc(65)),
    SCAN,
  ]);
