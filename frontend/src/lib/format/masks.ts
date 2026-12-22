import { onlyDigits } from './format';

export type MaskName = 'cpf' | 'cnpj' | 'phone' | 'cep' | 'date';

interface Mask {
  /** Tira o que não faz parte do valor. */
  clean: (text: string) => string;
  /** `#` é um caractere do valor; o resto entra sozinho. */
  pattern: (value: string) => string;
  placeholder: string;
  inputMode: 'numeric' | 'tel' | 'text';
}

/**
 * O 55 do Brasil, de quem cola o número do WhatsApp, sai. Com 12 números e sem o
 * "+", o 55 pode ser o DDD de Santa Maria com um número a mais, então fica.
 */
function cleanPhone(text: string): string {
  const digits = onlyDigits(text);
  const hasCountry =
    digits.startsWith('55') &&
    (digits.length === 13 || (digits.length === 12 && text.includes('+')));
  return hasCountry ? digits.slice(2) : digits;
}

export const MASKS: Record<MaskName, Mask> = {
  cpf: {
    clean: onlyDigits,
    pattern: () => '###.###.###-##',
    placeholder: '000.000.000-00',
    inputMode: 'numeric',
  },
  // Desde julho de 2026, um CNPJ novo pode ter letras nas 12 primeiras posições.
  cnpj: {
    clean: (text) => text.toUpperCase().replace(/[^0-9A-Z]/g, ''),
    pattern: () => '##.###.###/####-##',
    placeholder: '00.000.000/0000-00',
    inputMode: 'text',
  },
  phone: {
    clean: cleanPhone,
    pattern: (value) =>
      value.length > 10 ? '(##) #####-####' : '(##) ####-####',
    placeholder: '(11) 90000-0000',
    inputMode: 'tel',
  },
  cep: {
    clean: onlyDigits,
    pattern: () => '#####-###',
    placeholder: '00000-000',
    inputMode: 'numeric',
  },
  date: {
    clean: onlyDigits,
    pattern: () => '##/##/####',
    placeholder: 'dd/mm/aaaa',
    inputMode: 'numeric',
  },
};

/** Põe a máscara no que já foi digitado. O que passa do tamanho é cortado. */
export function applyMask(name: MaskName, text: string): string {
  const mask = MASKS[name];
  const value = mask.clean(text);
  let next = 0;
  let result = '';
  for (const char of mask.pattern(value)) {
    if (next >= value.length) break;
    result += char === '#' ? value[next++] : char;
  }
  return result;
}

/** O valor sem a máscara, como vai para a API. */
export function removeMask(name: MaskName, text: string): string {
  const mask = MASKS[name];
  const value = mask.clean(text);
  return value.slice(0, mask.pattern(value).split('#').length - 1);
}

/**
 * Onde o cursor fica depois da máscara: logo após os mesmos caracteres que
 * estavam antes dele. Sem isso, corrigir o meio do CPF joga o cursor para o fim.
 */
export function caretAfterMask(
  name: MaskName,
  masked: string,
  textBeforeCaret: string,
): number {
  let left = MASKS[name].clean(textBeforeCaret).length;
  let position = 0;
  while (position < masked.length && left > 0) {
    if (MASKS[name].clean(masked[position])) left--;
    position++;
  }
  return position;
}
