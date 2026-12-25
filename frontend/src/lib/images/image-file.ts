export type ImageType = 'image/png' | 'image/jpeg';

/** Para o seletor de arquivos do aparelho. */
export const IMAGE_ACCEPT = 'image/png,image/jpeg';

const MB = 1024 * 1024;
export const LOGO_MAX_BYTES = 2 * MB;
export const PHOTO_MAX_BYTES = 5 * MB;
/** A foto da conta sai quadrada, com este lado. */
const PHOTO_SIDE = 512;
const PHOTO_QUALITY = 0.85;

const SIGNATURES: { type: ImageType; bytes: number[] }[] = [
  {
    type: 'image/png',
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  { type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff] },
];

/** Um arquivo recusado, com o texto para a tela. */
export class ImageProblem extends Error {
  override readonly name = 'ImageProblem';
}

/**
 * O tipo pelos primeiros bytes. O do navegador vem da extensão, e um ".png" que
 * não é imagem passaria.
 */
async function typeOf(file: Blob): Promise<ImageType | null> {
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  return (
    SIGNATURES.find(({ bytes }) =>
      bytes.every((byte, index) => head[index] === byte),
    )?.type ?? null
  );
}

async function checked(
  file: Blob,
  maxBytes: number,
  what: string,
): Promise<ImageType> {
  if (file.size > maxBytes) {
    throw new ImageProblem(
      `O arquivo tem mais de ${maxBytes / MB} MB. Escolha ${what} menor.`,
    );
  }
  const type = await typeOf(file);
  if (!type) {
    throw new ImageProblem(
      'Este arquivo não é uma imagem PNG ou JPG. Escolha outro.',
    );
  }
  return type;
}

/** O logo vai como está, sem corte. */
export async function prepareLogo(file: Blob): Promise<Blob> {
  const type = await checked(file, LOGO_MAX_BYTES, 'um logo');
  return new Blob([file], { type });
}

/**
 * A foto da conta: cortada em quadrado pelo centro e reduzida. Refazer a imagem
 * tira também o local e o aparelho, que a câmera grava no arquivo.
 */
export async function preparePhoto(file: Blob): Promise<Blob> {
  await checked(file, PHOTO_MAX_BYTES, 'uma foto');
  const unreadable = new ImageProblem(
    'Não deu para abrir esta imagem. Escolha outra.',
  );
  const bitmap = await createImageBitmap(file).catch(() => {
    throw unreadable;
  });
  const cut = Math.min(bitmap.width, bitmap.height);
  const side = Math.min(cut, PHOTO_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext('2d');
  if (!context) throw unreadable;
  // O JPG não tem transparência: sem o branco, ela viraria preto.
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, side, side);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    bitmap,
    (bitmap.width - cut) / 2,
    (bitmap.height - cut) / 2,
    cut,
    cut,
    0,
    0,
    side,
    side,
  );
  bitmap.close();
  const photo = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', PHOTO_QUALITY);
  });
  if (!photo) throw unreadable;
  return photo;
}
