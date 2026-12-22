import { createHash } from 'node:crypto';

/**
 * O id de um dado de exemplo: um UUID que sai sempre igual para a mesma chave,
 * como `seedId('clinic:modelo')`. É por ele que o seed acha os próprios dados
 * ao rodar de novo.
 */
export function seedId(key: string): string {
  const hex = createHash('sha1').update(`daskclinic:${key}`).digest('hex');
  // Os bits de versão (5) e de variante, como manda o formato do UUID.
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}
