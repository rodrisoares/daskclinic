import { Injectable } from '@nestjs/common';
import { type PendingSignup, Prisma } from '@prisma/client';
import { randomBytes, randomUUID } from 'node:crypto';
import {
  runAsSystem,
  runAsUser,
} from '../../../common/context/request-context';
import { safeEqual, sha256 } from '../../../common/crypto/sha256';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { DEFAULT_TIME_ZONE } from '../../../common/utils/zoned-time';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import { LegalService } from '../../legal/legal.service';
import { createInitialSettings } from '../../clinic-settings/initial-settings';
import { PricesService, type PricesView } from '../../prices/prices.service';
import { syncAgendaProfile } from '../../professionals/agenda-profile';
import { FixedWindowCounter } from '../../rate-limit/fixed-window';
import type { SessionTokens } from '../auth-cookies';
import { captchaMissing, invalidPassword } from '../auth-messages';
import type { ClientInfo } from '../auth-types';
import {
  CODE_MAX_ATTEMPTS,
  CODE_TTL_MS,
  codeExpired,
  codeWrong,
  hashCode,
  newCode,
} from '../email-code';
import { isEmailTaken } from '../email-in-use';
import { PasswordHasher } from '../password-hasher';
import { SecurityNotifier } from '../security-notifier';
import { SendLimiter } from '../send-limiter';
import { SessionService } from '../session.service';
import { TurnstileService } from '../turnstile.service';
import { freeSlug, slugOf } from './clinic-slug';
import { NewClinicNotifier } from './new-clinic-notifier';
import { isDisposableEmail } from './disposable-email';
import type { StartSignupDto } from './signup.dto';
import { accountExistsEmail, signupCodeEmail } from './signup-emails';
import { trialEnd } from './trial';

export const LINK_TTL_MS = 24 * 60 * 60_000;
/** O primeiro código e 3 reenvios por hora, somando os cadastros do e-mail. */
export const MAX_SENDS_PER_HOUR = 4;
/** A partir do 3º cadastro da mesma rede em 1 hora, a verificação de robô. */
export const FREE_SIGNUPS_PER_HOUR = 2;
const HOUR_MS = 60 * 60_000;
const SCOPE = 'signup';
/** Dois cadastros com o mesmo nome podem escolher juntos o mesmo endereço. */
const SLUG_ATTEMPTS = 5;

/** O que a tela do cadastro precisa antes de começar. */
export interface SignupOptions {
  prices: PricesView;
  /** As versões em vigor, que a pessoa aceita ao se cadastrar. */
  legalVersionIds: string[];
  captchaRequired: boolean;
}

/** Um cadastro à espera do código. Igual para um e-mail que já tem conta. */
export interface SignupView {
  ticket: string;
  email: string;
  /** Com 0, este código não vale mais: falta pedir outro. */
  attemptsLeft: number;
  resendInSeconds: number;
  /** Quantos códigos ainda cabem nesta hora. */
  sendsLeft: number;
}

export interface OpenedClinic {
  userId: string;
  sessionId: string;
  tokens: SessionTokens;
  trialEndsAt: Date;
}

/**
 * O cadastro de uma clínica pelo site. Nada existe até a confirmação do e-mail,
 * que cria a conta, a clínica e o teste de uma vez. As respostas não dizem se o
 * e-mail já tem conta: quem fica sabendo é quem o lê.
 */
@Injectable()
export class SignupService {
  private readonly limiter = new SendLimiter(MAX_SENDS_PER_HOUR);
  private readonly byNetwork = new FixedWindowCounter();

  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly prices: PricesService,
    private readonly legal: LegalService,
    private readonly turnstile: TurnstileService,
    private readonly notifier: SecurityNotifier,
    private readonly sessions: SessionService,
    private readonly audit: AuditService,
    private readonly newClinics: NewClinicNotifier,
  ) {}

  async options({ network }: ClientInfo): Promise<SignupOptions> {
    const [prices, versions] = await Promise.all([
      this.prices.current(),
      this.legal.inForce(),
    ]);
    return {
      prices,
      legalVersionIds: versions.map(({ id }) => id),
      captchaRequired: this.needsCaptcha(network),
    };
  }

  async start(
    input: Omit<StartSignupDto, 'captchaToken'>,
    captchaToken: string | undefined,
    client: ClientInfo,
  ): Promise<SignupView> {
    const { email } = input;
    if (isDisposableEmail(email)) {
      throw new DomainException({
        code: ErrorCode.EMAIL_DISPOSABLE,
        message:
          'Este e-mail é temporário. Use um e-mail que você acessa sempre.',
      });
    }
    await this.checkCaptcha(captchaToken, client.network);
    await this.legal.assertInForce(input.acceptedVersionIds);
    const fullFor = this.limiter.fullFor(email);
    if (fullFor !== null) {
      throw new DomainException({
        code: ErrorCode.SIGNUP_EMAIL_LIMITED,
        message: 'Este e-mail já recebeu vários códigos na última hora.',
        details: { retryInSeconds: fullFor },
      });
    }
    this.limiter.count(email);
    this.byNetwork.hit(client.network, HOUR_MS, Date.now());

    // Os dois caminhos fazem o mesmo trabalho: a demora não diz quem tem conta.
    const { password, ...rest } = input;
    const passwordHash = await this.hasher.hash(password);
    const emailTaken = await isEmailTaken(this.prisma, email);
    await this.prisma.pendingSignup.deleteMany({
      where: { linkExpiresAt: { lte: new Date() } },
    });
    const id = randomUUID();
    const { code, linkToken, data } = newSecrets(id);
    const row = await this.prisma.pendingSignup.create({
      data: {
        ...rest,
        ...data,
        id,
        emailTaken,
        passwordHash,
        ip: client.ip.slice(0, 64),
        userAgent: client.userAgent.slice(0, 400),
      },
    });
    this.sendCode(row, code, linkToken);
    return this.view(row);
  }

  async status(ticket: string): Promise<SignupView> {
    return this.view(await this.find({ id: ticket }));
  }

  /** Outro código e outro link. Os anteriores deixam de valer. */
  async resend(ticket: string): Promise<SignupView> {
    const row = await this.find({ id: ticket });
    const retryInSeconds = this.limiter.waitFor(row.email);
    if (retryInSeconds > 0) {
      throw new DomainException({
        code: ErrorCode.RATE_LIMITED,
        message:
          this.limiter.fullFor(row.email) === null
            ? 'Espere um pouco para pedir outro código.'
            : 'Você já pediu 3 códigos novos na última hora. Espere para pedir outro.',
        details: { retryInSeconds },
      });
    }
    this.limiter.count(row.email);
    const { code, linkToken, data } = newSecrets(row.id);
    const { count } = await this.prisma.pendingSignup.updateMany({
      where: { id: row.id },
      data,
    });
    if (count === 0) throw signupMissing();
    this.sendCode(row, code, linkToken);
    return this.view({ ...row, ...data });
  }

  /** Pelo código, digitado na tela em que o cadastro foi feito. */
  async confirmByCode(
    ticket: string,
    code: string,
    client: ClientInfo,
  ): Promise<OpenedClinic> {
    const row = await this.find({ id: ticket });
    if (row.codeExpiresAt.getTime() <= Date.now()) throw codeExpired();
    if (row.codeAttempts >= CODE_MAX_ATTEMPTS) {
      throw codeExpired({ attemptsLeft: 0 });
    }
    // Conta antes de conferir: pedidos juntos não ganham chances.
    const codeAttempts = row.codeAttempts + 1;
    const { count } = await this.prisma.pendingSignup.updateMany({
      where: {
        id: row.id,
        codeHash: row.codeHash,
        codeAttempts: row.codeAttempts,
      },
      data: { codeAttempts },
    });
    const isRight = safeEqual(hashCode(SCOPE, row.id, code), row.codeHash);
    if (count === 0 || !isRight || row.emailTaken) {
      throw codeWrong(CODE_MAX_ATTEMPTS - codeAttempts);
    }
    return this.create(row, client);
  }

  /** De quem é o link, para a tela dizer qual senha pede. */
  async linkPreview(
    token: string,
  ): Promise<{ email: string; clinicName: string }> {
    const { email, clinicName } = await this.find({
      linkTokenHash: sha256(token),
    });
    return { email, clinicName };
  }

  /**
   * Pelo link do e-mail, com a senha do cadastro. O link prova a caixa de
   * e-mail, e a senha, quem fez o cadastro: sem ela, quem usasse o e-mail de
   * outra pessoa ficaria com a conta quando ela clicasse.
   */
  async confirmByLink(
    token: string,
    password: string,
    client: ClientInfo,
  ): Promise<OpenedClinic> {
    const row = await this.find({ linkTokenHash: sha256(token) });
    if (!(await this.hasher.matches(password, row.passwordHash))) {
      throw invalidPassword();
    }
    return this.create(row, client);
  }

  /** A conta, a clínica, o teste e os aceites: ou tudo, ou nada. */
  private async create(
    row: PendingSignup,
    client: ClientInfo,
  ): Promise<OpenedClinic> {
    const [prices, versions] = await Promise.all([
      this.prices.current(),
      this.legal.versions(row.acceptedVersionIds),
    ]);
    const ids = { user: randomUUID(), clinic: randomUUID() };
    const memberId = randomUUID();
    const now = new Date();
    const trialEndsAt = trialEnd(now, DEFAULT_TIME_ZONE);
    const signedUp = { ip: row.ip ?? '', userAgent: row.userAgent ?? '' };

    const save = async (tx: Prisma.TransactionClient, slug: string) => {
      // Dois cadastros do mesmo e-mail, confirmados juntos, passam um por vez.
      await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${row.email}, 0))::text`;
      // Quem apaga a linha é quem cria: dois cliques criam uma clínica só.
      const { count } = await tx.pendingSignup.deleteMany({
        where: { id: row.id },
      });
      if (count === 0) throw signupMissing();
      await tx.user.create({
        data: {
          id: ids.user,
          name: row.name,
          email: row.email,
          passwordHash: row.passwordHash,
          passwordChangedAt: row.createdAt,
          emailVerifiedAt: now,
        },
        select: { id: true },
      });
      // Só o sistema cria uma clínica. Vale só nesta transação.
      await tx.$queryRaw`SELECT set_config('app.platform_role', 'SYSTEM', true)`;
      await tx.clinic.create({
        data: {
          id: ids.clinic,
          name: row.clinicName,
          slug,
          timezone: DEFAULT_TIME_ZONE,
        },
        select: { id: true },
      });
      await tx.clinicMember.create({
        data: {
          id: memberId,
          clinicId: ids.clinic,
          userId: ids.user,
          role: 'OWNER',
          isHolder: true,
          joinedAt: now,
          lastAccessAt: now,
        },
        select: { id: true },
      });
      await tx.subscription.create({
        data: {
          clinicId: ids.clinic,
          status: 'TRIAL',
          priceTableId: prices.id,
          seats: row.seats,
          trialStartedAt: now,
          trialEndsAt,
        },
        select: { id: true },
      });
      await createInitialSettings(tx, ids.clinic);
      await syncAgendaProfile(tx, ids.clinic, { id: memberId });
      // Outros cadastros à espera com este e-mail não valem mais.
      await tx.pendingSignup.deleteMany({ where: { email: row.email } });
      // Antes da auditoria, que devolve o papel de quem pede na transação.
      // O aceite foi no cadastro: valem a hora e o endereço de lá.
      await this.legal.recordEntry(
        tx,
        { userId: ids.user, clinicId: ids.clinic },
        versions,
        signedUp,
        row.createdAt,
      );
      await this.audit.record(
        tx,
        { clinicIds: [ids.clinic], platform: true },
        {
          action: 'clinic.created',
          actorId: ids.user,
          entity: { type: 'Clinic', id: ids.clinic },
          details: {
            seats: row.seats,
            trialEndsAt: trialEndsAt.toISOString(),
          },
          client,
        },
      );
    };

    for (let attempt = 1; ; attempt += 1) {
      // O e-mail pode ter virado de outra conta depois do cadastro.
      if (await isEmailTaken(this.prisma, row.email)) throw signupMissing();
      const slug = await this.pickSlug(row.clinicName);
      try {
        await runAsUser(ids.user, () =>
          this.prisma.$transaction((tx) => save(tx, slug)),
        );
        break;
      } catch (err: unknown) {
        // O endereço ou o e-mail foi usado neste instante: confere de novo.
        if (!isUniqueViolation(err) || attempt === SLUG_ATTEMPTS) throw err;
      }
    }

    this.newClinics.tell({
      id: ids.clinic,
      name: row.clinicName,
      timezone: DEFAULT_TIME_ZONE,
      trialEndsAt,
    });
    const { sessionId, tokens } = await this.sessions.open(
      {
        id: ids.user,
        platformRole: null,
        memberships: [{ clinic: { id: ids.clinic } }],
      },
      { method: 'PASSWORD', passwordFailures: 0, codeFailures: 0 },
      false,
      client,
    );
    return { userId: ids.user, sessionId, tokens, trialEndsAt };
  }

  /** Um endereço livre. Outra clínica ainda pode pegá-lo antes de gravar. */
  async pickSlug(clinicName: string): Promise<string> {
    const base = slugOf(clinicName);
    const taken = await runAsSystem(async () => {
      const used = await this.prisma.clinic.findMany({
        where: { slug: { startsWith: base } },
        select: { slug: true },
      });
      // O nome que uma clínica acabou de largar ainda é dela.
      const reserved = await this.prisma.clinicSlugChange.findMany({
        where: {
          fromSlug: { startsWith: base },
          reservedUntil: { gt: new Date() },
        },
        select: { fromSlug: true },
      });
      return [
        ...used.map(({ slug }) => slug),
        ...reserved.map(({ fromSlug }) => fromSlug),
      ];
    });
    return freeSlug(base, new Set(taken));
  }

  /** Um cadastro que ainda pode ser confirmado. */
  private async find(
    where: { id: string } | { linkTokenHash: string },
  ): Promise<PendingSignup> {
    const row = await this.prisma.pendingSignup.findUnique({ where });
    if (!row || row.linkExpiresAt.getTime() <= Date.now()) {
      throw signupMissing();
    }
    return row;
  }

  private sendCode(row: PendingSignup, code: string, linkToken: string): void {
    this.notifier.send(
      row.emailTaken
        ? accountExistsEmail(row.email)
        : signupCodeEmail(row.email, row.clinicName, code, linkToken),
    );
  }

  private needsCaptcha(network: string): boolean {
    const count = this.byNetwork.peek(network, Date.now())?.count ?? 0;
    return this.turnstile.enabled && count >= FREE_SIGNUPS_PER_HOUR;
  }

  private async checkCaptcha(
    token: string | undefined,
    network: string,
  ): Promise<void> {
    if (!this.needsCaptcha(network)) return;
    if (token && (await this.turnstile.verify(token, network))) return;
    throw captchaMissing(token !== undefined);
  }

  private view(row: PendingSignup): SignupView {
    const isExpired = row.codeExpiresAt.getTime() <= Date.now();
    return {
      ticket: row.id,
      email: row.email,
      attemptsLeft: isExpired ? 0 : CODE_MAX_ATTEMPTS - row.codeAttempts,
      resendInSeconds: this.limiter.waitFor(row.email),
      sendsLeft: this.limiter.left(row.email),
    };
  }
}

/** O código e o link de um envio, e o que o banco guarda deles. */
function newSecrets(id: string) {
  const code = newCode();
  const linkToken = randomBytes(32).toString('base64url');
  const now = Date.now();
  return {
    code,
    linkToken,
    data: {
      codeHash: hashCode(SCOPE, id, code),
      codeAttempts: 0,
      codeExpiresAt: new Date(now + CODE_TTL_MS),
      linkTokenHash: sha256(linkToken),
      linkExpiresAt: new Date(now + LINK_TTL_MS),
    },
  };
}

const signupMissing = () =>
  new DomainException({
    code: ErrorCode.SIGNUP_MISSING,
    message: 'Este cadastro não está mais aberto.',
  });

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';
