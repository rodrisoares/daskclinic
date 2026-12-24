import { useMemo, useState } from 'react';
import { PlanNoticeCard } from '@/components/subscription/plan-notice-card';
import {
  WriteButton,
  WriteSwitch,
} from '@/components/subscription/write-button';
import { useNotify } from '@/hooks/use-notify';
import { planNotice } from '@/lib/subscription/plan-notice';
import { ReadOnlyContext } from '@/lib/subscription/read-only';
import type { SubscriptionView } from '@/lib/subscription/subscription-api';
import { Card, Example } from './section';

const NOW = Date.parse('2026-12-08T12:20:00Z');
const BASE: SubscriptionView = {
  situation: 'TRIAL',
  holderName: 'Ana Lima',
  trialEndsAt: '2026-12-12T02:59:59.999Z',
  pastDueSince: '2026-12-05T15:00:00.000Z',
  graceEndsAt: '2026-12-13T02:59:59.999Z',
  readOnlySince: '2026-12-08T03:00:00.000Z',
  readOnlyBecause: 'PAST_DUE',
  canceledAt: '2026-12-08T03:00:00.000Z',
  purgeAt: '2027-03-09T02:59:59.999Z',
  isTrialNoticeDismissed: false,
  cycle: 'MONTHLY',
  baseCents: 7990,
  seatCents: 2290,
  seats: 1,
  seatHolders: [],
};
const SITUATIONS = [
  ['TRIAL', 'Fim do teste: dá para dispensar'],
  ['PAST_DUE', 'Pagamento atrasado'],
  ['READ_ONLY', 'Somente leitura'],
  ['CANCELED', 'Cancelada'],
] as const;

export function SubscriptionSection() {
  const notify = useNotify();
  const [dismissed, setDismissed] = useState(false);
  const locked = useMemo(
    () => ({
      isReadOnly: true,
      reason: 'Bloqueado: a clínica está em somente leitura.',
      isSupport: false,
      explain: () => notify.info('Aqui abre a janela que explica.'),
    }),
    [notify],
  );
  return (
    <Card>
      {SITUATIONS.map(([situation, title]) => {
        const notice = planNotice(
          { ...BASE, situation },
          {
            clinicName: 'Clínica Modelo',
            timeZone: 'America/Sao_Paulo',
            now: NOW,
          },
        );
        return (
          <Example
            key={situation}
            title={title}
            className="flex-col items-stretch"
          >
            {notice && (
              <PlanNoticeCard
                notice={notice}
                situation={situation}
                dismissed={dismissed}
                onDismiss={(next) => {
                  setDismissed(next);
                  return Promise.resolve();
                }}
              />
            )}
          </Example>
        );
      })}
      <Example title="Botões e chave com cadeado">
        <ReadOnlyContext value={locked}>
          <WriteButton icon="plus">Adicionar pessoa</WriteButton>
          <WriteButton size="sm" variant="secondary">
            Mudar papel
          </WriteButton>
          <WriteButton size="sm" variant="link">
            Desativar
          </WriteButton>
          <WriteSwitch on aria-label="Uma chave travada" />
        </ReadOnlyContext>
      </Example>
    </Card>
  );
}
