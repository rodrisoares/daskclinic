import { scrubPii } from './scrub-pii';

describe('scrubPii', () => {
  it('redige e-mails', () => {
    expect(scrubPii('falha para joao.silva+tag@empresa.com.br ao salvar')).toBe(
      'falha para [email] ao salvar',
    );
  });

  it('redige sequências longas de dígitos (7+)', () => {
    expect(scrubPii('CPF 12345678901 inválido')).toBe('CPF [number] inválido');
  });

  it('mantém números curtos (menos de 7 dígitos)', () => {
    // status, contadores e ids curtos seguem úteis no diagnóstico.
    expect(scrubPii('retornou status 500 após 3 tentativas')).toBe(
      'retornou status 500 após 3 tentativas',
    );
  });

  it('redige tokens longos (32 ou mais letras e dígitos seguidos)', () => {
    const token = 'a'.repeat(43); // como o randomBytes(32).toString("base64url")
    expect(scrubPii(`token ${token} expirado`)).toBe('token [token] expirado');
  });

  it('redige CPF, CNPJ e telefone formatados', () => {
    expect(
      scrubPii(
        'cpf 123.456.789-00, cnpj 12.345.678/0001-90, tel (11) 98765-4321 e +55 21 3456-7890',
      ),
    ).toBe('cpf [cpf], cnpj [cnpj], tel [phone] e [phone]');
  });

  it('não confunde data, hora e versão com telefone', () => {
    expect(scrubPii('em 2026-10-13 às 12:30, versão 1.3.0')).toBe(
      'em 2026-10-13 às 12:30, versão 1.3.0',
    );
  });

  it('redige múltiplos vetores na mesma string', () => {
    expect(scrubPii('user ana@x.com tel 11987654321 falhou')).toBe(
      'user [email] tel [number] falhou',
    );
  });

  it('não altera texto sem PII', () => {
    expect(scrubPii('Registro não encontrado.')).toBe(
      'Registro não encontrado.',
    );
  });

  it('passa undefined, null e vazio adiante, sem quebrar', () => {
    expect(scrubPii(undefined)).toBeUndefined();
    expect(scrubPii(null)).toBeUndefined();
    expect(scrubPii('')).toBe('');
  });
});
