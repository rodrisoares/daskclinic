import { Logger } from '@nestjs/common';
import { authConfig } from '../../config/auth-config';
import { TurnstileService } from './turnstile.service';

jest.mock('../../config/auth-config');
const config = authConfig as jest.Mock;

const service = new TurnstileService();
let fetchSpy: jest.SpyInstance;
let warn: jest.SpyInstance;
beforeEach(() => {
  config.mockReturnValue({ turnstileSecret: 'segredo-de-teste' });
  fetchSpy = jest.spyOn(globalThis, 'fetch');
  warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
});
afterEach(() => jest.restoreAllMocks());

const answer = (body: object, status = 200) =>
  fetchSpy.mockResolvedValue(new Response(JSON.stringify(body), { status }));
const sent = () => {
  const [, init] = fetchSpy.mock.calls[0] as [string, { body: string }];
  return Object.fromEntries(new URLSearchParams(init.body));
};

describe('verificação da Cloudflare', () => {
  it('sem a chave, passa sem perguntar', async () => {
    config.mockReturnValue({});
    expect(service.enabled).toBe(false);
    expect(await service.verify('prova', '203.0.113.7')).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('manda o endereço, mas não a rede de um IPv6', async () => {
    answer({ success: true });
    expect(await service.verify('prova', '203.0.113.7')).toBe(true);
    expect(sent()).toMatchObject({ remoteip: '203.0.113.7' });
    fetchSpy.mockClear();
    answer({ success: true });
    await service.verify('prova', '2001:db8::/64');
    expect(sent()).not.toHaveProperty('remoteip');
  });

  it('recusa a prova errada', async () => {
    answer({ success: false });
    expect(await service.verify('prova', '203.0.113.7')).toBe(false);
  });

  it.each([
    ['uma resposta com erro', () => answer({}, 503)],
    ['uma falha sem ser um erro', () => fetchSpy.mockRejectedValue('caiu')],
  ])('com %s, a tentativa passa', async (_, arrange) => {
    arrange();
    expect(await service.verify('prova', '203.0.113.7')).toBe(true);
    expect(warn).toHaveBeenCalledTimes(1);
  });
});
