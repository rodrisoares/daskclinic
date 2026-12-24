import type { TagTone } from '@/components/ui/status-tag';
import { formatDate, formatMoney } from '@/lib/format/format';
import { clockTime, dayOf } from '@/lib/notifications/notification-times';
import { BLOCK_KINDS, withoutPeriod } from './clinic-texts';
import type { BlockKind, HistoryItem } from './clinics-api';

export interface HistoryText {
  title: string;
  /** Quem fez e por quê. */
  detail: string;
  tone: TagTone;
}

/** O que aconteceu, para o Histórico da clínica. */
export function historyText(item: HistoryItem, timeZone: string): HistoryText {
  const { action, subjectName, details, reason } = item;
  const read = <T>(name: string) => details[name] as T | null | undefined;
  const day = (name: string) => {
    const at = read<string>(name);
    return at ? formatDate(dayOf(clockTime(at, timeZone))) : '';
  };
  const who = subjectName ?? 'uma pessoa da equipe';
  let title: string;
  let tone: TagTone = 'neutral';
  let extra = '';

  switch (action) {
    case 'clinic.created':
      title = 'Clínica criada';
      extra = read<boolean>('byPlatform') ? '' : 'Pelo cadastro do site.';
      tone = 'info';
      break;
    case 'clinic.trial_started':
      title = `Teste grátis iniciado, até ${day('trialEndsAt')}`;
      tone = 'info';
      break;
    case 'clinic.blocked': {
      const kind = read<BlockKind>('kind');
      title = `Clínica bloqueada${kind ? `: ${BLOCK_KINDS[kind].inText}` : ''}`;
      tone = 'danger';
      break;
    }
    case 'clinic.unblocked':
      title = 'Clínica desbloqueada';
      tone = 'success';
      break;
    case 'clinic.trial_extended':
      title = day('from')
        ? `Teste estendido: ${day('from')} → ${day('to')}`
        : `Teste estendido até ${day('to')}`;
      tone = 'info';
      break;
    case 'clinic.seats_changed':
      title = `Vagas: ${read<number>('from')} → ${read<number>('to')}`;
      break;
    case 'clinic.read_only':
      title = 'Clínica em somente leitura';
      extra =
        read<string>('because') === 'TRIAL'
          ? 'O teste terminou sem pagamento.'
          : 'A tolerância terminou sem pagamento.';
      tone = 'warning';
      break;
    case 'clinic.price_changed': {
      const [before, after] = [
        read<number>('fromCents'),
        read<number>('toCents'),
      ];
      title = `Preço: Tabela ${read<number>('from')} → Tabela ${read<number>('to')}`;
      if (typeof before === 'number' && typeof after === 'number') {
        extra = `De ${formatMoney(before)} para ${formatMoney(after)} por mês.`;
      }
      break;
    }
    case 'clinic.holder_invite_resent':
      title = `Convite reenviado${subjectName ? ` para ${subjectName}` : ''}`;
      break;
    case 'clinic.holder_invite_updated':
      title = `Convite corrigido${subjectName ? `, para ${subjectName}` : ''}`;
      break;
    case 'team.invite_declined':
      title = `Convite recusado${subjectName ? ` por ${subjectName}` : ''}`;
      tone = 'warning';
      break;
    case 'team.invite_requested':
      title = `Convite novo pedido${subjectName ? ` por ${subjectName}` : ''}`;
      break;
    case 'team.email_change_requested':
      title = `Troca do e-mail de acesso pedida, de ${who}`;
      break;
    case 'account.email_changed':
      title = `E-mail de acesso trocado, de ${who}`;
      break;
    case 'account.email_change_refused':
      title = `Troca do e-mail de acesso recusada por ${who}`;
      tone = 'warning';
      break;
    case 'team.two_factor_disabled':
      title = `2FA desligado, de ${who}`;
      tone = 'warning';
      break;
    case 'ownership.accepted':
      title = subjectName
        ? `Titularidade passada para ${subjectName}`
        : 'Titularidade transferida';
      break;
    default:
      // Um evento que esta versão da tela ainda não conhece.
      title = 'Outra mudança na clínica';
  }

  const actor = item.actorName
    ? `Por ${item.actorName}${item.byPlatform ? ', da equipe da DaskClinic' : ''}.`
    : 'Pelo sistema.';
  const why = reason ? `Motivo: ${withoutPeriod(reason)}.` : '';
  return {
    title,
    tone,
    detail: [actor, extra, why].filter(Boolean).join(' '),
  };
}
