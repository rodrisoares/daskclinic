import { Injectable, Logger } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { DomainException } from '../../../common/errors/domain.exception';
import { ErrorCode } from '../../../common/errors/error-codes';
import { inBackground } from '../../../common/utils/in-background';
import {
  DEFAULT_TIME_ZONE,
  fullDate,
  localDate,
  startOfDay,
} from '../../../common/utils/zoned-time';
import { PrismaService } from '../../../prisma/prisma.service';
import { AuditService } from '../../audit/audit.service';
import type { AuthSession, ClientInfo } from '../../auth/auth-types';
import { ConfirmationService } from '../../auth/confirmation.service';
import {
  dayAfter,
  NOTICE_DAYS,
  PriceChangesService,
} from '../../prices/price-changes.service';
import { isUniqueViolation } from '../../team/team.service';
import type { CreatePricesDto } from './platform-prices.dto';
import {
  canCancel,
  type PriceTableStatus,
  priceTimeline,
} from './price-tables';

export interface PriceTableView {
  id: string;
  number: number;
  baseMonthlyCents: number;
  seatMonthlyCents: number;
  semiannualDiscountPct: number;
  annualDiscountPct: number;
  validFrom: Date;
  existingClinicsFrom: Date | null;
  createdAt: Date;
  createdByName: string | null;
  canceledAt: Date | null;
  canceledByName: string | null;
  status: PriceTableStatus;
}

export interface PlatformPricesView {
  current: PriceTableView | null;
  change: {
    table: PriceTableView;
    replaces: PriceTableView;
    canCancel: boolean;
  } | null;
  canPrepare: boolean;
  /** O primeiro dia possível para as clínicas que já existem. */
  earliestExistingFrom: string;
  today: string;
  history: PriceTableView[];
}

const TABLE = {
  include: {
    createdBy: { select: { name: true } },
    canceledBy: { select: { name: true } },
  },
} as const satisfies Prisma.PriceTableDefaultArgs;
type TableRow = Prisma.PriceTableGetPayload<typeof TABLE>;

/** Os preços do plano, para o super admin. */
@Injectable()
export class PlatformPricesService {
  private readonly logger = new Logger(PlatformPricesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly confirmation: ConfirmationService,
    private readonly changes: PriceChangesService,
  ) {}

  async view(): Promise<PlatformPricesView> {
    const now = new Date();
    const rows = await this.prisma.priceTable.findMany({
      orderBy: { number: 'desc' },
      ...TABLE,
    });
    const { current, change, canPrepare, statusOf } = priceTimeline(rows, now);
    const show = (row: TableRow) => tableView(row, statusOf(row));
    return {
      current: current && show(current),
      change: change && {
        table: show(change.table),
        replaces: show(change.replaces),
        canCancel: change.canCancel,
      },
      canPrepare,
      earliestExistingFrom: localDate(
        dayAfter(now, NOTICE_DAYS),
        DEFAULT_TIME_ZONE,
      ),
      today: localDate(now, DEFAULT_TIME_ZONE),
      history: rows.map(show),
    };
  }

  /** Marca a tabela nova e avisa as clínicas que já existem. */
  async create(
    auth: AuthSession,
    { newClinicsFrom, existingClinicsFrom, ...values }: CreatePricesDto,
    client: ClientInfo,
  ): Promise<void> {
    const now = new Date();
    const validFrom = chosenDay(
      newClinicsFrom,
      dayAfter(now, 0),
      'as clínicas novas',
    );
    const existingFrom = chosenDay(
      existingClinicsFrom,
      dayAfter(now, NOTICE_DAYS),
      'as clínicas que já existem',
    );
    try {
      await this.prisma.$transaction(async (tx) => {
        const tables = await tx.priceTable.findMany();
        if (!priceTimeline(tables, now).canPrepare) {
          throw conflict(
            'Já há uma mudança de preço agendada. Espere ela começar ou cancele-a antes.',
          );
        }
        const previous = Math.max(0, ...tables.map(({ number }) => number));
        const { id, number } = await tx.priceTable.create({
          data: {
            ...values,
            number: previous + 1,
            validFrom,
            existingClinicsFrom: existingFrom,
            createdById: auth.user.id,
          },
          select: { id: true, number: true },
        });
        await this.audit.record(
          tx,
          { clinicIds: [], platform: true },
          {
            action: 'prices.scheduled',
            actorId: auth.user.id,
            entity: { type: 'PriceTable', id },
            details: { number, ...values, newClinicsFrom, existingClinicsFrom },
            client,
          },
        );
      });
    } catch (err: unknown) {
      // Duas pessoas salvaram juntas: a segunda confere o que a outra fez.
      if (!isUniqueViolation(err)) throw err;
      throw conflict(
        'Outra tabela de preços foi criada agora. Confira e tente de novo.',
      );
    }
    inBackground(this.logger, 'aviso do preço novo', async () => {
      await this.changes.schedule();
      await this.changes.notify();
    });
  }

  /** Só antes da primeira das duas datas. Depois, cria-se outra tabela. */
  async cancel(
    auth: AuthSession,
    id: string,
    password: string,
    client: ClientInfo,
  ): Promise<void> {
    const table = await this.prisma.priceTable.findUnique({ where: { id } });
    if (!table) {
      throw new DomainException({
        code: ErrorCode.NOT_FOUND,
        message: 'Esta tabela de preços não foi encontrada.',
      });
    }
    await this.confirmation.confirmPassword(auth, password, client);
    const now = new Date();
    if (!canCancel(table, now)) throw tooLate();
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.priceTable.updateMany({
        where: { id, canceledAt: null },
        data: { canceledAt: now, canceledById: auth.user.id },
      });
      if (count === 0) throw tooLate();
      await tx.priceChange.updateMany({
        where: { priceTableId: id, appliedAt: null, canceledAt: null },
        data: { canceledAt: now },
      });
      await this.audit.record(
        tx,
        { clinicIds: [], platform: true },
        {
          action: 'prices.canceled',
          actorId: auth.user.id,
          entity: { type: 'PriceTable', id },
          details: { number: table.number },
          client,
        },
      );
    });
    inBackground(this.logger, 'aviso do preço cancelado', () =>
      this.changes.tellCanceled(id),
    );
  }
}

const tableView = (
  { createdBy, canceledBy, createdById, canceledById, ...row }: TableRow,
  status: PriceTableStatus,
): PriceTableView => ({
  ...row,
  createdByName: createdById && (createdBy?.name ?? null),
  canceledByName: canceledById && (canceledBy?.name ?? null),
  status,
});

function chosenDay(day: string, earliest: Date, who: string): Date {
  const date = startOfDay(day, DEFAULT_TIME_ZONE);
  if (date && date >= earliest) return date;
  throw new DomainException({
    code: ErrorCode.VALIDATION_ERROR,
    message: `Para ${who}, escolha uma data a partir de ${fullDate(earliest, DEFAULT_TIME_ZONE)}.`,
  });
}

const conflict = (message: string) =>
  new DomainException({ code: ErrorCode.CONFLICT, message });
const tooLate = () =>
  conflict('Esta mudança já começou a valer ou já foi cancelada.');
