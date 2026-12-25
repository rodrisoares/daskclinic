/**
 * Um navegador de mentira sobre o `inject` do Fastify: guarda os cookies, manda
 * a origem do front e o `X-CSRF-Token` da sessão, como o front fará.
 */
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { SessionView } from '../../modules/auth/session-view';

export const FRONT = 'http://localhost:5173';
export const CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export interface Answer {
  status: number;
  body: Record<string, unknown> & {
    error?: { code: string; message: string; details: Record<string, unknown> };
    session?: SessionView;
  };
  /** O conteúdo cru, para as imagens. */
  bytes: Buffer;
  headers: Record<string, unknown>;
  cookies: Record<string, unknown>[];
}

export class Browser {
  readonly jar = new Map<string, string>();
  csrf = '';

  constructor(
    private readonly app: NestFastifyApplication,
    readonly ip = '203.0.113.7',
  ) {}

  async send(
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    path: string,
    payload?: object,
    headers: Record<string, string | undefined> = {},
  ): Promise<Answer> {
    const sent = {
      origin: FRONT,
      'user-agent': CHROME,
      'x-csrf-token': this.csrf,
      ...headers,
    };
    const res = await this.app.inject({
      method,
      url: `/api${path}`,
      remoteAddress: this.ip,
      cookies: Object.fromEntries(this.jar),
      headers: Object.fromEntries(
        Object.entries(sent).filter(([, value]) => value !== undefined),
      ),
      ...(payload && { payload }),
    });
    for (const { name, value } of res.cookies) {
      if (value) this.jar.set(name, value);
      else this.jar.delete(name);
    }
    const isJson = String(res.headers['content-type']).includes('json');
    const body: Answer['body'] = isJson ? res.json<Answer['body']>() : {};
    const csrf = body.session?.csrfToken ?? body.csrfToken;
    if (typeof csrf === 'string') this.csrf = csrf;
    return {
      status: res.statusCode,
      body,
      bytes: res.rawPayload,
      headers: res.headers,
      cookies: res.cookies as unknown as Answer['cookies'],
    };
  }

  get = (path: string) => this.send('GET', path);
  post = (path: string, payload?: object) => this.send('POST', path, payload);
  patch = (path: string, payload: object) => this.send('PATCH', path, payload);
  /** Envia uma imagem. */
  upload = (path: string, bytes: Buffer, type = 'image/png') =>
    this.send('PUT', path, bytes, { 'content-type': type });
  del = (path: string) => this.send('DELETE', path);
  login = (email: string, password: string, extra: object = {}) =>
    this.post('/auth/login', { email, password, ...extra });
}

/** `status código` de uma resposta, para conferir os dois de uma vez. */
export const outcome = ({ status, body }: Answer) =>
  body.error ? `${status} ${body.error.code}` : String(status);
