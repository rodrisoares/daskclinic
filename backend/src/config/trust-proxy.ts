import { isIP } from 'node:net';

type Env = Record<string, string | undefined>;

/**
 * Os proxies em que a API confia (`TRUST_PROXY`), para a opção `trustProxy`
 * do Fastify.
 *
 * Atrás de um proxy, o IP da conexão é o do proxy, e o da pessoa vem no
 * `X-Forwarded-For`. Confiar em qualquer um deixaria quem chama a API direto
 * escolher o próprio IP e furar os limites, então a variável só aceita:
 * - `false`, ou vazia fora de produção: sem proxy, vale o IP da conexão;
 * - os IPs ou as faixas CIDR dos proxies, separados por vírgula.
 *
 * Em produção ela é obrigatória: sem ela, todas as pessoas atrás do proxy
 * dividiriam o mesmo limite.
 */
export function trustedProxies(env: Env = process.env): false | string[] {
  const value = env.TRUST_PROXY?.trim() ?? '';
  if (value === '') {
    if (env.NODE_ENV?.trim() === 'production') {
      throw new Error(
        'TRUST_PROXY não definida. Em produção, ponha os IPs do proxy, ou false se não houver um.',
      );
    }
    return false;
  }
  if (value.toLowerCase() === 'false') return false;
  const list = value.split(',').map((item) => item.trim());
  if (!list.every(isIpOrRange)) {
    throw new Error(
      `TRUST_PROXY inválida: "${value}". Use false, ou os IPs e faixas (CIDR) do proxy separados por vírgula, como 10.0.0.0/8.`,
    );
  }
  return list;
}

function isIpOrRange(value: string): boolean {
  const [ip, prefix, ...rest] = value.split('/');
  const version = isIP(ip);
  if (version === 0 || rest.length > 0) return false;
  if (prefix === undefined) return true;
  // O /0 confiaria em qualquer um, como o `true` que a variável recusa.
  return (
    /^\d{1,3}$/.test(prefix) &&
    Number(prefix) >= 1 &&
    Number(prefix) <= (version === 4 ? 32 : 128)
  );
}
