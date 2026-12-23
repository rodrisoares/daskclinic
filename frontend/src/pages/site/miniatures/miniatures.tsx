import type { ComponentType } from 'react';
import { DESKTOP_QUERY, useMediaQuery } from '@/hooks/use-media-query';
import {
  BookingLinkDesktopMiniature,
  BookingLinkPhoneMiniature,
} from './booking-link-miniature';
import { CashDesktopMiniature, CashPhoneMiniature } from './cash-miniature';
import {
  CommissionsDesktopMiniature,
  CommissionsPhoneMiniature,
} from './commissions-miniature';
import { HomeDesktopMiniature, HomePhoneMiniature } from './home-miniature';
import {
  PackagesDesktopMiniature,
  PackagesPhoneMiniature,
} from './packages-miniature';
import {
  RecordDesktopMiniature,
  RecordPhoneMiniature,
} from './record-miniature';
import {
  ReportsDesktopMiniature,
  ReportsPhoneMiniature,
} from './reports-miniature';
import {
  ScheduleDesktopMiniature,
  SchedulePhoneMiniature,
} from './schedule-miniature';
import {
  WhatsappDesktopMiniature,
  WhatsappPhoneMiniature,
} from './whatsapp-miniature';

export type MiniatureName =
  | 'home'
  | 'schedule'
  | 'bookingLink'
  | 'record'
  | 'cash'
  | 'packages'
  | 'commissions'
  | 'reports'
  | 'whatsapp';

const MINIATURES: Record<
  MiniatureName,
  { desktop: ComponentType; phone: ComponentType }
> = {
  home: { desktop: HomeDesktopMiniature, phone: HomePhoneMiniature },
  schedule: {
    desktop: ScheduleDesktopMiniature,
    phone: SchedulePhoneMiniature,
  },
  bookingLink: {
    desktop: BookingLinkDesktopMiniature,
    phone: BookingLinkPhoneMiniature,
  },
  record: { desktop: RecordDesktopMiniature, phone: RecordPhoneMiniature },
  cash: { desktop: CashDesktopMiniature, phone: CashPhoneMiniature },
  packages: {
    desktop: PackagesDesktopMiniature,
    phone: PackagesPhoneMiniature,
  },
  commissions: {
    desktop: CommissionsDesktopMiniature,
    phone: CommissionsPhoneMiniature,
  },
  reports: { desktop: ReportsDesktopMiniature, phone: ReportsPhoneMiniature },
  whatsapp: {
    desktop: WhatsappDesktopMiniature,
    phone: WhatsappPhoneMiniature,
  },
};

/** A miniatura de uma tela: a do computador ou, na tela estreita, a do celular. */
export function Miniature({ name }: { name: MiniatureName }) {
  const { desktop: Desktop, phone: Phone } = MINIATURES[name];
  return useMediaQuery(DESKTOP_QUERY) ? <Desktop /> : <Phone />;
}
