import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
import { clientAddress, fullAddress } from '../rate-limit/client-address';
import { deviceIdOf } from './auth-cookies';
import type { AuthenticatedRequest, ClientInfo } from './auth-types';

/** Quem está logado. Só numa rota que exige login. */
export const CurrentAuth = createParamDecorator(
  (_data: unknown, context: ExecutionContext) => {
    const { auth } = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!auth) throw new Error('@CurrentAuth() numa rota sem login.');
    return auth;
  },
);

/** De onde veio o pedido: o endereço, a rede e o navegador. */
export const Client = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ClientInfo => {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    return {
      ip: fullAddress(request.ip),
      network: clientAddress(request.ip),
      userAgent: request.headers['user-agent'] ?? '',
      deviceId: deviceIdOf(request),
    };
  },
);
