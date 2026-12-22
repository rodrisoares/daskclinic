import { zonedToUtc } from '../../common/utils/zoned-time';
import { seedId } from '../seed-id';
import type { SeedPart } from '../seed-part';
import { type ClinicKey, clinicId, userId } from './accounts';
import {
  attendantNotifications,
  DAY_MS,
  EXAMPLE_TIME_ZONE,
  type ExampleDays,
  exampleDays,
  type ExampleNotification,
  ownerNotifications,
  professionalNotifications,
  receptionNotifications,
  superAdminNotifications,
} from './example-notifications';

/** O sino de cada pessoa: numa clínica ou, sem ela, na plataforma. */
const BELLS: readonly {
  person: string;
  clinic?: ClinicKey;
  build: (days: ExampleDays) => ExampleNotification[];
}[] = [
  { person: 'ana', clinic: 'modelo', build: ownerNotifications },
  { person: 'fernanda', clinic: 'modelo', build: receptionNotifications },
  { person: 'carla', clinic: 'modelo', build: professionalNotifications },
  { person: 'bruno', build: superAdminNotifications },
  { person: 'julia', build: attendantNotifications },
];

export const notifications: SeedPart = {
  name: 'avisos',
  async run({ tx, now }) {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: EXAMPLE_TIME_ZONE,
    }).format(now);
    /** Minutos depois do seed, ou um dia e uma hora de Brasília. */
    const moment = (value: ExampleNotification['at']): Date => {
      if (typeof value === 'number') {
        return new Date(now.getTime() + value * 60_000);
      }
      const [days, time] = value;
      const day = new Date(Date.parse(today) + days * DAY_MS)
        .toISOString()
        .slice(0, 10);
      return zonedToUtc(`${day}T${time}`, EXAMPLE_TIME_ZONE) as Date;
    };
    const days = exampleDays(now);
    let saved = 0;
    for (const { person, clinic, build } of BELLS) {
      for (const [index, item] of build(days).entries()) {
        const { at, unread, snoozed, isFixed = false, ...text } = item;
        const createdAt = moment(typeof at === 'number' ? -at : at);
        const data = {
          ...text,
          userId: userId(person),
          clinicId: clinic ? clinicId(clinic) : null,
          kind: `example.${text.category}`,
          isFixed,
          readAt: unread ? null : createdAt,
          snoozedUntil: snoozed === undefined ? null : moment(snoozed),
          removedAt: null,
          createdAt,
        };
        const id = seedId(`notification:${person}:${index}`);
        await tx.notification.upsert({
          where: { id },
          create: { id, ...data },
          update: data,
        });
        saved += 1;
      }
    }
    return saved;
  },
};
