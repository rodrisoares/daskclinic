import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Options } from 'pino-http';
import {
  LOG_REDACT_PATHS,
  logLevel,
  loggerParams,
  urlForLog,
} from './logger-options';

/** As opções do pino-http de um ambiente. */
const optionsOf = (env: Record<string, string | undefined>) =>
  loggerParams(env).pinoHttp as Options;

const request = (url: string) =>
  ({
    url,
    method: 'GET',
    headers: { cookie: 'access_token=segredo' },
    socket: {},
  }) as unknown as IncomingMessage;

describe('urlForLog', () => {
  it('tira a query string, que pode trazer dado pessoal', () => {
    expect(urlForLog('/api/pacientes?busca=Ana%20Souza')).toBe(
      '/api/pacientes',
    );
    expect(urlForLog('/api/ping')).toBe('/api/ping');
    expect(urlForLog(undefined)).toBe('');
  });
});

describe('logLevel', () => {
  it('usa o LOG_LEVEL válido', () => {
    expect(logLevel({ LOG_LEVEL: 'debug' })).toBe('debug');
  });

  it('sem ele, info; nos testes, nada', () => {
    expect(logLevel({})).toBe('info');
    expect(logLevel({ LOG_LEVEL: 'verboso' })).toBe('info');
    expect(logLevel({ NODE_ENV: 'test' })).toBe('silent');
    expect(logLevel({ NODE_ENV: 'test', LOG_LEVEL: 'warn' })).toBe('warn');
  });
});

describe('loggerParams', () => {
  it('no desenvolvimento, linha legível pelo pino-pretty', () => {
    expect(optionsOf({}).transport).toEqual({
      target: 'pino-pretty',
      options: { singleLine: true },
    });
    expect(optionsOf({ NODE_ENV: 'development' }).transport).toBeDefined();
  });

  it('em produção e nos testes, JSON', () => {
    expect(optionsOf({ NODE_ENV: 'production' }).transport).toBeUndefined();
    expect(optionsOf({ NODE_ENV: 'test' }).transport).toBeUndefined();
  });

  it('esconde cookies, autorização, CSRF e o set-cookie', () => {
    expect(optionsOf({}).redact).toEqual(LOG_REDACT_PATHS);
    expect(LOG_REDACT_PATHS).toEqual([
      'req.headers.authorization',
      'req.headers.cookie',
      'req.headers["x-csrf-token"]',
      'res.headers["set-cookie"]',
    ]);
  });

  it('a requisição vai para o log sem a query string', () => {
    const serializers = optionsOf({}).serializers as {
      req: (req: IncomingMessage) => Record<string, unknown>;
    };

    const logged = serializers.req(request('/api/pacientes?cpf=12345678900'));

    const written = JSON.parse(JSON.stringify(logged)) as Record<
      string,
      unknown
    >;
    expect(written.url).toBe('/api/pacientes');
    expect(written.query).toBeUndefined();
    expect(written.params).toBeUndefined();
    expect(JSON.stringify(logged)).not.toContain('12345678900');
  });

  it('usa a URL original, quando o middleware a reescreve', () => {
    const serializers = optionsOf({}).serializers as {
      req: (req: IncomingMessage) => Record<string, unknown>;
    };
    const req = Object.assign(request('/'), {
      originalUrl: '/api/pacientes?busca=Ana',
    });

    expect(serializers.req(req).url).toBe('/api/pacientes');
  });

  it('a saúde e o ping ficam fora da linha por requisição', () => {
    const autoLogging = optionsOf({}).autoLogging as {
      ignore: (req: IncomingMessage) => boolean;
    };

    expect(autoLogging.ignore(request('/api/health'))).toBe(true);
    expect(autoLogging.ignore(request('/api/health/live'))).toBe(true);
    expect(autoLogging.ignore(request('/api/ping?x=1'))).toBe(true);
    expect(autoLogging.ignore(request('/api/healthy'))).toBe(false);
    expect(autoLogging.ignore(request('/api/pacientes'))).toBe(false);
  });

  it('o nível da linha segue o status da resposta', () => {
    const level = optionsOf({}).customLogLevel as (
      req: IncomingMessage,
      res: ServerResponse,
      err?: Error,
    ) => string;
    const res = (statusCode: number) => ({ statusCode }) as ServerResponse;
    const req = request('/api/x');

    expect(level(req, res(200))).toBe('info');
    expect(level(req, res(404))).toBe('warn');
    expect(level(req, res(503))).toBe('error');
    expect(level(req, res(200), new Error('x'))).toBe('error');
  });
});
