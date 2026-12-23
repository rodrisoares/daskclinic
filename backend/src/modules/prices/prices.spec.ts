import {
  type AuthApp,
  createAuthApp,
  freezeClock,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';

const HOUR = 60 * 60_000;
const SITE = 'https://site-de-vendas.exemplo';
const FIRST = {
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

let t: AuthApp;
let browser: Browser;
/** Uma tabela que começa a valer daqui a tantas horas (ou há tantas). */
const publish = (id: string, inHours: number, over: object = {}) =>
  t.prisma.priceTable.put({
    ...FIRST,
    id,
    validFrom: new Date(Date.now() + inHours * HOUR),
    ...over,
  });
const read = (headers: Record<string, string | undefined> = {}) =>
  new Browser(t.app).send('GET', '/prices', undefined, {
    origin: SITE,
    ...headers,
  });
async function setUp(env: Record<string, string> = {}) {
  t = await createAuthApp(env);
  browser = new Browser(t.app);
}

beforeEach(() => {
  freezeClock();
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

describe('preços públicos', () => {
  it('traz só os números da tabela que vale agora, sem login', async () => {
    await setUp();
    publish('antiga', -48, { baseMonthlyCents: 5990 });
    publish('atual', -1);
    publish('futura', 1, { baseMonthlyCents: 9990 });

    const res = await read();

    expect(res.status).toBe(200);
    expect(res.body).toEqual(FIRST);
    expect(res.cookies).toEqual([]);
  });

  it('muda na hora em que a tabela nova começa, igual ao cadastro', async () => {
    await setUp();
    for (const kind of [
      'TERMS_OF_USE',
      'PRIVACY_POLICY',
      'DATA_PROCESSING_AGREEMENT',
    ]) {
      t.prisma.legalDocumentVersion.put({
        kind,
        version: 1,
        effectiveAt: new Date(0),
      });
    }
    publish('atual', -1);
    publish('nova', 1, { baseMonthlyCents: 9990 });
    expect((await read()).body).toMatchObject({ baseMonthlyCents: 7990 });

    jest.setSystemTime(Date.now() + HOUR);

    const site = await read();
    const signup = await browser.get('/auth/signup');
    expect(site.headers['cache-control']).toBe('no-store');
    expect(site.body).toMatchObject({ baseMonthlyCents: 9990 });
    expect(signup.body.prices).toMatchObject(site.body);
  });

  it('sem nenhuma tabela valendo, diz que os preços não estão disponíveis', async () => {
    await setUp();
    publish('futura', 1);

    const res = await read();

    expect(outcome(res)).toBe('503 SERVICE_UNAVAILABLE');
    expect(res.body.error?.message).toBe(
      'Os preços não estão disponíveis no momento.',
    );
    expect(res.headers['access-control-allow-origin']).toBe('*');
  });

  it('o site também lê a recusa por excesso de pedidos', async () => {
    await setUp({ RATE_LIMIT_PER_MINUTE: '2' });
    publish('atual', -1);
    await read();
    await read();

    const res = await read();

    expect(res.status).toBe(429);
    expect(res.headers['access-control-allow-origin']).toBe('*');
    expect(res.headers['access-control-expose-headers']).toContain(
      'retry-after',
    );
  });
});
