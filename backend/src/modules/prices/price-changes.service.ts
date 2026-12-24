import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { runAsSystem } from '../../common/context/request-context';
import {
  DEFAULT_TIME_ZONE,
  localDate,
  startOfDay,
} from '../../common/utils/zoned-time';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { OwnerNotifier } from '../subscription/owner-notifier';
import { monthlyCents, type SeatPrices } from '../team/seats';
import { priceChangeText, priceKeptText } from './price-texts';

/** O aviso às clínicas que já existem sai com esta antecedência. */
export const NOTICE_DAYS = 30;

const DAY_MS = 24 * 60 * 60_000;

/** O começo do dia, em Brasília, tantos dias depois de hoje. */
export function dayAfter(now: Date, days: number): Date {
  const day = new Date(`${localDate(now, DEFAULT_TIME_ZONE)}T00:00:00.000Z`);
  const target = new Date(day.getTime() + days * DAY_MS);
  return startOfDay(
    target.toISOString().slice(0, 10),
    DEFAULT_TIME_ZONE,
  ) as Date;
}

const CHANGE = {
  include: {
    priceTable: true,
    clinic: {
      select: {
        name: true,
        timezone: true,
        subscription: { include: { priceTable: true } },
      },
    },
  },
} as const;
type Change = Prisma.PriceChangeGetPayload<typeof CHANGE>;

/** A passagem das clínicas que já existem para outra tabela de preços. */
@Injectable()
export class PriceChangesService {
  private readonly logger = new Logger(PriceChangesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly owners: OwnerNotifier,
  ) {}

  /**
   * Marca a mudança de quem ainda não a tem: as clínicas de hoje, quando a
   * tabela é criada, e cada uma que nascer antes de ela valer. Sem ninguém como
   * titular, espera o aceite do convite.
   */
  async schedule(now = new Date(), clinicId?: string): Promise<number> {
    return runAsSystem(async () => {
      const table = await this.prisma.priceTable.findFirst({
        where: { canceledAt: null, existingClinicsFrom: { not: null } },
        orderBy: { number: 'desc' },
      });
      if (!table?.existingClinicsFrom) return 0;
      const clinics = await this.prisma.clinic.findMany({
        where: {
          ...(clinicId && { id: clinicId }),
          members: { some: { isHolder: true } },
          subscription: {
            status: { not: 'CANCELED' },
            priceTable: { number: { lt: table.number } },
          },
          priceChanges: { none: { priceTableId: table.id } },
        },
        select: { id: true },
      });
      const earliest = dayAfter(now, NOTICE_DAYS);
      const chosen = table.existingClinicsFrom;
      const { count } = await this.prisma.priceChange.createMany({
        data: clinics.map(({ id }) => ({
          clinicId: id,
          priceTableId: table.id,
          appliesAt: chosen > earliest ? chosen : earliest,
        })),
        skipDuplicates: true,
      });
      return count;
    });
  }

  /** Avisa quem ainda não foi avisado. Uma falha fica para a próxima vez. */
  async notify(): Promise<number> {
    const changes = await runAsSystem(() =>
      this.prisma.priceChange.findMany({
        where: { notifiedAt: null, appliedAt: null, canceledAt: null },
        ...CHANGE,
      }),
    );
    let sent = 0;
    for (const change of changes) {
      const { id, clinicId } = change;
      // Marca antes de mandar: duas passadas juntas não avisam em dobro.
      const mark = (from: Date | null, to: Date | null) =>
        runAsSystem(() =>
          this.prisma.priceChange.updateMany({
            where: { id, notifiedAt: from, canceledAt: null },
            data: { notifiedAt: to },
          }),
        );
      const now = new Date();
      if ((await mark(null, now)).count === 0) continue;
      try {
        await this.tell(change);
        sent += 1;
      } catch (err: unknown) {
        await mark(now, null);
        this.logger.error(
          `Falha no aviso de preço da clínica ${clinicId}.`,
          err instanceof Error ? err.stack : String(err),
        );
      }
    }
    return sent;
  }

  /** Avisa quem já sabia que a mudança não vai mais acontecer. */
  async tellCanceled(priceTableId: string): Promise<void> {
    const changes = await runAsSystem(() =>
      this.prisma.priceChange.findMany({
        where: {
          priceTableId,
          notifiedAt: { not: null },
          canceledAt: { not: null },
        },
        ...CHANGE,
      }),
    );
    for (const change of changes) {
      if (isSamePrice(change)) continue;
      // Uma mudança anterior ainda vai acontecer: é ela que passa a valer.
      const earlier = await this.earlierThan(change);
      await this.owners.tell(
        change.clinicId,
        earlier ? 'price_change' : 'price_kept',
        earlier ? changeText(earlier) : keptText(change),
      );
    }
  }

  /** Passa para a tabela nova quem chegou na data. */
  async apply(now: Date): Promise<number> {
    const changes = await runAsSystem(() =>
      this.prisma.priceChange.findMany({
        where: { appliesAt: { lte: now }, appliedAt: null, canceledAt: null },
        orderBy: { createdAt: 'asc' },
        ...CHANGE,
      }),
    );
    let applied = 0;
    for (const change of changes) {
      if (await this.applyOne(change, now)) applied += 1;
    }
    return applied;
  }

  private async applyOne(change: Change, now: Date): Promise<boolean> {
    const { id, clinicId, priceTable, clinic } = change;
    const { subscription } = clinic;
    if (!subscription || subscription.status === 'CANCELED') return false;
    // Um semestre ou um ano já pago vai até o fim com o preço dele.
    const { cycle, seats, currentPeriodEnd } = subscription;
    if (cycle !== 'MONTHLY' && currentPeriodEnd && currentPeriodEnd > now) {
      return false;
    }
    const from = subscription.priceTable;
    if (from.number > priceTable.number) {
      // Uma tabela mais nova valeu antes desta.
      await runAsSystem(() =>
        this.prisma.priceChange.updateMany({
          where: { id },
          data: { canceledAt: now },
        }),
      );
      return false;
    }
    return runAsSystem(() =>
      this.prisma.$transaction(async (tx) => {
        const { count } = await tx.priceChange.updateMany({
          where: { id, appliedAt: null, canceledAt: null },
          data: { appliedAt: now },
        });
        if (count === 0) return false;
        await tx.subscription.updateMany({
          where: { clinicId },
          data: { priceTableId: priceTable.id },
        });
        await this.audit.record(
          tx,
          { clinicIds: [clinicId], platform: true },
          {
            action: 'clinic.price_changed',
            actorId: null,
            entity: { type: 'Clinic', id: clinicId },
            details: {
              from: from.number,
              to: priceTable.number,
              fromCents: monthlyCents(from, cycle, seats),
              toCents: monthlyCents(priceTable, cycle, seats),
            },
            client: { ip: '', userAgent: '' },
          },
        );
        return true;
      }),
    );
  }

  private async tell(change: Change): Promise<void> {
    const earlier = await this.earlierThan(change);
    // O valor de antes é o que ela vai estar pagando nesse dia.
    const text = changeText(change, earlier?.priceTable);
    if (isSamePrice(change, earlier?.priceTable)) return;
    await this.owners.tell(change.clinicId, 'price_change', text);
  }

  /** A mudança desta clínica que acontece antes desta, se houver. */
  private async earlierThan({
    clinicId,
    appliesAt,
    priceTable,
  }: Change): Promise<Change | null> {
    const [last = null] = await runAsSystem(() =>
      this.prisma.priceChange.findMany({
        where: {
          clinicId,
          appliesAt: { lte: appliesAt },
          ...{ appliedAt: null, canceledAt: null },
          priceTable: { number: { lt: priceTable.number } },
        },
        orderBy: { appliesAt: 'desc' },
        take: 1,
        ...CHANGE,
      }),
    );
    return last;
  }
}

/** Só as clínicas com assinatura têm mudança de preço. */
function planOf({ clinic: { subscription, ...clinic } }: Change) {
  const { cycle, seats, priceTable } = subscription as NonNullable<
    typeof subscription
  >;
  return { clinic: { ...clinic, cycle, seats }, prices: priceTable };
}

function changeText(change: Change, before?: SeatPrices) {
  const { clinic, prices } = planOf(change);
  const { priceTable, appliesAt } = change;
  return priceChangeText(clinic, before ?? prices, priceTable, appliesAt);
}

function keptText(change: Change) {
  const { clinic, prices } = planOf(change);
  return priceKeptText(clinic, prices);
}

/** Só o desconto de outro ciclo mudou: para esta clínica, o valor é o mesmo. */
function isSamePrice(change: Change, before?: SeatPrices): boolean {
  const { clinic, prices } = planOf(change);
  const [from, to] = [before ?? prices, change.priceTable].map((table) =>
    monthlyCents(table, clinic.cycle, clinic.seats),
  );
  return from === to;
}
