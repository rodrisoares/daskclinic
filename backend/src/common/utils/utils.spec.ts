import { Logger } from '@nestjs/common';
import { inBackground } from './in-background';
import { parseUserAgent } from './user-agent';

describe('parseUserAgent', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0',
      ['Edge', 'Windows 10/11', 'Desktop'],
    ],
    [
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Version/18.0 Mobile/15E148 Safari/604.1',
      ['Safari', 'iOS', 'Mobile'],
    ],
    ['Mozilla/5.0 (iPad) Safari/604.1', ['Safari', 'iOS', 'Tablet']],
    ['robô', [null, null, 'Desktop']],
    ['', [null, null, null]],
  ])('%s', (ua, [browser, os, device]) => {
    expect(parseUserAgent(ua)).toEqual({ browser, os, device });
  });
});

it('inBackground: a falha vai para o log', async () => {
  const error = jest.spyOn(Logger.prototype, 'error').mockReturnValue();
  const logger = new Logger('Teste');
  inBackground(logger, 'a', () => Promise.reject(new Error('caiu')));
  inBackground(logger, 'b', () => {
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    throw 'texto';
  });
  await new Promise((done) => setImmediate(done));
  expect(error).toHaveBeenCalledTimes(2);
  error.mockRestore();
});
