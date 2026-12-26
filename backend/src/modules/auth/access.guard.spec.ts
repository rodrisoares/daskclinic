import { Controller, Get, Post, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { DiscoveryModule, DiscoveryService, Reflector } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import { AppModule } from '../../app.module';
import {
  CLOSED_IN_SUPPORT,
  LoggedIn,
  PlatformOnly,
  Public,
  RequirePermission,
  ROUTE_ACCESS,
  type RouteAccess,
  WorksInReadOnly,
} from '../../common/access/access.decorators';
import { currentRequestContext } from '../../common/context/request-context';
import { PrismaService } from '../../prisma/prisma.service';
import { TEST_AUTH_ENV } from '../../test/api/test-api';
import { Browser, outcome } from '../../test/auth/browser';
import type { AuthSession } from './auth-types';
import { permissionsOf } from '../permissions/permissions';
import type { Situation } from '../subscription/situation';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

const USER = '00000001-0000-4000-8000-000000000000';
const CLINIC = '00000002-0000-4000-8000-000000000000';
const SESSION = '00000003-0000-4000-8000-000000000000';
const context = () => ({ ...currentRequestContext() });

@Controller('fx')
class FixtureController {
  @Get('esquecida')
  forgotten() {
    return context();
  }
  @Get('publica')
  @Public({ identify: true })
  open() {
    return context();
  }
  @Get('anonima')
  @Public()
  anonymous() {
    return context();
  }
  @Get('logada')
  @LoggedIn()
  logged() {
    return context();
  }
  @Post('agenda')
  @RequirePermission('agenda.schedule')
  schedule() {
    return context();
  }
  @Post('vagas')
  @RequirePermission('agenda.schedule')
  @WorksInReadOnly()
  seats() {
    return context();
  }
  @Post('conta')
  @LoggedIn()
  account() {
    return context();
  }
  @Get('metas')
  @RequirePermission('clinic.goals')
  goals() {
    return context();
  }
  @Get('ver-metas')
  @RequirePermission('clinic.goals', 'VIEW')
  seeGoals() {
    return context();
  }
  @Get('plataforma')
  @PlatformOnly('SUPER_ADMIN')
  platform() {
    return context();
  }
}

let app: NestFastifyApplication;
let browser: Browser;
const load = jest.fn<Promise<AuthSession>, []>();

const membership = (role: 'OWNER' | 'RECEPTION' | 'PROFESSIONAL') => ({
  id: CLINIC,
  role,
  isHolder: false,
  alsoAttends: false,
  joinedAt: new Date(),
  lastAccessAt: null,
  clinic: {
    ...{ id: CLINIC, name: 'A', slug: 'a', timezone: 'America/Sao_Paulo' },
    situation: 'ACTIVE' as Situation,
    twoFactorRequirements: [],
    ...{ onboardingStep: 1, onboardingCompletedAt: null },
  },
});
function signedIn(changes: Partial<AuthSession> = {}, role = 'PROFESSIONAL') {
  const active = membership(role as 'PROFESSIONAL');
  load.mockResolvedValue({
    sessionId: SESSION,
    signIn: { method: 'PASSWORD', passwordFailures: 0, codeFailures: 0 },
    openedAt: new Date(),
    reopened: false,
    user: {
      id: USER,
      name: 'Ana',
      email: 'ana@exemplo.com',
      platformRole: null,
      phone: null,
      theme: 'LIGHT' as const,
      sidebarCollapsed: null,
      teamView: 'CARDS' as const,
      clinicsView: 'CARDS' as const,
      servicesView: 'CARDS' as const,
      patientsView: 'TABLE' as const,
      passwordChangedAt: null,
      tempPasswordExpiresAt: null,
      tempPasswordSetBy: null,
      photoVersion: null,
    },
    twoFactorEnabled: false,
    memberships: [active],
    active,
    permissions: permissionsOf(active),
    pending: null,
    blocked: null,
    support: null,
    supportEnded: null,
    ...changes,
  });
}
const staff = (role: 'SUPER_ADMIN' | 'ATTENDANT') => ({
  user: {
    id: USER,
    name: 'Bia',
    email: 'bia@exemplo.com',
    platformRole: role,
    phone: null,
    theme: 'LIGHT' as const,
    sidebarCollapsed: null,
    teamView: 'CARDS' as const,
    clinicsView: 'CARDS' as const,
    servicesView: 'CARDS' as const,
    patientsView: 'TABLE' as const,
    passwordChangedAt: null,
    tempPasswordExpiresAt: null,
    tempPasswordSetBy: null,
    photoVersion: null,
  },
  memberships: [],
  active: null,
  permissions: null,
});

beforeEach(async () => {
  Object.assign(process.env, TEST_AUTH_ENV);
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule, DiscoveryModule],
    controllers: [FixtureController],
  })
    .overrideProvider(PrismaService)
    .useValue({})
    .overrideProvider(SessionService)
    .useValue({ load })
    .compile();
  app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(),
    { logger: false },
  );
  configureApp(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  browser = new Browser(app);
  const tokens = app.get(TokenService, { strict: false });
  browser.jar.set(
    'dc_access',
    tokens.sign('access', { userId: USER, sessionId: SESSION }, 60),
  );
  browser.csrf = tokens.csrfToken(SESSION);
  signedIn();
});
afterEach(async () => {
  await app.close();
});

it('toda rota da API diz quem entra', () => {
  const reflector = new Reflector();
  const missing = app
    .get(DiscoveryService)
    .getControllers()
    .filter(({ metatype }) => metatype && metatype !== FixtureController)
    .flatMap(({ metatype }) => {
      const prototype = (metatype as { prototype: Record<string, unknown> })
        .prototype;
      return Object.getOwnPropertyNames(prototype)
        .map((name) => prototype[name] as () => unknown)
        .filter((handler) => Reflect.hasMetadata(METHOD_METADATA, handler))
        .filter(
          (handler) =>
            !reflector.getAllAndOverride(ROUTE_ACCESS, [
              handler,
              metatype as () => unknown,
            ]),
        )
        .map(
          (handler) =>
            `${RequestMethod[Reflect.getMetadata(METHOD_METADATA, handler) as number]} ${String(Reflect.getMetadata(PATH_METADATA, handler))}`,
        );
    });
  expect(missing).toEqual([]);
});

/** Uma gravação nova da clínica entra aqui, ou ganha o `@ClosedInSupport()`. */
it('no acesso de suporte, só estas gravações abrem com as alterações liberadas', () => {
  const reflector = new Reflector();
  const open = app
    .get(DiscoveryService)
    .getControllers()
    .filter(({ metatype }) => metatype && metatype !== FixtureController)
    .flatMap(({ metatype }) => {
      const type = metatype as { name: string; prototype: object };
      const prototype = type.prototype as Record<string, () => unknown>;
      return Object.getOwnPropertyNames(prototype)
        .filter((name) => {
          const targets = [prototype[name], metatype as () => unknown];
          const method = Reflect.getMetadata(
            METHOD_METADATA,
            prototype[name],
          ) as RequestMethod | undefined;
          return (
            method !== undefined &&
            method !== RequestMethod.GET &&
            reflector.getAllAndOverride<RouteAccess>(ROUTE_ACCESS, targets)
              .kind === 'permission' &&
            !reflector.getAllAndOverride<boolean>(CLOSED_IN_SUPPORT, targets)
          );
        })
        .map((name) => `${type.name}.${name}`);
    });
  expect(open).toEqual([
    'TeamController.invite',
    'TeamController.resend',
    'TeamController.updateInvite',
    'TeamController.cancelInvite',
    'TeamController.update',
    'TeamController.changeRole',
    'TeamController.deactivate',
    'TeamController.reactivate',
    'ClinicSettingsController.updateProfile',
    'ClinicSettingsController.setLogo',
    'ClinicSettingsController.removeLogo',
    'ClinicSettingsController.updateHours',
    'ClinicSettingsController.updateParameters',
    'ServicesController.create',
    'ServicesController.update',
    'ServicesController.updateProtocol',
    'ServicesController.updateVersion',
    'ServicesController.renameCategories',
    'ProfessionalsController.update',
    'ProfessionalsController.setPhoto',
    'ProfessionalsController.removePhoto',
    'MyProfessionalController.update',
    'MyProfessionalController.setPhoto',
    'MyProfessionalController.removePhoto',
    'MyProfessionalController.writeProtocol',
    'MyProfessionalController.checkProtocol',
    'MyProfessionalController.removeProtocol',
    'PatientsController.check',
    'PatientsController.create',
    'PatientsController.update',
    'PatientsController.deactivate',
    'PatientsController.reactivate',
    'PatientsController.createTag',
    'PatientsController.renameTag',
    'PatientsController.removeTag',
  ]);
});

it('uma rota que não diz quem entra não abre', async () => {
  expect(outcome(await browser.get('/fx/esquecida'))).toBe(
    '500 INTERNAL_ERROR',
  );
});

it('grava quem pede no contexto do banco', async () => {
  expect((await browser.get('/fx/logada')).body).toEqual({
    kind: 'request',
    userId: USER,
    clinicId: CLINIC,
  });
});

it('a rota pública identifica quem está logado, sem exigir', async () => {
  expect((await browser.get('/fx/publica')).body.userId).toBe(USER);
  load.mockRejectedValue(new Error('banco fora'));
  expect((await browser.get('/fx/publica')).body).toEqual({ kind: 'request' });
  browser.jar.clear();
  expect((await browser.get('/fx/publica')).body).toEqual({ kind: 'request' });
});

it('a rota pública simples nem vai ao banco', async () => {
  load.mockClear();
  expect((await browser.get('/fx/anonima')).body).toEqual({ kind: 'request' });
  expect(load).not.toHaveBeenCalled();
});

it('a permissão exige poder agir; só ver precisa ser dito na rota', async () => {
  const all = async () =>
    [
      await browser.post('/fx/agenda'),
      await browser.get('/fx/metas'),
      await browser.get('/fx/ver-metas'),
    ].map(outcome);

  expect(await all()).toEqual(['201', '403 FORBIDDEN', '200']);
  signedIn({}, 'OWNER');
  expect(await all()).toEqual(['201', '200', '200']);
  signedIn({}, 'RECEPTION');
  expect(await all()).toEqual(['201', '403 FORBIDDEN', '403 FORBIDDEN']);
});

it('a equipe da plataforma não entra nas rotas das clínicas, nem o contrário', async () => {
  expect(outcome(await browser.get('/fx/plataforma'))).toBe('403 FORBIDDEN');
  signedIn(staff('ATTENDANT'));
  expect(outcome(await browser.get('/fx/plataforma'))).toBe('403 FORBIDDEN');
  signedIn(staff('SUPER_ADMIN'));
  expect((await browser.get('/fx/plataforma')).body).toEqual({
    kind: 'request',
    userId: USER,
    platformRole: 'SUPER_ADMIN',
  });
  expect(outcome(await browser.get('/fx/ver-metas'))).toBe('403 FORBIDDEN');
});

it.each([
  ['CHANGE_PASSWORD', '403 PASSWORD_CHANGE_REQUIRED'],
  ['SETUP_TWO_FACTOR', '403 TWO_FACTOR_SETUP_REQUIRED'],
  ['CLINIC_BLOCKED', '403 CLINIC_BLOCKED'],
  ['ACCEPT_LEGAL', '403 LEGAL_ACCEPTANCE_REQUIRED'],
] as const)('com %s, o banco também nega', async (pending, expected) => {
  signedIn({ ...staff('SUPER_ADMIN'), pending });
  expect(outcome(await browser.get('/fx/plataforma'))).toBe(expected);
  expect((await browser.get('/fx/publica')).body).toEqual({
    kind: 'request',
    userId: USER,
  });
});

it('sem clínica escolhida, só as rotas da conta', async () => {
  signedIn({ active: null, permissions: null, pending: 'CHOOSE_CLINIC' });
  expect(outcome(await browser.get('/fx/logada'))).toBe('200');
  expect(outcome(await browser.get('/fx/ver-metas'))).toBe(
    '403 CLINIC_REQUIRED',
  );
});

it.each([
  ['READ_ONLY', '403 CLINIC_READ_ONLY'],
  ['CANCELED', '403 CLINIC_READ_ONLY'],
  ['TRIAL', '201'],
  ['PAST_DUE', '201'],
] as const)('em %s, alterar a clínica dá %s', async (situation, expected) => {
  const active = membership('OWNER');
  active.clinic.situation = situation;
  signedIn({ active }, 'OWNER');

  expect(outcome(await browser.post('/fx/agenda'))).toBe(expected);
  // Ver, a conta da pessoa e o que foi liberado continuam.
  expect(outcome(await browser.get('/fx/metas'))).toBe('200');
  expect(outcome(await browser.post('/fx/conta'))).toBe('201');
  expect(outcome(await browser.post('/fx/vagas'))).toBe('201');
});
