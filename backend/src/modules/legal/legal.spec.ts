import {
  advance,
  type AuthApp,
  createAuthApp,
  freezeClock,
  PASSWORD,
} from '../../test/auth/auth-app';
import { Browser, outcome } from '../../test/auth/browser';
import type { AcceptedKind } from './legal-documents';

const HOUR = 60 * 60_000;
const TERMS = 'TERMS_OF_USE';
const PRIVACY = 'PRIVACY_POLICY';
const CONTRACT = 'DATA_PROCESSING_AGREEMENT';

let t: AuthApp;
let browser: Browser;
beforeEach(async () => {
  freezeClock();
  t = await createAuthApp();
  browser = new Browser(t.app);
});
afterEach(async () => {
  await t.app.close();
  jest.useRealTimers();
});

/** Uma versão que começa a valer daqui a tantas horas (ou há tantas). */
const publish = (kind: AcceptedKind, version: number, inHours = -1) =>
  t.prisma.legalDocumentVersion.put({
    kind,
    version,
    body: `## Seção\n\nTexto ${version}`,
    changeSummary: `Resumo ${version}`,
    changeItems: [{ title: 'Item', text: `Mudança ${version}` }],
    isProvisional: true,
    effectiveAt: new Date(Date.now() + inHours * HOUR),
  }) as { id: string };
const accepted = (versionId: string, userId: string, clinicId: string) =>
  t.prisma.legalAcceptance.put({ versionId, userId, clinicId });
const clinicOf = (userId: string) =>
  t.prisma.clinicMember.rows.find((row) => row.userId === userId)
    ?.clinicId as string;
const enter = async (email: string, from = browser) =>
  (await from.login(email, PASSWORD)).body.session;
const accept = (versionId: string) =>
  browser.post('/legal/acceptances', { versionId });
/** "documento versão" de cada um que falta. */
const missing = async () =>
  (
    (await browser.get('/legal/pending')).body as unknown as {
      kind: string;
      version: number;
    }[]
  ).map(({ kind, version }) => `${kind} ${version}`);

describe('aceite dos documentos', () => {
  it('no primeiro acesso, pede um por um e só então libera o sistema', async () => {
    const owner = t.owner();
    const terms = publish(TERMS, 1);
    const privacy = publish(PRIVACY, 1);
    const contract = publish(CONTRACT, 1);

    expect((await enter(owner.email))?.pending).toBe('ACCEPT_LEGAL');
    expect(outcome(await browser.get('/notifications/bell'))).toBe(
      '403 LEGAL_ACCEPTANCE_REQUIRED',
    );
    expect(await missing()).toEqual([
      `${TERMS} 1`,
      `${PRIVACY} 1`,
      `${CONTRACT} 1`,
    ]);

    for (const { id } of [terms, privacy, contract]) {
      expect((await browser.get('/auth/session')).body.pending).toBe(
        'ACCEPT_LEGAL',
      );
      expect(outcome(await accept(id))).toBe('204');
    }
    expect((await browser.get('/auth/session')).body.pending).toBeNull();
    expect(outcome(await browser.get('/notifications/bell'))).toBe('200');
  });

  it('guarda a pessoa, a clínica, o IP e a data, e registra na auditoria uma vez', async () => {
    const owner = t.owner();
    const { id } = publish(TERMS, 1);
    await enter(owner.email);

    // Dois cliques juntos, e mais um depois.
    await Promise.all([accept(id), accept(id)]);
    expect(outcome(await accept(id))).toBe('204');

    expect(t.prisma.legalAcceptance.rows).toEqual([
      expect.objectContaining({
        versionId: id,
        userId: owner.id,
        clinicId: clinicOf(owner.id),
        ip: browser.ip,
      }),
    ]);
    expect(
      t.prisma.auditLog.rows.filter((row) => row.action === 'legal.accepted'),
    ).toEqual([
      expect.objectContaining({
        category: 'access',
        clinicId: clinicOf(owner.id),
        actorUserId: owner.id,
        entityType: 'LegalDocumentVersion',
        entityId: id,
        details: { document: TERMS, version: 1 },
      }),
    ]);
  });

  it('gravado por outra aba no mesmo instante, não registra em dobro', async () => {
    const owner = t.owner();
    const { id } = publish(TERMS, 1);
    await enter(owner.email);
    jest
      .spyOn(t.prisma.legalAcceptance, 'createMany')
      .mockResolvedValueOnce({ count: 0 });
    expect(outcome(await accept(id))).toBe('204');
    expect(
      t.prisma.auditLog.rows.filter((row) => row.action === 'legal.accepted'),
    ).toEqual([]);
  });

  it('numa versão nova, conta o que mudou, o que ela substitui e o que a pessoa já aceitou', async () => {
    const owner = t.owner();
    const [first] = [publish(TERMS, 1, -72), publish(TERMS, 2, -48)];
    const third = publish(TERMS, 3);
    accepted(first.id, owner.id, clinicOf(owner.id));
    await enter(owner.email);

    // A versão 2, que ela nunca aceitou, não entra no histórico.
    expect((await browser.get('/legal/pending')).body).toEqual([
      {
        versionId: third.id,
        kind: TERMS,
        version: 3,
        effectiveAt: '2026-12-22T11:00:00.000Z',
        changeSummary: 'Resumo 3',
        changeItems: [{ title: 'Item', text: 'Mudança 3' }],
        replaces: { version: 2, effectiveAt: '2026-12-20T12:00:00.000Z' },
        accepted: [{ version: 1, effectiveAt: '2026-12-19T12:00:00.000Z' }],
      },
    ]);
  });

  it('o contrato só para quem é titular: o resto da equipe continua', async () => {
    const owner = t.owner();
    const clinicId = clinicOf(owner.id);
    const reception = t.person();
    t.join(reception.id, clinicId, 'RECEPTION');
    publish(CONTRACT, 1);

    expect((await enter(owner.email))?.pending).toBe('ACCEPT_LEGAL');
    const other = new Browser(t.app);
    expect((await enter(reception.email, other))?.pending).toBeNull();
  });

  it('em duas clínicas, os Termos valem para a conta e o contrato, para cada uma', async () => {
    const owner = t.owner();
    const [first, second] = [clinicOf(owner.id), t.clinic('Segunda').id];
    t.join(owner.id, second);
    const terms = publish(TERMS, 1);
    const contract = publish(CONTRACT, 1);

    // Falta escolher a clínica antes de qualquer aceite.
    expect((await enter(owner.email))?.pending).toBe('CHOOSE_CLINIC');
    const open = async (clinicId: string) =>
      (await browser.post('/auth/clinic', { clinicId })).body.pending;
    expect(await open(first)).toBe('ACCEPT_LEGAL');
    await accept(terms.id);
    await accept(contract.id);
    expect(await open(second)).toBe('ACCEPT_LEGAL');
    expect(await missing()).toEqual([`${CONTRACT} 1`]);
    await accept(contract.id);
    expect(await missing()).toEqual([]);
    expect(t.prisma.legalAcceptance.rows).toHaveLength(3);
  });

  it('com o sistema aberto, a versão nova espera a pessoa entrar ou reabrir a página', async () => {
    const owner = t.owner();
    publish(TERMS, 1, 1);
    expect((await enter(owner.email))?.pending).toBeNull();

    advance(2 * HOUR);
    await browser.post('/auth/refresh');
    expect(outcome(await browser.get('/notifications/bell'))).toBe('200');
    // A conferência ao voltar para a aba também não interrompe.
    expect((await browser.get('/auth/session')).body.pending).toBeNull();

    const reopened = await browser.get('/auth/session?opening=1');
    expect(reopened.body.pending).toBe('ACCEPT_LEGAL');
    const other = new Browser(t.app);
    expect((await enter(owner.email, other))?.pending).toBe('ACCEPT_LEGAL');
  });

  it('a senha temporária vem antes do aceite', async () => {
    const owner = t.owner({
      mustChangePassword: true,
      tempPasswordExpiresAt: new Date(Date.now() + HOUR),
    });
    publish(TERMS, 1);
    expect((await enter(owner.email))?.pending).toBe('CHANGE_PASSWORD');
    expect(outcome(await browser.get('/legal/pending'))).toBe(
      '403 PASSWORD_CHANGE_REQUIRED',
    );
  });

  it('a equipe da plataforma não aceita nada', async () => {
    const staff = t.person({ platformRole: 'ATTENDANT' });
    t.prisma.userTwoFactor.put({ userId: staff.id, enabledAt: null });
    const { id } = publish(TERMS, 1);
    expect((await enter(staff.email))?.pending).toBe('SETUP_TWO_FACTOR');
    t.prisma.userTwoFactor.rows[0].enabledAt = new Date();

    expect((await browser.get('/auth/session')).body.pending).toBeNull();
    expect(await missing()).toEqual([]);
    expect(outcome(await accept(id))).toBe('204');
    expect(t.prisma.legalAcceptance.rows).toEqual([]);
  });

  it('recusa uma versão substituída, futura ou que não existe', async () => {
    const owner = t.owner();
    const old = publish(TERMS, 1, -48);
    publish(TERMS, 2);
    const future = publish(TERMS, 3, 24);
    await enter(owner.email);

    for (const id of [
      old.id,
      future.id,
      '00000009-0000-4000-8000-000000000000',
    ]) {
      expect(outcome(await accept(id))).toBe('409 LEGAL_VERSION_OUTDATED');
    }
    expect(outcome(await accept('x'))).toBe('400 VALIDATION_ERROR');
    expect(t.prisma.legalAcceptance.rows).toEqual([]);
  });

  it('quem já aceitou uma versão mais nova não volta para a anterior', async () => {
    const owner = t.owner();
    publish(TERMS, 1);
    await enter(owner.email);
    const next = publish(TERMS, 2, 1);
    accepted(next.id, owner.id, clinicOf(owner.id));
    expect((await browser.get('/auth/session')).body.pending).toBeNull();
  });
});

describe('página pública', () => {
  it('mostra a versão em vigor, sem login', async () => {
    publish(TERMS, 1, -48);
    publish(TERMS, 2);
    publish(TERMS, 3, 24);
    const { body } = await browser.get('/legal/documents/terms-of-use');
    expect(body).toMatchObject({
      kind: TERMS,
      version: 2,
      effectiveAt: '2026-12-22T11:00:00.000Z',
      body: '## Seção\n\nTexto 2',
      isProvisional: true,
    });
  });

  it.each(['privacy-policy', 'link-privacy-policy', 'toString'])(
    'sem texto publicado em %s, diz isso',
    async (slug) => {
      publish(TERMS, 1);
      const res = await browser.get(`/legal/documents/${slug}`);
      expect(outcome(res)).toBe('404 NOT_FOUND');
      expect(res.body.error?.message).toBe(
        'Este texto ainda não foi publicado.',
      );
    },
  );
});
