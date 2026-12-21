import {
  TEST_DATABASE_NAME,
  assertTestDatabaseUrl,
  resolveTestDatabaseUrl,
  testAppRoleUrl,
  testDatabaseUrl,
} from './test-database';

const DEV = 'postgresql://postgres:x@localhost:5432/daskclinic';
const TEST = `postgresql://postgres:x@localhost:5432/${TEST_DATABASE_NAME}`;

describe('assertTestDatabaseUrl', () => {
  it('aceita o banco daskclinic_test', () => {
    expect(() =>
      assertTestDatabaseUrl(TEST, { DIRECT_URL: DEV }),
    ).not.toThrow();
  });

  it('recusa outro nome, mesmo parecido', () => {
    for (const name of ['daskclinic', 'daskclinic_test2', 'DASKCLINIC_TEST']) {
      expect(() =>
        assertTestDatabaseUrl(`postgresql://p:x@localhost/${name}`),
      ).toThrow(`precisa se chamar exatamente "${TEST_DATABASE_NAME}"`);
    }
  });

  it('recusa o mesmo banco da DATABASE_URL ou da DIRECT_URL', () => {
    expect(() => assertTestDatabaseUrl(TEST, { DATABASE_URL: TEST })).toThrow(
      'mesmo banco da DATABASE_URL',
    );
    expect(() =>
      assertTestDatabaseUrl(TEST, {
        DIRECT_URL: 'postgresql://outro:y@LOCALHOST/daskclinic_test',
      }),
    ).toThrow('mesmo banco da DIRECT_URL');
  });
});

describe('resolveTestDatabaseUrl', () => {
  it('troca o banco da DIRECT_URL por daskclinic_test', () => {
    const url = resolveTestDatabaseUrl({ DIRECT_URL: DEV });

    expect(new URL(url).pathname).toBe(`/${TEST_DATABASE_NAME}`);
    expect(new URL(url).username).toBe('postgres');
  });

  it('usa a DATABASE_URL quando falta a DIRECT_URL', () => {
    const url = resolveTestDatabaseUrl({
      DATABASE_URL: 'postgresql://daskclinic_app:x@localhost/daskclinic',
    });

    expect(new URL(url).pathname).toBe(`/${TEST_DATABASE_NAME}`);
  });

  it('prefere a TEST_DATABASE_URL, conferida', () => {
    expect(
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: TEST, DIRECT_URL: DEV }),
    ).toBe(TEST);
    expect(() =>
      resolveTestDatabaseUrl({ TEST_DATABASE_URL: DEV, DIRECT_URL: DEV }),
    ).toThrow('precisa se chamar exatamente');
  });

  it('pede a DIRECT_URL quando não há nenhuma URL', () => {
    expect(() => resolveTestDatabaseUrl({})).toThrow('Defina a DIRECT_URL');
  });
});

describe('testDatabaseUrl e testAppRoleUrl', () => {
  const original = process.env.TEST_DATABASE_URL;

  afterEach(() => {
    if (original === undefined) delete process.env.TEST_DATABASE_URL;
    else process.env.TEST_DATABASE_URL = original;
  });

  it('exigem a URL resolvida pelo npm run test:int', () => {
    delete process.env.TEST_DATABASE_URL;

    expect(() => testDatabaseUrl()).toThrow('npm run test:int');
  });

  it('conferem o nome de novo antes de usar', () => {
    process.env.TEST_DATABASE_URL = DEV;

    expect(() => testDatabaseUrl()).toThrow('precisa se chamar exatamente');
  });

  it('montam a URL que entra como o papel dos testes', () => {
    process.env.TEST_DATABASE_URL = TEST;

    const url = new URL(testAppRoleUrl());

    expect(url.searchParams.get('options')).toBe('-c role=daskclinic_test_app');
    expect(url.pathname).toBe(`/${TEST_DATABASE_NAME}`);
  });
});
