import { Global, Logger, Module } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import type { Prisma } from '@prisma/client';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { PrismaService } from '../../prisma/prisma.service';
import { RateLimitModule } from '../rate-limit/rate-limit.module';
import { CspReportModule } from './csp-report.module';
import { normalizeCspReport } from './normalize-csp-report';

const ORIGIN = 'http://localhost:5173';

/** O aviso como o Chrome o manda. */
const report = (extra: Record<string, unknown> = {}) => ({
  'csp-report': {
    'document-uri': `${ORIGIN}/agenda`,
    referrer: '',
    'violated-directive': 'script-src-elem',
    'effective-directive': 'script-src-elem',
    'original-policy': "default-src 'self'",
    disposition: 'enforce',
    'blocked-uri': 'https://malicioso.com/x.js',
    'line-number': 10,
    'column-number': 5,
    'source-file': `${ORIGIN}/assets/index.js`,
    'status-code': 200,
    'script-sample': '',
    ...extra,
  },
});

describe('normalizeCspReport', () => {
  const normalize = (extra?: Record<string, unknown>) =>
    normalizeCspReport(report(extra), [ORIGIN]);

  it('guarda a página, a diretiva, o bloqueio e o lugar no código', () => {
    expect(normalize()).toEqual({
      documentUri: `${ORIGIN}/agenda`,
      directive: 'script-src-elem',
      blockedUri: 'https://malicioso.com/x.js',
      disposition: 'enforce',
      sourceFile: `${ORIGIN}/assets/index.js`,
      lineNumber: 10,
      columnNumber: 5,
    });
  });

  it('uma origem que não é um endereço não conta como de fora', () => {
    expect(normalize({ 'source-file': 'about' })).not.toBeNull();
  });

  it('separa o aviso que só observa e corta o endereço que não é um', () => {
    expect(
      normalize({ disposition: 'report', 'blocked-uri': 'nem é um endereço' }),
    ).toMatchObject({ disposition: 'report', blockedUri: '' });
  });

  it.each([
    ['/pacientes/0f8c2a6e-4b1d-4c3a-9e2f-123456789abc', '/pacientes/:id'],
    ['/chamados/42/anexo', '/chamados/:id/anexo'],
    ['/confirmar/aZ81kQ0pLm', '/confirmar/:id'],
    ['/convite/abcdefghijklmnopqrstuv', '/convite/:id'],
    ['/entrar?email=ana@x.com#token', '/entrar'],
    ['/dados-e-horarios-da-clinica', '/dados-e-horarios-da-clinica'],
  ])('a página %s fica %s', (path, expected) => {
    expect(normalize({ 'document-uri': ORIGIN + path })?.documentUri).toBe(
      ORIGIN + expected,
    );
  });

  it.each([
    ['inline', 'inline'],
    ['eval', 'eval'],
    ['data', 'data'],
    ['data:image/png;base64,AAAA', 'data'],
    ['blob:http://localhost:5173/abc', 'blob'],
    ['wss://x.com/canal?t=1', 'wss://x.com/canal'],
    ['', ''],
    [undefined, ''],
    ['Texto Qualquer', ''],
  ])('o bloqueio %s fica "%s"', (blocked, expected) => {
    expect(normalize({ 'blocked-uri': blocked })?.blockedUri).toBe(expected);
  });

  it('um arquivo que não é um endereço não conta como de fora', () => {
    expect(normalize({ 'source-file': 'nem é um endereço' })).toMatchObject({
      directive: 'script-src-elem',
      blockedUri: 'https://malicioso.com/x.js',
    });
  });

  it('aceita o formato antigo, só com a violated-directive inteira', () => {
    expect(
      normalize({
        'effective-directive': undefined,
        'violated-directive': "img-src 'self'",
      })?.directive,
    ).toBe('img-src');
  });

  it.each([
    ['inline', `${ORIGIN}/assets/index.js`],
    ['inline', `${ORIGIN}/agenda`],
    ['inline', undefined],
    // O antivírus intercepta o fetch, e a chamada bloqueada é nossa.
    ['https://x.com/', 'http://antivirus.com/main.js'],
  ])('guarda o bloqueio %s vindo de %s', (blocked, source) => {
    expect(
      normalize({ 'blocked-uri': blocked, 'source-file': source }),
    ).not.toBeNull();
  });

  it('corta os endereços longos e ignora posições inválidas', () => {
    const result = normalize({
      'document-uri': `${ORIGIN}/${'a-'.repeat(600)}`,
      'line-number': 2 ** 40,
      'column-number': 'x',
    });

    expect(result?.documentUri).toHaveLength(500);
    expect(result).toMatchObject({ lineNumber: null, columnNumber: null });
  });

  it.each([
    ['página de fora', { 'document-uri': 'https://malicioso.com/' }],
    ['sem página', { 'document-uri': undefined }],
    ['página inválida', { 'document-uri': 'about' }],
    [
      'sem diretiva',
      { 'effective-directive': '', 'violated-directive': undefined },
    ],
    ['diretiva estranha', { 'effective-directive': '<script>' }],
    ['extensão', { 'blocked-uri': 'chrome-extension://abc/x.js' }],
    ['extensão no código', { 'source-file': 'moz-extension://abc/x.js' }],
    [
      'embutido pelo script de um antivírus',
      {
        'blocked-uri': 'inline',
        'source-file': 'http://antivirus.com/main.js',
      },
    ],
    ['extensão sem endereço', { 'source-file': 'chrome-extension' }],
  ])('ignora: %s', (_name, extra) => {
    expect(normalize(extra)).toBeNull();
  });

  it.each([null, undefined, 'texto', [], {}, { 'csp-report': 1 }])(
    'ignora o corpo %p',
    (body) => {
      expect(normalizeCspReport(body, [ORIGIN])).toBeNull();
    },
  );
});

describe('POST /api/csp-report', () => {
  const executeRaw = jest.fn<Promise<number>, [Prisma.Sql]>();
  let app: NestFastifyApplication;

  @Global()
  @Module({
    providers: [
      { provide: PrismaService, useValue: { $executeRaw: executeRaw } },
    ],
    exports: [PrismaService],
  })
  class FakePrismaModule {}

  beforeEach(async () => {
    executeRaw.mockReset().mockResolvedValue(1);
    const moduleRef = await Test.createTestingModule({
      imports: [FakePrismaModule, RateLimitModule, CspReportModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  const send = (payload: string, type = 'application/csp-report') =>
    app.inject({
      method: 'POST',
      url: '/api/csp-report',
      headers: { 'content-type': type },
      payload,
    });

  it('grava o aviso e responde 204', async () => {
    const res = await send(JSON.stringify(report()));

    expect(res.statusCode).toBe(204);
    expect(res.body).toBe('');
    expect(executeRaw).toHaveBeenCalledTimes(1);
  });

  it.each(['', '{quebrado', 'null', '[]', '{}'])(
    'o corpo %p também recebe 204, sem gravar',
    async (payload) => {
      expect((await send(payload)).statusCode).toBe(204);
      expect(executeRaw).not.toHaveBeenCalled();
    },
  );

  it('com o banco fora, avisa no log e responde 204', async () => {
    const warn = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    executeRaw.mockRejectedValue(new Error('sem banco'));
    try {
      expect((await send(JSON.stringify(report()))).statusCode).toBe(204);
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it('recusa um corpo grande e o excesso de avisos', async () => {
    const big = JSON.stringify(report({ 'script-sample': 'x'.repeat(20_000) }));
    expect((await send(big)).statusCode).toBe(413);

    const statuses: number[] = [];
    for (let i = 0; i < 61; i += 1)
      statuses.push((await send('{}')).statusCode);
    expect(statuses.filter((s) => s === 204)).toHaveLength(60);
    expect(statuses.at(-1)).toBe(429);
  });
});
