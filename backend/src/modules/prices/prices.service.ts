import { Injectable } from '@nestjs/common';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';

/** A tabela de preços, em centavos por mês. */
export interface PricesView {
  id: string;
  /** Já com 1 vaga. */
  baseMonthlyCents: number;
  /** Cada vaga a mais. */
  seatMonthlyCents: number;
  /** Os descontos dos ciclos, só no valor base. */
  semiannualDiscountPct: number;
  annualDiscountPct: number;
}

@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  /** A tabela que vale agora para uma clínica nova. */
  async current(): Promise<PricesView> {
    const row = await this.prisma.priceTable.findFirst({
      where: { validFrom: { lte: new Date() } },
      orderBy: [{ validFrom: 'desc' }, { createdAt: 'desc' }],
      select: {
        id: true,
        baseMonthlyCents: true,
        seatMonthlyCents: true,
        semiannualDiscountPct: true,
        annualDiscountPct: true,
      },
    });
    if (!row) {
      throw new DomainException({
        code: ErrorCode.SERVICE_UNAVAILABLE,
        message: 'O cadastro não está disponível no momento.',
      });
    }
    return row;
  }
}
