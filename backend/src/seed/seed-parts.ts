import { accounts, clinics } from './parts/accounts';
import { clinicSettings } from './parts/clinic-settings';
import { legal } from './parts/legal';
import { newClinic } from './parts/new-clinic';
import { notifications } from './parts/notifications';
import { patients } from './parts/patients';
import { professionals } from './parts/professionals';
import { services } from './parts/services';
import { subscriptions } from './parts/subscriptions';
import { supportAccess } from './parts/support-access';
import { team } from './parts/team';
import type { SeedPart } from './seed-part';

/**
 * As partes do seed, na ordem em que rodam: uma parte vem depois das que ela
 * usa. Cada funcionalidade nova acrescenta a sua, com os nomes e os números
 * fictícios das telas.
 */
export const SEED_PARTS: readonly SeedPart[] = [
  clinics,
  accounts,
  subscriptions,
  team,
  newClinic,
  clinicSettings,
  services,
  professionals,
  patients,
  legal,
  notifications,
  supportAccess,
];
