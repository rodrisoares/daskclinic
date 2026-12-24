import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Client } from 'pg';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import { testAppRoleUrl } from '../../test/integration/test-database';
import { connectTestClient } from '../../test/integration/test-pg';

/** A leitura sem login, no banco de teste, com o papel da API e o RLS. */
describe('preços no banco', () => {
  const originalUrl = process.env.DATABASE_URL;
  let admin: Client;
  let app: NestFastifyApplication;

  const clean = () => admin.query('TRUNCATE "PriceTable" CASCADE');
  const publish = (base: number, validFrom: string, createdAt = 'now()') =>
    admin.query(
      `INSERT INTO "PriceTable" (id, number, "baseMonthlyCents", "seatMonthlyCents", "semiannualDiscountPct", "annualDiscountPct", "validFrom", "createdAt")
       VALUES (gen_random_uuid(), (SELECT coalesce(max(number), 0) + 1 FROM "PriceTable"), ${base}, 2290, 10, 25, ${validFrom}, ${createdAt})`,
    );
  const read = () => app.inject({ method: 'GET', url: '/api/prices' });

  beforeAll(async () => {
    admin = await connectTestClient();
    process.env.DATABASE_URL = testAppRoleUrl();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false, rawBody: true },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  beforeEach(clean);

  afterAll(async () => {
    await clean();
    await app.close();
    await admin.end();
    if (originalUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = originalUrl;
  });

  it('sem login, lê a tabela que vale agora, e não a futura', async () => {
    await publish(5990, `now() - interval '2 days'`);
    await publish(7990, `now() - interval '1 day'`);
    await publish(9990, `now() + interval '1 day'`);

    const res = await read();

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      baseMonthlyCents: 7990,
      seatMonthlyCents: 2290,
      semiannualDiscountPct: 10,
      annualDiscountPct: 25,
    });
  });

  it('com duas tabelas da mesma hora, vale a criada por último', async () => {
    const day = `date_trunc('day', now() - interval '1 day')`;
    await publish(8990, day, 'now()');
    await publish(7990, day, `now() - interval '1 hour'`);

    expect((await read()).json()).toMatchObject({ baseMonthlyCents: 8990 });
  });

  it('sem nenhuma tabela, responde 503', async () => {
    expect((await read()).statusCode).toBe(503);
  });
});
