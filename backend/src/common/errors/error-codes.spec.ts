import {
  ErrorCode,
  STATUS_BY_CODE,
  codeFromStatus,
  messageFromStatus,
} from './error-codes';

describe('códigos de erro', () => {
  it('todo código tem o seu status', () => {
    for (const code of Object.values(ErrorCode)) {
      expect(STATUS_BY_CODE[code]).toBeGreaterThanOrEqual(400);
    }
  });

  it.each([
    [400, 'VALIDATION_ERROR'],
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
    [413, 'PAYLOAD_TOO_LARGE'],
    [415, 'UNSUPPORTED_MEDIA_TYPE'],
    [429, 'RATE_LIMITED'],
    [503, 'SERVICE_UNAVAILABLE'],
    [500, 'INTERNAL_ERROR'],
  ])('o status %i vira %s', (status, code) => {
    expect(codeFromStatus(status)).toBe(code);
  });

  it('outro 4xx vira BAD_REQUEST, e outro 5xx, INTERNAL_ERROR', () => {
    expect(codeFromStatus(405)).toBe('BAD_REQUEST');
    expect(codeFromStatus(422)).toBe('BAD_REQUEST');
    expect(codeFromStatus(502)).toBe('INTERNAL_ERROR');
  });

  it('cada status tem um texto em português, e os outros caem num genérico', () => {
    expect(messageFromStatus(404)).toBe('Não encontrado.');
    expect(messageFromStatus(413)).toBe(
      'O envio passou do tamanho máximo permitido.',
    );
    expect(messageFromStatus(418)).toBe(
      'Não foi possível atender a requisição.',
    );
    expect(messageFromStatus(502)).toBe(
      'Ocorreu um erro inesperado. Tente de novo em instantes.',
    );
  });
});
