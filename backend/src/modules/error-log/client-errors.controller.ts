import { Body, Controller, HttpCode, Logger, Post, Req } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { Public } from '../../common/access/access.decorators';
import { currentRequestContext } from '../../common/context/request-context';
import { maskPathIds } from '../../common/logging/mask-path';
import { requestIdOf } from '../../common/logging/request-id';
import { scrubPii } from '../../common/logging/scrub-pii';
import { RateLimit } from '../rate-limit/rate-limit.guard';
import { ClientErrorDto, type ClientErrorKind } from './client-error.dto';
import { ErrorLogService } from './error-log.service';

/** O método e o status de um erro do front, que não é um pedido à API. */
export const CLIENT_ERROR_METHOD = 'FRONT';
export const CLIENT_ERROR_STATUS = 0;

const KIND_LABELS: Record<ClientErrorKind, string> = {
  screen: 'tela, com a moldura',
  page: 'página inteira',
  loose: 'solto, sem derrubar a tela',
};

/**
 * Recebe os erros do front e os põe no registro de erros. É público: a tela
 * que quebrou pode estar fora do login. O código que a pessoa vê na tela chega
 * no `X-Request-Id`, e por ele se acham o log e o registro.
 */
@Public({ identify: true })
@Controller('client-errors')
export class ClientErrorsController {
  private readonly logger = new Logger('Erros');

  constructor(private readonly errorLog: ErrorLogService) {}

  @Post()
  @HttpCode(204)
  @RateLimit({ name: 'client-errors', limit: 30, windowSeconds: 60 })
  async report(
    @Body() error: ClientErrorDto,
    @Req() request: FastifyRequest,
  ): Promise<void> {
    const endpoint = maskPathIds(error.path);
    const stack = [`Onde: ${KIND_LABELS[error.kind]}`, error.stack]
      .filter(Boolean)
      .join('\n');
    this.logger.error(
      `${CLIENT_ERROR_METHOD} ${endpoint}: ${scrubPii(error.message)}`,
      scrubPii(stack),
    );
    const context = currentRequestContext();
    await this.errorLog.record({
      method: CLIENT_ERROR_METHOD,
      endpoint,
      statusCode: CLIENT_ERROR_STATUS,
      message: error.message,
      stack,
      userId: context?.userId,
      clinicId: context?.clinicId,
      requestId: requestIdOf(request),
    });
  }
}
