import { runAsSystem } from '../../common/context/request-context';
import type { PrismaService } from '../../prisma/prisma.service';

/**
 * De outra conta agora, ou de uma que o trocou há pouco: enquanto o "não fui
 * eu" vale, o e-mail antigo fica guardado para ela.
 */
export async function isEmailTaken(
  prisma: PrismaService,
  email: string,
  /** Quem está pedindo, se já tem conta. */
  userId?: string,
): Promise<boolean> {
  const [user, reserved] = await runAsSystem(() =>
    Promise.all([
      prisma.user.findUnique({ where: { email }, select: { id: true } }),
      prisma.emailChangeRequest.findFirst({
        where: {
          previousEmail: email,
          ...(userId && { userId: { not: userId } }),
          notMeExpiresAt: { gt: new Date() },
        },
        select: { id: true },
      }),
    ]),
  );
  return Boolean(user ?? reserved);
}
