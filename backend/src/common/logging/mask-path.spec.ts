import { maskPathIds } from './mask-path';

describe('maskPathIds', () => {
  it.each([
    ['/', '/'],
    ['/app/agenda', '/app/agenda'],
    [
      '/app/pacientes/0f8c2a6e-4b1d-4c3a-9e2f-123456789abc',
      '/app/pacientes/:id',
    ],
    ['/plataforma/chamados/42/anexo', '/plataforma/chamados/:id/anexo'],
    ['/orcamento/aZ81kQ0pLm', '/orcamento/:id'],
    ['/convite/abcdefghijklmnopqrstuv', '/convite/:id'],
    [
      '/app/configuracoes/dados-e-horarios',
      '/app/configuracoes/dados-e-horarios',
    ],
  ])('%s fica %s', (path, expected) => {
    expect(maskPathIds(path)).toBe(expected);
  });
});
