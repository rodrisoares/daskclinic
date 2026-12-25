import { Injectable, Logger } from '@nestjs/common';

export const POSTAL_CODE_TIMEOUT_MS = 4_000;

export type PostalCodeAnswer =
  | {
      status: 'FOUND';
      /** Vazio num CEP que vale para a cidade inteira, como o bairro. */
      street: string;
      district: string;
      city: string;
      state: string;
    }
  | { status: 'NOT_FOUND' }
  | { status: 'UNAVAILABLE' };

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim().slice(0, 100) : '';

/**
 * O endereço de um CEP, pelo ViaCEP. Só o número do CEP sai daqui. Com o
 * serviço fora do ar, a pessoa preenche à mão.
 */
@Injectable()
export class PostalCodeService {
  private readonly logger = new Logger(PostalCodeService.name);

  async find(postalCode: string): Promise<PostalCodeAnswer> {
    let answer: Record<string, unknown>;
    try {
      const response = await fetch(
        `https://viacep.com.br/ws/${postalCode}/json/`,
        { signal: AbortSignal.timeout(POSTAL_CODE_TIMEOUT_MS) },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      answer = (await response.json()) as Record<string, unknown>;
      if (!answer.erro && !(text(answer.localidade) && text(answer.uf))) {
        throw new Error('resposta sem a cidade');
      }
    } catch (err: unknown) {
      this.logger.warn(
        `ViaCEP fora do ar: ${err instanceof Error ? err.message : String(err)}.`,
      );
      return { status: 'UNAVAILABLE' };
    }
    if (answer.erro) return { status: 'NOT_FOUND' };
    return {
      status: 'FOUND',
      street: text(answer.logradouro),
      district: text(answer.bairro),
      city: text(answer.localidade),
      state: text(answer.uf),
    };
  }
}
