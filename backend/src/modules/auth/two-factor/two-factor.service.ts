import { Injectable } from '@nestjs/common';
import type { UserTwoFactor } from '@prisma/client';
import { toDataURL } from 'qrcode';
import { runAsUser } from '../../../common/context/request-context';
import { openSecret, sealSecret } from '../../../common/crypto/secret-box';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { authConfig } from '../../../config/auth-config';
import { PrismaService } from '../../../prisma/prisma.service';
import { invalidPassword } from '../auth-messages';
import type { AuthSession, ClientInfo } from '../auth-types';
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

export type CodeKind = 'app' | 'recovery';

const secretContext = (userId: string) => `two-factor:${userId}`;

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

/** A verificação em duas etapas da própria conta. */
@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly hasher: PasswordHasher,
    private readonly confirmation: ConfirmationService,
    private readonly notifier: SecurityNotifier,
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
   * obrigado a configurar acabou de digitá-la no login, e não a repete.
   */
  async startSetup(
    auth: AuthSession,
    password: string | undefined,
    client: ClientInfo,
  ): Promise<TwoFactorSetup> {
    const userId = auth.user.id;
    if (auth.twoFactorEnabled) throw alreadyEnabled();
    if (auth.pending !== 'SETUP_TWO_FACTOR') {
      const user = await runAsUser(userId, () =>
        this.prisma.user.findUniqueOrThrow({
          where: { id: userId },
          select: { passwordHash: true },
        }),
      );
      await this.confirmation.confirm(
        auth,
        client,
        () => this.hasher.matches(password ?? '', user.passwordHash),
        invalidPassword,
      );
    }

    const secret = generateTotpSecret();
    const secretEncrypted = sealSecret(
      secret,
      authConfig().twoFactorKey,
      secretContext(userId),
    );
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
    const { count } = await runAsUser(userId, () =>
      this.prisma.userTwoFactor.updateMany({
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
      }),
    );
    if (count === 0) throw setupMissing();
    this.notifier.notify('two-factor-enabled', auth.user.email, client);
    return { recoveryCodes };
  }

  /** Desliga com um código. A equipe da plataforma não pode desligar. */
  async disable(
    auth: AuthSession,
    code: string,
    client: ClientInfo,
  ): Promise<void> {
    if (auth.user.platformRole) {
      throw new DomainException({
        code: ErrorCode.TWO_FACTOR_MANDATORY,
        message:
          'A verificação em duas etapas é obrigatória para a equipe da plataforma.',
      });
    }
    await this.confirmCode(auth, code, client);
    await runAsUser(auth.user.id, () =>
      this.prisma.userTwoFactor.deleteMany({
        where: { userId: auth.user.id },
      }),
    );
    this.notifier.notify('two-factor-disabled', auth.user.email, client);
  }

  /** Dez códigos de recuperação novos. Os anteriores deixam de valer. */
  async regenerateRecoveryCodes(
    auth: AuthSession,
    code: string,
    client: ClientInfo,
  ): Promise<{ recoveryCodes: string[] }> {
    await this.confirmCode(auth, code, client);
    const recoveryCodes = generateRecoveryCodes();
    const { count } = await runAsUser(auth.user.id, () =>
      this.prisma.userTwoFactor.updateMany({
        where: { userId: auth.user.id, enabledAt: { not: null } },
        data: {
          recoveryCodeHashes: recoveryCodes.map(hashRecoveryCode),
          recoveryCodesGeneratedAt: new Date(),
        },
      }),
    );
    if (count === 0) throw notEnabled();
    this.notifier.notify('two-factor-recovery-codes', auth.user.email, client);
    return { recoveryCodes };
  }

  /**
   * Confere e gasta um código, do aplicativo ou de recuperação. Quem grava
   * primeiro leva: o mesmo código, em dois pedidos juntos, vale um só.
   */
  async consumeCode(userId: string, code: string): Promise<CodeKind | null> {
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
    const used = await runAsUser(
      userId,
      () => this.prisma.$executeRaw`
        UPDATE "UserTwoFactor"
           SET "recoveryCodeHashes" = array_remove("recoveryCodeHashes", ${hash}),
               "updatedAt" = now()
         WHERE "userId" = ${userId} AND ${hash} = ANY("recoveryCodeHashes")`,
    );
    return used === 1 ? 'recovery' : null;
  }

  private async confirmCode(
    auth: AuthSession,
    code: string,
    client: ClientInfo,
  ): Promise<void> {
    if (!auth.twoFactorEnabled) throw notEnabled();
    await this.confirmation.confirm(
      auth,
      client,
      () => this.consumeCode(auth.user.id, code),
      codeInvalid,
    );
  }

  private find(userId: string): Promise<UserTwoFactor | null> {
    return runAsUser(userId, () =>
      this.prisma.userTwoFactor.findUnique({ where: { userId } }),
    );
  }

  private secretOf(row: UserTwoFactor): string {
    return openSecret(
      row.secretEncrypted,
      authConfig().twoFactorKey,
      secretContext(row.userId),
    );
  }
}

const compact = (code: string) => code.replace(/\s/g, '');
