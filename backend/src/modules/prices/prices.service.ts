import { Injectable } from '@nestjs/common';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { PrismaService } from '../../prisma/prisma.service';

/** A tabela de preços, em centavos por mês. */
export interface PublicPricesView {
  /** Já com 1 vaga. */
  baseMonthlyCents: number;
  /** Cada vaga a mais. */
  seatMonthlyCents: number;
  /** Os descontos dos ciclos, só no valor base. */
  semiannualDiscountPct: number;
  annualDiscountPct: number;
}

export interface PricesView extends PublicPricesView {
  id: string;
}

@Injectable()
export class PricesService {
  constructor(private readonly prisma: PrismaService) {}

  /** A tabela que vale agora para uma clínica nova, no cadastro. */
  current(): Promise<PricesView> {
    return this.inForce('O cadastro não está disponível no momento.');
  }

  /** A mesma tabela, para quem está de fora: só os números. */
  async published(): Promise<PublicPricesView> {
    const table = await this.inForce(
      'Os preços não estão disponíveis no momento.',
    );
    // Campo por campo: o que a tabela ganhar depois não sai daqui sozinho.
    return {
      baseMonthlyCents: table.baseMonthlyCents,
      seatMonthlyCents: table.seatMonthlyCents,
      semiannualDiscountPct: table.semiannualDiscountPct,
      annualDiscountPct: table.annualDiscountPct,
    };
  }

  /** `unavailable`: o que dizer quando nenhuma tabela está valendo. */
  private async inForce(unavailable: string): Promise<PricesView> {
    const row = await this.prisma.priceTable.findFirst({
      where: { validFrom: { lte: new Date() }, canceledAt: null },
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
        message: unavailable,
      });
    }
    return row;
  }
}
