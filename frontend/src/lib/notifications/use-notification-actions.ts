import { useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { useNotify } from '@/hooks/use-notify';
import { CLOSED_TEXT } from '@/lib/support/support-texts';
import { useIsSupport } from '@/lib/support/use-support';
import { NOTIFICATIONS_KEY, notificationsApi } from './notifications-api';
import type { ChangeResult } from './notifications-api';

/** O texto certo para um ou para vários. */
export const countText = (count: number, one: string, many: string): string =>
  count === 1 ? one : `${count} ${many}`;

const leftOut = (fixed: number, action: 'adiado' | 'removido') => {
  if (fixed === 0) return '';
  return fixed === 1
    ? ` 1 aviso fixo ficou de fora: ele não pode ser ${action}.`
    : ` ${fixed} avisos fixos ficaram de fora: eles não podem ser ${action}s.`;
};

/** As ações do sino e da central. As que mudam a lista têm "Desfazer". */
export function useNotificationActions() {
  const client = useQueryClient();
  const notify = useNotify();
  const isSupport = useIsSupport();

  return useMemo(() => {
    const refresh = () =>
      client.invalidateQueries({ queryKey: NOTIFICATIONS_KEY });

    /** Faz, busca de novo e avisa. Diz se deu certo. */
    const run = async (
      request: () => Promise<ChangeResult>,
      message?: (result: ChangeResult) => string,
    ): Promise<boolean> => {
      // Os avisos são da pessoa vista: o suporte só os lê.
      if (isSupport) {
        notify.info(CLOSED_TEXT);
        return false;
      }
      try {
        const result = await request();
        // Outra aba pode ter chegado antes: aí não há o que contar.
        if (message && result.changed > 0) {
          notify.success(message(result), {
            label: 'Desfazer',
            onClick: () => {
              notificationsApi
                .undo(result.undo)
                .then(() => notify.success('Pronto, desfeito.'))
                .catch(notify.apiError)
                .finally(() => void refresh());
            },
          });
        }
        return true;
      } catch (error) {
        notify.apiError(error);
        return false;
      } finally {
        void refresh();
      }
    };

    const readText = (isRead: boolean) => {
      const how = isRead ? 'lido' : 'não lido';
      return ({ changed }: ChangeResult) =>
        countText(
          changed,
          `1 aviso marcado como ${how}.`,
          `avisos marcados como ${how}s.`,
        );
    };

    return {
      /** Um aviso só, pelo botão da linha ou ao abrir: sem aviso curto. */
      setRead: (id: string, isRead: boolean) =>
        run(() => notificationsApi.setRead([id], isRead)),
      setManyRead: (ids: string[], isRead: boolean) =>
        run(() => notificationsApi.setRead(ids, isRead), readText(isRead)),
      readAll: () => run(() => notificationsApi.readAll(), readText(true)),
      snooze: (ids: string[], until: string, when: string) =>
        run(
          () => notificationsApi.snooze(ids, until),
          ({ changed, fixed }) =>
            countText(
              changed,
              `Aviso adiado. Volta ${when}.`,
              `avisos adiados. Voltam ${when}.`,
            ) + leftOut(fixed, 'adiado'),
        ),
      cancelSnooze: (ids: string[]) =>
        run(
          () => notificationsApi.cancelSnooze(ids),
          ({ changed }) =>
            countText(
              changed,
              'Adiamento cancelado. O aviso voltou como não lido e está no sino.',
              'adiamentos cancelados. Os avisos voltaram como não lidos e estão no sino.',
            ),
        ),
      remove: (ids: string[]) =>
        run(
          () => notificationsApi.remove(ids),
          ({ changed, fixed }) =>
            countText(changed, 'Aviso removido.', 'avisos removidos.') +
            leftOut(fixed, 'removido'),
        ),
      clearRead: () =>
        run(
          () => notificationsApi.clearRead(),
          ({ changed, fixed }) =>
            countText(
              changed,
              '1 aviso lido removido.',
              'avisos lidos removidos.',
            ) + (fixed > 0 ? ' Os fixos ficam.' : ''),
        ),
    };
  }, [client, notify, isSupport]);
}

export type NotificationActions = ReturnType<typeof useNotificationActions>;
