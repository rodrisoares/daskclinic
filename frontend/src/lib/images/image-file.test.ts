import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ImageProblem,
  LOGO_MAX_BYTES,
  PHOTO_MAX_BYTES,
  prepareLogo,
  preparePhoto,
} from './image-file';

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPG = [0xff, 0xd8, 0xff, 0xe0];
const file = (head: number[], size = 100, type = 'image/png') => {
  const bytes = new Uint8Array(size);
  bytes.set(head);
  return new File([bytes], 'imagem.png', { type });
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('o logo', () => {
  it('usa o tipo dos bytes, e não o do nome', async () => {
    expect((await prepareLogo(file(JPG))).type).toBe('image/jpeg');
    expect((await prepareLogo(file(PNG, 100, ''))).type).toBe('image/png');
  });

  it('aceita 2 MB e recusa acima', async () => {
    expect((await prepareLogo(file(PNG, LOGO_MAX_BYTES))).size).toBe(
      LOGO_MAX_BYTES,
    );
    await expect(prepareLogo(file(PNG, LOGO_MAX_BYTES + 1))).rejects.toThrow(
      'mais de 2 MB',
    );
  });

  it('recusa o que não é PNG nem JPG', async () => {
    await expect(prepareLogo(file([1, 2, 3]))).rejects.toThrow(ImageProblem);
    await expect(prepareLogo(new File([], 'vazio.png'))).rejects.toThrow(
      ImageProblem,
    );
  });
});

describe('a foto', () => {
  it('sai quadrada, pelo centro e com 512 no máximo', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 2000, height: 1000, close }),
    );
    const drawImage = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: vi.fn(),
      drawImage,
    } as unknown as null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(
      (done, type) => done(new Blob(['x'], { type })),
    );
    expect((await preparePhoto(file(JPG))).type).toBe('image/jpeg');
    expect(drawImage.mock.calls[0].slice(1)).toEqual([
      500, 0, 1000, 1000, 0, 0, 512, 512,
    ]);
    expect(close).toHaveBeenCalled();
  });

  it('recusa a grande demais e a que não abre', async () => {
    await expect(preparePhoto(file(JPG, PHOTO_MAX_BYTES + 1))).rejects.toThrow(
      'mais de 5 MB',
    );
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('x')));
    await expect(preparePhoto(file(JPG))).rejects.toThrow('Não deu para abrir');
  });
});
