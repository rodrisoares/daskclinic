import { isIPv6 } from 'node:net';

const IPV4_MAPPED = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i;

/**
 * O endereço que conta no limite. O IPv4 vale inteiro. O IPv6 vale pela rede
 * /64, porque uma casa ou empresa recebe a rede toda e trocaria de endereço a
 * cada pedido. O IPv4 escrito como IPv6 (`::ffff:1.2.3.4`) vira IPv4.
 */
export function clientAddress(ip: string | undefined): string {
  if (!ip) return 'desconhecido';
  const mapped = IPV4_MAPPED.exec(ip);
  if (mapped) return mapped[1];
  const address = ip.split('%')[0];
  if (!isIPv6(address)) return ip;

  // O `URL` escreve o endereço na forma curta e sem IPv4 no fim.
  const short = new URL(`http://[${address}]`).hostname.slice(1, -1);
  const [head, tail] = short.split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const zeros = short.includes('::') ? 8 - left.length - right.length : 0;
  const groups = [...left, ...Array<string>(zeros).fill('0'), ...right];
  return `${groups.slice(0, 4).join(':')}::/64`;
}
