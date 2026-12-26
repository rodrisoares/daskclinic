/** A API inteira com o banco de mentira e os e-mails guardados numa lista. */
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { hashSync } from 'bcrypt';
import { randomUUID } from 'node:crypto';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import type { OutgoingEmail } from '../../modules/email/email-provider';
import { EMAIL_PROVIDER } from '../../modules/email/email.service';
import { ErrorLogService } from '../../modules/error-log/error-log.service';
import { INITIAL_TAGS } from '../../modules/patients/initial-tags';
import { INITIAL_CATEGORIES } from '../../modules/services/initial-categories';
import { PrismaService } from '../../prisma/prisma.service';
import { TEST_AUTH_ENV } from '../api/test-api';
import { createFakePrisma, type FakePrisma } from './fake-prisma';

export const PASSWORD = 'Senha-forte1';
const PASSWORD_HASH = hashSync(PASSWORD, 4);

export interface PersonOptions {
  email?: string;
  platformRole?: 'SUPER_ADMIN' | 'ATTENDANT';
  isActive?: boolean;
  mustChangePassword?: boolean;
  tempPasswordExpiresAt?: Date;
  tempPasswordSetById?: string;
}

type Person = { id: string; email: string } & Record<string, unknown>;
type Role = 'OWNER' | 'RECEPTION' | 'PROFESSIONAL';

export interface AuthApp {
  app: NestFastifyApplication;
  prisma: FakePrisma;
  provider: { name: string; send: jest.Mock };
  sent: OutgoingEmail[];
  /** "para: assunto" de cada e-mail que saiu. */
  mails: () => Promise<string[]>;
  /** Espera as tarefas em segundo plano (os e-mails). */
  settle: () => Promise<unknown>;
  clinic: (name: string) => { id: string; name: string };
  person: (options?: PersonOptions) => Person;
  join: (
    userId: string,
    clinicId: string,
    role?: Role,
  ) => Record<string, unknown>;
  /** Uma pessoa dona de uma clínica só. */
  owner: (options?: PersonOptions) => Person;
}

export async function createAuthApp(
  env: Record<string, string> = {},
): Promise<AuthApp> {
  Object.assign(process.env, TEST_AUTH_ENV, env);
  const prisma = createFakePrisma();
  const sent: OutgoingEmail[] = [];
  const provider = {
    name: 'fake',
    send: jest.fn((email: OutgoingEmail) => {
      sent.push(email);
      return Promise.resolve(`msg-${sent.length}`);
    }),
  };
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(prisma)
    .overrideProvider(EMAIL_PROVIDER)
    .useValue(provider)
    .overrideProvider(ErrorLogService)
    .useValue({ record: jest.fn() })
    .compile();
  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(),
    { logger: false, rawBody: true },
  );
  configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();

  const clinic = (name: string) => {
    const made = prisma.clinic.put({
      name,
      slug: name.toLowerCase().replaceAll(' ', '-'),
      timezone: 'America/Sao_Paulo',
      brandColor: '#1976D2',
      ...{ onboardingStep: 1, onboardingCompletedAt: null },
    }) as { id: string; name: string };
    prisma.clinicSettings.put({ clinicId: made.id });
    for (const tag of INITIAL_TAGS) {
      prisma.patientTag.put({ clinicId: made.id, name: tag });
    }
    for (const category of INITIAL_CATEGORIES) {
      prisma.serviceCategory.put({ clinicId: made.id, ...category });
    }
    return made;
  };
  const person = (options: PersonOptions = {}) =>
    prisma.user.put({
      name: 'Ana Lima',
      email: `${randomUUID()}@exemplo.com`,
      phone: null,
      theme: 'LIGHT',
      sidebarCollapsed: null,
      teamView: 'CARDS',
      clinicsView: 'CARDS',
      servicesView: 'CARDS',
      patientsView: 'TABLE',
      photoVersion: null,
      passwordChangedAt: null,
      passwordHash: PASSWORD_HASH,
      platformRole: null,
      isActive: true,
      mustChangePassword: false,
      tempPasswordExpiresAt: null,
      ...options,
    }) as Person;
  const join = (userId: string, clinicId: string, role: Role = 'OWNER') =>
    prisma.clinicMember.put({
      userId,
      clinicId,
      role,
      isHolder: role === 'OWNER',
      alsoAttends: false,
      joinedAt: new Date(),
      isActive: true,
    });
  const owner = (options: PersonOptions = {}) => {
    const user = person(options);
    join(user.id, clinic(`Clínica ${user.id.slice(0, 4)}`).id);
    return user;
  };
  const settle = () => new Promise((done) => setTimeout(done, 20));
  const mails = async () => {
    await settle();
    return sent.map(({ to, subject }) => `${to}: ${subject}`);
  };
  return {
    ...{ app },
    prisma,
    provider,
    sent,
    mails,
    settle,
    clinic,
    person,
    join,
    owner,
  };
}

/** Só o relógio é de mentira: os temporizadores continuam andando. */
export function freezeClock(): void {
  jest.useFakeTimers({
    now: new Date('2026-12-22T12:00:00.000Z'),
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
}

export const advance = (ms: number) => jest.setSystemTime(Date.now() + ms);
