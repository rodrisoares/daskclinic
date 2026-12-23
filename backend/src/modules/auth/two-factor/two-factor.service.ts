import { Injectable } from '@nestjs/common';
import type { Prisma, UserTwoFactor } from '@prisma/client';
import { toDataURL } from 'qrcode';
import { runAsUser } from '../../../common/context/request-context';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { joinNames, theClinic } from '../../../common/utils/clinic-text';
import { PrismaService } from '../../../prisma/prisma.service';
import type { AuditAction } from '../../audit/audit-actions';
import { type AuditedPerson, AuditService } from '../../audit/audit.service';
import { invalidPassword } from '../auth-messages';
import {
  accountPerson,
  type AuthSession,
  type ClientInfo,
  twoFactorRequiredSince,
} from '../auth-types';
import { ConfirmationService } from '../confirmation.service';
import { PasswordHasher } from '../password-hasher';
import { SecurityNotifier } from '../security-notifier';
import {
  generateRecoveryCodes,
  hashRecoveryCode,
  looksLikeRecoveryCode,
} from './recovery-codes';
import {
  formatSecretForDisplay,
  generateTotpSecret,
  matchTotp,
  totpUri,
} from './totp';
import { openTotpSecret, sealTotpSecret } from './totp-secret';

export interface TwoFactorStatus {
  enabled: boolean;
  enabledAt: Date | null;
  recoveryCodesLeft: number;
  recoveryCodesGeneratedAt: Date | null;
}

export interface TwoFactorSetup {
  /** A chave em grupos de 4, para digitar no aplicativo. */
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
}

/** O que confirma quem é, dentro do sistema. */
export interface TwoFactorProof {
  password: string;
  code: string;
}

export type CodeKind = 'app' | 'recovery';

export const codeInvalid = (details?: { attemptsLeft: number }) =>
  new DomainException({
    code: ErrorCode.TWO_FACTOR_CODE_INVALID,
    message: 'Código incorreto. Confira e tente de novo.',
    details,
  });
const setupMissing = () =>
  new DomainException({
    code: ErrorCode.TWO_FACTOR_SETUP_MISSING,
    message:
      'Esta configuração foi refeita em outra aba. Comece de novo por aqui.',
  });
const alreadyEnabled = () =>
  new DomainException({
    code: ErrorCode.TWO_FACTOR_ALREADY_ENABLED,
    message: 'A verificação em duas etapas já está ativada.',
  });
const notEnabled = () =>
  new DomainException({
    code: ErrorCode.TWO_FACTOR_NOT_ENABLED,
    message: 'A verificação em duas etapas não está ativada.',
  });

const twoFactorMandatoryText = (clinics: string[]) =>
  clinics.length === 1
    ? `${theClinic(clinics[0])} exige a verificação em duas etapas. Enquanto exigir, não dá para desligar.`
    : `${joinNames(clinics)} exigem a verificação em duas etapas. Enquanto exigirem, não dá para desligar.`;

/** A verificação em duas etapas da própria conta. */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
    private readonly audit: AuditService,
  ) {}

  async status(userId: string): Promise<TwoFactorStatus> {
    const row = await this.find(userId);
    if (!row?.enabledAt) {
      return {
        enabled: false,
        enabledAt: null,
        recoveryCodesLeft: 0,
        recoveryCodesGeneratedAt: null,
      };
    }
    return {
      enabled: true,
      enabledAt: row.enabledAt,
      recoveryCodesLeft: row.recoveryCodeHashes.length,
      recoveryCodesGeneratedAt: row.recoveryCodesGeneratedAt,
    };
  }

  /**
   * Começa a ativação com um segredo novo, que ainda não vale. Pede a senha:
   * numa sessão alheia, ligar o 2FA trancaria a pessoa do lado de fora. Quem é
   * obrigado a configurar logo depois do login acabou de digitá-la, e não a
   * repete. Ao abrir a página de novo, sim.
   */
  async startSetup(
    auth: AuthSession,
    password: string | undefined,
    client: ClientInfo,
  ): Promise<TwoFactorSetup> {
    const userId = auth.user.id;
    if (auth.twoFactorEnabled) throw alreadyEnabled();
    if (auth.pending !== 'SETUP_TWO_FACTOR' || auth.reopened) {
      // Sem a senha não é uma tentativa: é a tela que ainda não a pediu.
      if (!password) throw invalidPassword();
      await this.confirmation.confirmPassword(auth, password, client);
    }

    const secret = generateTotpSecret();
    const secretEncrypted = sealTotpSecret(userId, secret);
    await runAsUser(userId, () =>
      this.prisma.$transaction([
        this.prisma.userTwoFactor.createMany({
          data: [{ userId, secretEncrypted }],
          skipDuplicates: true,
        }),
        // O filtro não deixa trocar o segredo de quem ativou agora em outra aba.
        this.prisma.userTwoFactor.updateMany({
          where: { userId, enabledAt: null },
          data: { secretEncrypted },
        }),
      ]),
    );
    const otpauthUrl = totpUri(secret, auth.user.email);
    return {
      secret: formatSecretForDisplay(secret),
      otpauthUrl,
      qrCodeDataUrl: await toDataURL(otpauthUrl, { margin: 1, width: 224 }),
    };
  }

  /** O primeiro código prova que o aplicativo guardou o segredo. */
  async enable(
    auth: AuthSession,
    code: string,
    client: ClientInfo,
  ): Promise<{ recoveryCodes: string[] }> {
    const userId = auth.user.id;
    const row = await this.find(userId);
    if (!row) throw setupMissing();
    if (row.enabledAt) throw alreadyEnabled();
    const step = matchTotp(this.secretOf(row), compact(code));
    if (step === null) throw codeInvalid();

    const recoveryCodes = generateRecoveryCodes();
    const now = new Date();
    await this.change(
      auth,
      client,
      'account.two_factor_enabled',
      async (tx) => {
        const { count } = await tx.userTwoFactor.updateMany({
          where: {
            userId,
            enabledAt: null,
            secretEncrypted: row.secretEncrypted,
          },
          data: {
            enabledAt: now,
            lastUsedStep: step,
            recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
            recoveryCodesGeneratedAt: now,
          },
        });
        if (count === 0) throw setupMissing();
      },
    );
    this.notifier.notify('two-factor-enabled', accountPerson(auth), client);
    return { recoveryCodes };
  }

  /**
   * Desliga com a senha e um código. A equipe da plataforma não pode desligar,
   * nem quem é de um papel que alguma das suas clínicas exige.
   */
  async disable(
    auth: AuthSession,
    proof: TwoFactorProof,
    client: ClientInfo,
  ): Promise<void> {
    if (auth.user.platformRole) {
      throw new DomainException({
        code: ErrorCode.TWO_FACTOR_MANDATORY,
        message:
          'A verificação em duas etapas é obrigatória para a equipe da plataforma.',
      });
    }
    const requiring = auth.memberships
      .filter(twoFactorRequiredSince)
      .map(({ clinic }) => clinic.name);
    if (requiring.length > 0) {
      throw new DomainException({
        code: ErrorCode.TWO_FACTOR_MANDATORY,
        message: twoFactorMandatoryText(requiring),
      });
    }
    await this.confirmIdentity(auth, proof, client);
    await this.change(
      auth,
      client,
      'account.two_factor_disabled',
      async (tx) => {
        const { count } = await tx.userTwoFactor.deleteMany({
          where: { userId: auth.user.id },
        });
        if (count === 0) throw notEnabled();
      },
    );
    this.notifier.notify('two-factor-disabled', accountPerson(auth), client);
  }

  /** Dez códigos de recuperação novos. Os anteriores deixam de valer. */
  async regenerateRecoveryCodes(
    auth: AuthSession,
    proof: TwoFactorProof,
    client: ClientInfo,
  ): Promise<{ recoveryCodes: string[] }> {
    await this.confirmIdentity(auth, proof, client);
    const recoveryCodes = generateRecoveryCodes();
    await this.change(
      auth,
      client,
      'account.recovery_codes_renewed',
      async (tx) => {
        const { count } = await tx.userTwoFactor.updateMany({
          where: { userId: auth.user.id, enabledAt: { not: null } },
          data: {
            recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
            recoveryCodesGeneratedAt: new Date(),
          },
        });
        if (count === 0) throw notEnabled();
      },
    );
    this.notifier.notify(
      'two-factor-recovery-codes',
      accountPerson(auth),
      client,
    );
    return { recoveryCodes };
  }

  /**
   * Confere e gasta um código, do aplicativo ou de recuperação. Quem grava
   * primeiro leva: o mesmo código, em dois pedidos juntos, vale um só.
   */
  async consumeCode(
    person: AuditedPerson,
    code: string,
    client: ClientInfo,
  ): Promise<CodeKind | null> {
    const userId = person.id;
    const row = await this.find(userId);
    if (!row?.enabledAt) return null;

    const step = matchTotp(this.secretOf(row), compact(code));
    if (step !== null) {
      const { count } = await runAsUser(userId, () =>
        this.prisma.userTwoFactor.updateMany({
          where: {
            userId,
            enabledAt: { not: null },
            OR: [{ lastUsedStep: null }, { lastUsedStep: { lt: step } }],
          },
          data: { lastUsedStep: step },
        }),
      );
      return count === 1 ? 'app' : null;
    }
    if (!looksLikeRecoveryCode(code)) return null;
    const hash = hashRecoveryCode(code);
    const used = await runAsUser(userId, () =>
      this.prisma.$transaction(async (tx) => {
        const count = await tx.$executeRaw`
          UPDATE "UserTwoFactor"
             SET "recoveryCodeHashes" = array_remove("recoveryCodeHashes", ${hash}),
                 "updatedAt" = now()
           WHERE "userId" = ${userId} AND ${hash} = ANY("recoveryCodeHashes")`;
        if (count === 1) {
          await this.audit.recordAccount(tx, person, {
            action: 'account.recovery_code_used',
            by: 'person',
            client,
          });
        }
        return count === 1;
      }),
    );
    return used ? 'recovery' : null;
  }

  /** Muda o 2FA da pessoa e registra, tudo junto. */
  private change(
    auth: AuthSession,
    client: ClientInfo,
    action: AuditAction,
    apply: (tx: Prisma.TransactionClient) => Promise<void>,
  ): Promise<void> {
    return runAsUser(auth.user.id, () =>
      this.prisma.$transaction(async (tx) => {
        await apply(tx);
        await this.audit.recordAccount(tx, accountPerson(auth), {
          action,
          by: 'person',
          client,
        });
      }),
    );
  }

  /**
   * A senha e um código, numa confirmação só: acertar a senha não zera a
   * contagem de quem está chutando o código.
   */
  private async confirmIdentity(
    auth: AuthSession,
    { password, code }: TwoFactorProof,
    client: ClientInfo,
  ): Promise<void> {
    if (!auth.twoFactorEnabled) throw notEnabled();
    const passwordHash = await this.passwordHashOf(auth.user.id);
    let refused: () => Error = invalidPassword;
    await this.confirmation.confirm(
      auth,
      client,
      async () => {
        if (!(await this.hasher.matches(password, passwordHash))) return null;
        refused = codeInvalid;
        return this.consumeCode(accountPerson(auth), code, client);
      },
      () => refused(),
    );
  }

  private async passwordHashOf(userId: string): Promise<string> {
    const { passwordHash } = await runAsUser(userId, () =>
      this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: { passwordHash: true },
      }),
    );
    return passwordHash;
  }

  private find(userId: string): Promise<UserTwoFactor | null> {
    return runAsUser(userId, () =>
      this.prisma.userTwoFactor.findUnique({ where: { userId } }),
    );
  }

  private secretOf(row: UserTwoFactor): string {
    return openTotpSecret(row.userId, row.secretEncrypted);
  }
}

const compact = (code: string) => code.replace(/\s/g, '');
