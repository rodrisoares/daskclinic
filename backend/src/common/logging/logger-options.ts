import type { IncomingMessage } from 'node:http';
import type { Params } from 'nestjs-pino';
import { stdSerializers } from 'pino';
import { type LogLevel, LOG_LEVELS } from '../../config/env.validation';

type Env = Record<string, string | undefined>;

/**
 * Campos do log que nunca são gravados: os cabeçalhos que abrem uma sessão
 * ou autorizam uma escrita. O `set-cookie` da resposta levaria os tokens do
 * login.
 */
export const LOG_REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.headers["x-csrf-token"]',
  'res.headers["set-cookie"]',
];

/**
 * Rotas chamadas o tempo todo, que ficam fora da linha por requisição: a
 * saúde e o ping, que o front e a hospedagem consultam a cada poucos
 * segundos. Quando o banco não responde, o próprio serviço de saúde escreve
 * o aviso no log.
 */
const QUIET_PATHS = /^\/api\/(health|ping)(\/|$)/;

/**
 * A URL para o log, sem a query string, que pode trazer dado pessoal (uma
 * busca por nome, um e-mail num filtro). Uma rota nova com token no caminho
 * (convite, redefinição de senha) mascara o token aqui.
 */
export function urlForLog(url: string | undefined): string {
  return (url ?? '').split('?')[0] ?? '';
}

/** O caminho da requisição. O middleware do Nest pode reescrever o `url`. */
function pathOf(req: IncomingMessage & { originalUrl?: string }): string {
  return urlForLog(req.originalUrl ?? req.url);
}

/**
 * O nível do log: `LOG_LEVEL`, ou `info`. Nos testes, nada, para a saída do
 * Jest ficar limpa.
 */
export function logLevel(env: Env = process.env): LogLevel {
  const level = env.LOG_LEVEL?.trim();
  if (level && (LOG_LEVELS as readonly string[]).includes(level)) {
    return level as LogLevel;
  }
  return env.NODE_ENV === 'test' ? 'silent' : 'info';
}

/**
 * As opções do `nestjs-pino`: uma linha por requisição, com o ID dela
 * (`request.id`, o mesmo do `X-Request-Id`). No desenvolvimento, a linha sai
 * legível, pelo `pino-pretty`; em produção e nos testes, sai em JSON.
 */
export function loggerParams(env: Env = process.env): Params {
  const nodeEnv = env.NODE_ENV?.trim() || 'development';
  return {
    pinoHttp: {
      level: logLevel(env),
      transport:
        nodeEnv === 'development'
          ? { target: 'pino-pretty', options: { singleLine: true } }
          : undefined,
      redact: LOG_REDACT_PATHS,
      autoLogging: {
        ignore: (req) => QUIET_PATHS.test(pathOf(req)),
      },
      customLogLevel: (req, res, err) => {
        if (err || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      serializers: {
        req(req: IncomingMessage) {
          const serialized = stdSerializers.req(req) as unknown as Record<
            string,
            unknown
          >;
          serialized.url = pathOf(req);
          delete serialized.query;
          delete serialized.params;
          return serialized;
        },
      },
    },
  };
}
