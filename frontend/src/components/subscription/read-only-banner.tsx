import { Link, useLocation } from 'react-router';
import { Icon } from '@/components/icon';
import { PLAN_PATH, PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import { readOnlyBannerText } from '@/lib/subscription/plan-notice';
import { isReadOnlySituation } from '@/lib/subscription/read-only';

/**
 * A faixa de cima de todas as telas, enquanto ninguém cria nem altera. No
 * Início dos donos, o quadro da assinatura já diz o mesmo.
 */
export function ReadOnlyBanner() {
  const clinic = activeClinicOf(useSession().session);
  const path = useLocation().pathname.replace(/\/+$/, '');
  if (!clinic || !isReadOnlySituation(clinic.situation)) return null;
  const isOwner = clinic.role === 'OWNER';
  if (isOwner && path === PROFILE_MENUS.owner.home) return null;
  return (
    <div
      role="note"
      className="flex items-start gap-2.5 bg-banner-readonly-bg px-3.5 py-2.5 text-sm leading-normal text-banner-readonly-text md:px-6"
    >
      <Icon name="lock" strokeWidth={2} className="mt-px" />
      <p className="min-w-0 flex-1 wrap-anywhere">
        {readOnlyBannerText(clinic.situation, clinic.name, isOwner)}
        {isOwner && path !== PLAN_PATH && (
          <>
            {' '}
            <Link
              to={PLAN_PATH}
              className="font-semibold whitespace-nowrap underline hover:no-underline"
            >
              Ver Meu plano
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
