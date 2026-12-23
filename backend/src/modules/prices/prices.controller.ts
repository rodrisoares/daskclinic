import { Controller, Get, Header } from '@nestjs/common';
import { Public } from '../../common/access/access.decorators';
import { PricesService, type PublicPricesView } from './prices.service';

/**
 * Os preços para uma clínica nova, que o site de vendas mostra. O site fica
 * noutro endereço: a rota está no `OPEN_TO_ANY_SITE` do CORS.
 */
@Controller('prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  /** Sem cópia guardada: uma tabela nova aparece no site na hora. */
  @Get()
  @Header('Cache-Control', 'no-store')
  @Public()
  current(): Promise<PublicPricesView> {
    return this.prices.published();
  }
}
