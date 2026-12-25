import { exif, JFIF, jpeg, png, pngChunk, segment } from '../../test/images';
import { acceptImage } from './image';
import { ImageUpload } from './image-upload';
import { stripJpegMetadata } from './jpeg-metadata';
import { stripPngMetadata } from './png-metadata';

const KB = 1024;
const accept = (bytes: Buffer | null) =>
  acceptImage(new ImageUpload(bytes), KB);

describe('aceitar uma imagem', () => {
  it('o tipo vem do conteúdo', () => {
    expect(accept(png())).toEqual({ bytes: png(), mimeType: 'image/png' });
    expect(accept(jpeg()).mimeType).toBe('image/jpeg');
  });

  it('recusa o que não é imagem, o vazio e o corpo que faltou', () => {
    for (const bytes of [Buffer.from('<svg onload="x">'), Buffer.alloc(0)]) {
      expect(() => accept(bytes)).toThrow('não é uma imagem');
    }
    expect(() => acceptImage(null, KB)).toThrow('não é uma imagem');
  });

  it('aceita até o limite, e não um byte a mais', () => {
    expect(accept(png(KB)).bytes).toHaveLength(KB);
    expect(() => accept(png(KB + 1))).toThrow('A imagem passa de');
    expect(() => accept(null)).toThrow('A imagem passa de');
  });
});

describe('metadados do PNG', () => {
  const text = Buffer.from('Author\0SEGREDO');

  it('tira os textos, o EXIF, a data e o que vem depois do fim', () => {
    const dirty = Buffer.concat([
      png(
        64,
        ...['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME', 'prVt'].map((name) =>
          pngChunk(name, text),
        ),
      ),
      text,
    ]);
    expect(accept(dirty).bytes).toEqual(png());
  });

  it('o que muda o desenho fica', () => {
    const drawn = png(64, pngChunk('tRNS', text), pngChunk('iCCP', text));
    expect(stripPngMetadata(drawn)).toEqual(drawn);
  });

  it('um arquivo cortado ou quebrado é recusado', () => {
    const noHeader = Buffer.concat([
      png().subarray(0, 8),
      pngChunk('IDAT', text),
      pngChunk('IEND', Buffer.alloc(0)),
    ]);
    for (const bytes of [
      ...[png().subarray(0, 8), png().subarray(0, 60), png().subarray(0, 45)],
      noHeader,
    ]) {
      expect(stripPngMetadata(bytes)).toBeNull();
      expect(() => accept(bytes)).toThrow('não é uma imagem');
    }
  });
});

describe('metadados do JPEG', () => {
  it('sem metadados, sai igual', () => {
    expect(stripJpegMetadata(jpeg())).toEqual(jpeg());
  });

  it('tira o EXIF, o IPTC e os comentários', () => {
    const dirty = jpeg(
      exif(1),
      segment(0xed, Buffer.from('iptc')),
      segment(0xfe, Buffer.from('comentário')),
    );
    expect(stripJpegMetadata(dirty)).toEqual(jpeg());
  });

  it.each(['II', 'MM'] as const)(
    'guarda só a orientação, depois do JFIF (%s)',
    (order) => {
      const clean = stripJpegMetadata(jpeg(exif(6, order))) as Buffer;
      expect(clean.includes('GPS-SECRETO')).toBe(false);
      const at = 2 + JFIF.length;
      expect(clean.subarray(at, at + 2)).toEqual(Buffer.from([0xff, 0xe1]));
      // O que saiu é lido de volta com a mesma orientação.
      expect(stripJpegMetadata(clean)).toEqual(clean);
      expect(clean[at + 29]).toBe(6);
    },
  );

  it('um EXIF estranho sai sem deixar orientação', () => {
    const body = (text: string) =>
      segment(0xe1, Buffer.from(`Exif\0\0${text}`, 'latin1'));
    for (const bad of [
      segment(0xe1, Buffer.from('http://ns.adobe.com/xap/1.0/')),
      ...[body('XX\0*\0\0\0\x08'), body('MM\0*\0\0\x7f\x08')],
      ...[body('MM\0*\0\0\0\x08\0\x01'), body('MM\0*\0\0\0\x08\0\0')],
      exif(9),
    ]) {
      expect(stripJpegMetadata(jpeg(bad))).toEqual(jpeg());
    }
  });

  it('um arquivo cortado ou quebrado é recusado', () => {
    const whole = jpeg();
    const start = [0xff, 0xd8];
    for (const bytes of [
      whole.subarray(0, 40),
      Buffer.from([...start, 0x00, 0x00, 0x00]),
      Buffer.from([...start, 0xff, 0xd9, 0x00, 0x00]),
      Buffer.from([...start, 0xff, 0xe0, 0x00, 0x01, 0x00]),
      Buffer.from([...start, 0xff, 0xe0]),
    ]) {
      expect(stripJpegMetadata(bytes)).toBeNull();
    }
  });

  it('passa pelos marcadores sem tamanho e pelo preenchimento', () => {
    const odd = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0x01, 0xff, 0xff]),
      jpeg().subarray(3),
    ]);
    expect(stripJpegMetadata(odd)?.subarray(2, 4)).toEqual(
      Buffer.from([0xff, 0x01]),
    );
  });
});
