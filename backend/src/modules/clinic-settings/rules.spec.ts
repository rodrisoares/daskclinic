import type { ClinicDocumentType } from '@prisma/client';
import { auditedDocument, isDocument } from './clinic-document';
import { PostalCodeService } from './postal-code.service';

describe('documento da clínica', () => {
  it.each<[ClinicDocumentType, string, boolean]>([
    ['CPF', '52998224725', true],
    ['CPF', '52998224724', false],
    ['CPF', '52998224735', false],
    ['CPF', '11111111111', false],
    ['CPF', '5299822472', false],
    ['CNPJ', '11222333000181', true],
    ['CNPJ', '11222333000180', false],
    ['CNPJ', '00000000000000', false],
    // Com letras, como os de 2026 em diante.
    ['CNPJ', '12ABC34501DE35', true],
    ['CNPJ', '12ABC34501DE36', false],
    ['CNPJ', '12ABC34501DE3A', false],
    ['CPF', '11222333000181', false],
  ])('%s %s: %s', (type, document, isValid) => {
    expect(isDocument(type, document)).toBe(isValid);
  });

  it('na auditoria, o CPF sai pela metade', () => {
    expect(auditedDocument('CPF', '52998224725')).toBe('***.982.247-**');
    expect(auditedDocument('CNPJ', '11222333000181')).toBe('11222333000181');
    expect(auditedDocument(null, null)).toBeNull();
  });
});

describe('CEP', () => {
  const service = new PostalCodeService();
  const fetchMock = jest.spyOn(globalThis, 'fetch');
  beforeEach(() => {
    fetchMock.mockReset();
    jest.spyOn(service['logger'], 'warn').mockImplementation();
  });
  afterAll(() => jest.restoreAllMocks());
  const answers = (body: unknown, status = 200) =>
    fetchMock.mockResolvedValueOnce(
      new Response(typeof body === 'string' ? body : JSON.stringify(body), {
        status,
      }),
    );
  const place = { localidade: 'São Paulo', uf: 'SP' };

  it('acha o endereço e manda só o número do CEP', async () => {
    answers({ ...place, logradouro: 'Rua das Palmeiras', bairro: 'Centro' });
    expect(await service.find('01015000')).toEqual({
      ...{ status: 'FOUND', street: 'Rua das Palmeiras', district: 'Centro' },
      ...{ city: 'São Paulo', state: 'SP' },
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://viacep.com.br/ws/01015000/json/');
    expect(Object.keys(init as object)).toEqual(['signal']);
  });

  it('um CEP da cidade inteira vem sem a rua', async () => {
    answers({ ...place, logradouro: '' });
    expect(await service.find('18800000')).toMatchObject({
      ...{ status: 'FOUND', street: '', district: '', city: 'São Paulo' },
    });
  });

  it('diz quando o CEP não existe', async () => {
    answers({ erro: 'true' });
    expect(await service.find('99999999')).toEqual({ status: 'NOT_FOUND' });
  });

  it('fora do ar, com erro ou com resposta estranha, avisa', async () => {
    fetchMock.mockRejectedValueOnce(new Error('timeout'));
    answers('', 500);
    answers('<html>');
    answers({ outra: 'coisa' });
    answers('null');
    for (let i = 0; i < 5; i += 1) {
      expect(await service.find('01015000')).toEqual({ status: 'UNAVAILABLE' });
    }
    fetchMock.mockRejectedValueOnce('sem um Error');
    expect(await service.find('01015000')).toEqual({ status: 'UNAVAILABLE' });
  });
});
