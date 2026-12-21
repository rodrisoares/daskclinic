import { setTimeout as sleep } from 'node:timers/promises';
import {
  Body,
  type CanActivate,
  Controller,
  type ExecutionContext,
  Get,
  Injectable,
  Module,
  Post,
  UseGuards,
} from '@nestjs/common';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { FastifyRequest } from 'fastify';
import { configureApp } from '../../app.factory';
import { currentRequestContext, setRequestIdentity } from './request-context';

/** Um UUID diferente para cada número. */
const uuid = (n: number) =>
  `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;

/** Faz o papel do guard de login: grava no contexto o que vem nos cabeçalhos. */
@Injectable()
class HeaderIdentityGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const clinicId = request.headers['x-clinic'];
    // Um await antes de gravar, como o guard de verdade, que vai ao banco.
    await sleep(1);
    if (typeof clinicId === 'string') setRequestIdentity({ clinicId });
    return true;
  }
}

@Controller('contexto')
@UseGuards(HeaderIdentityGuard)
class ContextController {
  @Get()
  async read() {
    await sleep(Math.floor(Math.random() * 15));
    return { store: currentRequestContext() ?? null };
  }

  @Post()
  async write(@Body() body: unknown) {
    await sleep(2);
    return { store: currentRequestContext() ?? null, body };
  }
}

@Module({ controllers: [ContextController], providers: [HeaderIdentityGuard] })
class ContextModule {}

describe('contexto do RLS nas requisições', () => {
  let app: NestFastifyApplication;

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ContextModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      new FastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('toda requisição nasce com um contexto vazio', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/contexto' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ store: { kind: 'request' } });
  });

  it('o que o guard grava chega à rota, depois de awaits', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/contexto',
      headers: { 'x-clinic': uuid(1) },
    });

    expect(res.json()).toEqual({
      store: { kind: 'request', clinicId: uuid(1) },
    });
  });

  it('o contexto atravessa a leitura do corpo da requisição', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/contexto',
      headers: { 'x-clinic': uuid(2) },
      payload: { nome: 'Maria' },
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      store: { kind: 'request', clinicId: uuid(2) },
      body: { nome: 'Maria' },
    });
  });

  it('requisições ao mesmo tempo não misturam os contextos', async () => {
    const ids = Array.from({ length: 25 }, (_, i) => uuid(100 + i));

    const responses = await Promise.all(
      ids.map((id) =>
        app.inject({
          method: 'GET',
          url: '/api/contexto',
          headers: { 'x-clinic': id },
        }),
      ),
    );

    expect(
      responses.map(
        (res) => res.json<{ store: { clinicId?: string } }>().store.clinicId,
      ),
    ).toEqual(ids);
  });

  it('o contexto não sai da requisição', async () => {
    await app.inject({
      method: 'GET',
      url: '/api/contexto',
      headers: { 'x-clinic': uuid(1) },
    });

    expect(currentRequestContext()).toBeUndefined();
  });

  it('pela rede de verdade, com corpo, o contexto também chega à rota', async () => {
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl();

    const results = await Promise.all(
      [uuid(24), uuid(25), uuid(26)].map(async (id) => {
        const res = await fetch(`${base}/api/contexto`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-clinic': id },
          body: JSON.stringify({ texto: 'x'.repeat(200_000), id }),
        });
        const json = (await res.json()) as {
          store: { clinicId?: string };
          body: { id: string };
        };
        return [json.store.clinicId, json.body.id];
      }),
    );

    expect(results).toEqual([
      [uuid(24), uuid(24)],
      [uuid(25), uuid(25)],
      [uuid(26), uuid(26)],
    ]);
  });
});
