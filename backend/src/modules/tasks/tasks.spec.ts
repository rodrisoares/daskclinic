import { Logger } from '@nestjs/common';
import type { PrismaService } from '../../prisma/prisma.service';
import { type AuthApp, createAuthApp } from '../../test/auth/auth-app';
import { dueNotice } from './subscription.task';
import { type Schedule, SCHEDULED_TASKS, type ScheduledTask } from './task';
import { lastSlot, TaskRunner } from './task-runner';

const at = (iso: string) => new Date(iso);
/** O fim de 11/12, no relógio de São Paulo. */
const TRIAL_END = at('2026-12-12T02:59:59.999Z');
const SP = 'America/Sao_Paulo';

let t: AuthApp;
let runner: TaskRunner;
let clinic: { id: string; name: string };
let plan: Record<string, unknown>;

beforeEach(async () => {
  jest.spyOn(Logger.prototype, 'error').mockImplementation();
  t = await createAuthApp();
  runner = t.app.get(TaskRunner);
  clinic = t.clinic('Clínica Modelo');
  plan = t.prisma.subscription.put({
    ...{ clinicId: clinic.id, status: 'TRIAL', trialEndsAt: TRIAL_END },
    pastDueSince: null,
  });
  t.join(t.person({ email: 'ana@exemplo.com' }).id, clinic.id);
  const paulo = t.join(t.person({ email: 'paulo@exemplo.com' }).id, clinic.id);
  paulo.isHolder = false;
  t.join(t.person({ email: 'fe@exemplo.com' }).id, clinic.id, 'RECEPTION');
});
afterEach(async () => {
  await t.app.close();
  jest.restoreAllMocks();
});

const bells = () => t.prisma.notification.rows.map(({ title }) => title);
const executions = (name: string) =>
  t.prisma.cronExecution.rows.filter((row) => row.name === name);

describe('horários', () => {
  const daily: Schedule = { every: 'day', atHour: 3 };
  it.each([
    [{ every: 'hour' } as const, '2026-12-22T11:42:10Z', '2026-12-22T11:00'],
    [daily, '2026-12-22T06:00:00Z', '2026-12-22T06:00'],
    [daily, '2026-12-22T05:59:59Z', '2026-12-21T06:00'],
  ])('o último que já passou (%j, %s)', (schedule, now, expected) => {
    expect(lastSlot(schedule, at(now)).toISOString()).toBe(
      `${expected}:00.000Z`,
    );
  });

  it('cada horário roda uma vez, mesmo com duas APIs', async () => {
    await runner.runDue(at('2026-12-01T11:00:00Z'));
    await runner.runDue(at('2026-12-01T11:30:00Z'));
    const other = new TaskRunner(
      t.prisma as unknown as PrismaService,
      t.app.get<ScheduledTask[]>(SCHEDULED_TASKS),
    );
    await other.runDue(at('2026-12-01T11:40:00Z'));
    expect(executions('subscription-situation')).toHaveLength(1);
    expect(executions('old-logs')).toHaveLength(1);
    await other.runDue(at('2026-12-01T12:00:00Z'));
    expect(executions('subscription-situation')).toMatchObject([
      { status: 'SUCCEEDED', metadata: { clinics: 1, locked: 0, notices: 0 } },
      { status: 'SUCCEEDED' },
    ]);
  });

  it('a falha de uma tarefa fica gravada e não impede as outras', async () => {
    const run = jest.fn().mockResolvedValue({});
    const schedule = { every: 'hour' } as const;
    const failing = (name: string, error: unknown): ScheduledTask => ({
      ...{ name, schedule },
      run: () => Promise.reject(error as Error),
    });
    const alone = new TaskRunner(t.prisma as unknown as PrismaService, [
      failing('ruim', new Error('falhou para ana@exemplo.com')),
      failing('pior', 'texto solto'),
      { name: 'boa', schedule, run },
    ]);
    await alone.runDue();
    expect(run).toHaveBeenCalledTimes(1);
    const [bad] = executions('ruim');
    expect(bad.status).toBe('FAILED');
    expect(bad.error).toMatch(/^falhou para /);
    expect(bad.error).not.toContain('ana@exemplo.com');
    expect(executions('pior')).toMatchObject([{ error: 'texto solto' }]);
  });

  it('a de cada minuto roda sempre, sem deixar uma linha por rodada', async () => {
    const run = jest.fn().mockResolvedValue({});
    const alone = new TaskRunner(t.prisma as unknown as PrismaService, [
      { name: 'minuto', schedule: { every: 'minute' }, run },
    ]);
    await alone.runDue(at('2026-12-01T11:00:00Z'));
    await alone.runDue(at('2026-12-01T11:00:30Z'));
    expect(run).toHaveBeenCalledTimes(2);
    expect(executions('minuto')).toEqual([]);
  });

  it('começa na subida e para no desligamento', async () => {
    runner.start();
    await runner.onModuleDestroy();
    expect(executions('expired-signups')).toHaveLength(1);
  });
});

describe('assinatura', () => {
  it('avisa às 8h do relógio da clínica, uma vez por aviso', async () => {
    await runner.runDue(at('2026-12-08T10:59:00Z'));
    expect(bells()).toEqual([]);
    await runner.runDue(at('2026-12-08T11:00:00Z'));
    await runner.runDue(at('2026-12-08T12:00:00Z'));
    // Os dois donos no sino, e só quem é titular no e-mail.
    expect(bells()).toEqual(Array(2).fill('Faltam 3 dias do seu teste grátis'));
    expect(t.sent.map(({ to }) => to)).toEqual(['ana@exemplo.com']);
  });

  it('servidor que volta à tarde ainda avisa; no dia seguinte, não', () => {
    const trial = {
      ...{ status: 'TRIAL', trialEndsAt: TRIAL_END, pastDueSince: null },
    };
    const kind = (now: string) => dueNotice(trial, SP, at(now))?.kind;
    expect(kind('2026-12-08T20:00:00Z')).toBe('TRIAL_3_DAYS');
    expect(kind('2026-12-09T20:00:00Z')).toBeUndefined();
    expect(kind('2026-12-10T20:00:00Z')).toBe('TRIAL_1_DAY');
    const lost = { ...trial, status: 'READ_ONLY', trialEndsAt: null };
    expect(dueNotice(lost, SP, at('2026-12-12T20:00:00Z'))).toBeNull();
  });

  it('o fim do teste é gravado de madrugada e avisado de manhã', async () => {
    await runner.runDue(at('2026-12-12T03:00:00Z'));
    expect(plan).toMatchObject({
      status: 'READ_ONLY',
      readOnlySince: at('2026-12-12T03:00:00Z'),
    });
    expect(t.prisma.auditLog.rows).toMatchObject([
      { action: 'clinic.read_only', details: { because: 'TRIAL' } },
    ]);
    expect(bells()).toEqual([]);
    await runner.runDue(at('2026-12-12T11:00:00Z'));
    expect(bells()).toEqual(Array(2).fill('A clínica está em somente leitura'));
  });

  it('a clínica bloqueada trava no prazo, mas não recebe avisos', async () => {
    const row = t.prisma.clinic.rows.find(({ id }) => id === clinic.id);
    Object.assign(row ?? {}, { blockedAt: at('2026-12-01T12:00:00Z') });
    await runner.runDue(at('2026-12-08T11:00:00Z'));
    await runner.runDue(at('2026-12-12T11:00:00Z'));
    expect(plan.status).toBe('READ_ONLY');
    expect(bells()).toEqual([]);
    expect(t.sent).toEqual([]);
    // Liberada no mesmo dia, o aviso sai.
    Object.assign(row ?? {}, { blockedAt: null });
    await runner.runDue(at('2026-12-12T15:00:00Z'));
    expect(bells()).toHaveLength(2);
  });

  it('o fim da tolerância trava do mesmo jeito', async () => {
    Object.assign(plan, {
      ...{ status: 'PAST_DUE', pastDueSince: at('2026-12-11T02:59:59.999Z') },
    });
    await runner.runDue(at('2026-12-18T02:00:00Z'));
    expect(plan.status).toBe('PAST_DUE');
    await runner.runDue(at('2026-12-18T12:00:00Z'));
    expect(plan.status).toBe('READ_ONLY');
    expect(t.prisma.notification.rows[0].body).toMatch(
      /^O prazo extra acabou em 17\/12\. /,
    );
  });

  it('um pagamento no meio vale mais que a trava', async () => {
    const update = t.prisma.subscription.updateMany;
    t.prisma.subscription.updateMany = (args) => {
      plan.status = 'ACTIVE';
      return update(args);
    };
    await runner.runDue(at('2026-12-12T03:00:00Z'));
    expect(plan.status).toBe('ACTIVE');
    expect(t.prisma.auditLog.rows).toEqual([]);
  });

  it('o erro numa clínica não impede as outras, e o aviso sai depois', async () => {
    const other = t.clinic('Outra');
    t.prisma.subscription.put({ ...plan, clinicId: other.id });
    t.join(t.person().id, other.id);
    t.clinic('Demonstração, sem assinatura');
    const create = t.prisma.notification.createMany;
    let calls = 0;
    t.prisma.notification.createMany = (args) => {
      calls += 1;
      return calls === 1 ? Promise.reject(new Error('banco')) : create(args);
    };
    await runner.runDue(at('2026-12-08T11:00:00Z'));
    expect(executions('subscription-situation')).toMatchObject([
      { status: 'FAILED', error: 'Falha em 1 de 3 clínicas. O log diz quais.' },
    ]);
    expect(t.prisma.subscriptionNotice.rows).toHaveLength(1);
    await runner.runDue(at('2026-12-08T12:00:00Z'));
    expect(t.prisma.subscriptionNotice.rows).toHaveLength(2);
    expect(bells()).toHaveLength(3);
  });
});

it('a limpeza tira só o que passou do prazo', async () => {
  t.prisma.pendingSignup.put({ linkExpiresAt: at('2026-12-22T10:00:00Z') });
  t.prisma.pendingSignup.put({ linkExpiresAt: at('2026-12-22T12:00:00Z') });
  for (const day of ['2026-09-20', '2026-09-24']) {
    t.prisma.rateLimitHit.put({ hour: at(`${day}T12:00:00Z`) });
    t.prisma.cspViolation.put({ lastSeenAt: at(`${day}T12:00:00Z`) });
    t.prisma.cronExecution.put({
      ...{ name: 'antiga', scheduledFor: at(`${day}T12:00:00Z`) },
    });
  }
  await runner.runDue(at('2026-12-22T11:00:00Z'));
  expect(t.prisma.pendingSignup.rows).toHaveLength(1);
  expect(executions('old-logs')).toMatchObject([
    { metadata: { rateLimitHits: 1, cspViolations: 1, cronExecutions: 1 } },
  ]);
  expect(executions('antiga')).toHaveLength(1);
});
