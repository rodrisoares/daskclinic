import { openSecret, parseSecretBoxKey, sealSecret } from './secret-box';
import { safeEqual, sha256 } from './sha256';

const key = Buffer.alloc(32, 1);

describe('secret-box', () => {
  it('abre só com a mesma chave e o mesmo dono', () => {
    const sealed = sealSecret('segredo', key, 'ana');
    expect(sealed).not.toContain('segredo');
    expect(sealSecret('segredo', key, 'ana')).not.toBe(sealed);
    expect(openSecret(sealed, key, 'ana')).toBe('segredo');
    expect(() => openSecret(sealed, key, 'bia')).toThrow();
    expect(() => openSecret(sealed, Buffer.alloc(32, 2), 'ana')).toThrow();
    expect(() => openSecret('v0.a.b.c', key, 'ana')).toThrow();
    expect(() => openSecret('v1.YQ.YQ.YQ', key, 'ana')).toThrow();
  });

  it('a chave tem 32 bytes em base64', () => {
    expect(parseSecretBoxKey(key.toString('base64'))).toEqual(key);
    for (const bad of [
      undefined,
      '',
      'curta',
      Buffer.alloc(31).toString('base64'),
    ]) {
      expect(parseSecretBoxKey(bad)).toBeNull();
    }
  });
});

it('sha256 e safeEqual', () => {
  expect(sha256('a')).toMatch(/^ca978112/);
  expect(safeEqual('a', 'a')).toBe(true);
  expect(safeEqual('a', 'b')).toBe(false);
  expect(safeEqual('a', 'aa')).toBe(false);
});
