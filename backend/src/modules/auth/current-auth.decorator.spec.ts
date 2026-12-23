import type { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { Client, CurrentAuth } from './current-auth.decorator';

/** O que o Nest chama para dar o valor a um parâmetro da rota. */
function valueOf(decorator: () => ParameterDecorator, request: object) {
  class Route {
    run(_value: unknown) {}
  }
  decorator()(Route.prototype, 'run', 0);
  const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, Route, 'run') as Record<
    string,
    { factory: (data: unknown, context: ExecutionContext) => unknown }
  >;
  const context = { switchToHttp: () => ({ getRequest: () => request }) };
  return Object.values(args)[0].factory(
    undefined,
    context as unknown as ExecutionContext,
  );
}

it('o @CurrentAuth numa rota pública é um erro de quem escreveu a rota', () => {
  expect(() => valueOf(CurrentAuth, {})).toThrow('rota sem login');
  const auth = { sessionId: 'x' };
  expect(valueOf(CurrentAuth, { auth })).toBe(auth);
});

it('sem o cabeçalho do navegador, o texto dele fica vazio', () => {
  const request = { ip: '203.0.113.7', headers: {}, cookies: {} };
  expect(valueOf(Client, request)).toMatchObject({
    ip: '203.0.113.7',
    userAgent: '',
  });
});
