import { Body, Controller, Module, Post } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { configureApp, createFastifyAdapter } from '../../app.factory';
import type { ErrorResponseBody } from '../errors/api-exception.filter';
import {
  fromFlatValidation,
  translateValidationMessage,
  validationExceptionFactory,
} from './validation-messages';

/** Os detalhes de uma recusa da validação. */
interface ValidationDetails {
  fields: Record<string, string[]>;
  validation: string[];
}

class ItemDto {
  @IsInt()
  @Max(10)
  qty!: number;
}

class ProbeDto {
  @IsEmail()
  email!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @IsOptional()
  @IsString({ message: 'Apelido precisa ser um texto.' })
  nickname?: string;

  @IsOptional()
  @ValidateNested({ each: true })
  @Type(() => ItemDto)
  items?: ItemDto[];

  @IsOptional()
  @IsInt()
  age?: number;
}

@Controller()
class ProbeController {
  @Post('probe')
  probe(@Body() dto: ProbeDto) {
    return { isDto: dto instanceof ProbeDto, dto };
  }
}

@Module({ controllers: [ProbeController] })
class ProbeModule {}

describe('translateValidationMessage', () => {
  it.each([
    ['email must be an email', 'email', 'E-mail inválido.'],
    [
      'password must be longer than or equal to 8 characters',
      'password',
      'Mínimo de 8 caracteres.',
    ],
    ['name should not be empty', 'name', 'Obrigatório.'],
    ['each value in ids must be a UUID', 'ids', 'Identificador inválido.'],
    ['property foo should not exist', 'foo', 'Campo não permitido.'],
    ['amount must not be greater than 99', 'amount', 'Máximo: 99.'],
  ])('%s', (raw, field, message) => {
    expect(translateValidationMessage(raw)).toEqual({
      field,
      message,
      translated: true,
    });
  });

  it('a mensagem própria do DTO passa como veio', () => {
    expect(
      translateValidationMessage('A data de nascimento é obrigatória.'),
    ).toEqual({
      field: null,
      message: 'A data de nascimento é obrigatória.',
      translated: false,
    });
  });
});

describe('validationExceptionFactory', () => {
  it('sem erros, a mensagem genérica', () => {
    const exception = validationExceptionFactory([]);

    expect(exception.getStatus()).toBe(400);
    expect(exception.message).toBe('Dados inválidos.');
    expect(exception.details).toEqual({ fields: {}, validation: [] });
  });
});

describe('fromFlatValidation', () => {
  it('traduz e agrupa pelo campo a lista plana', () => {
    expect(
      fromFlatValidation([
        'email must be an email',
        'Apelido precisa ser um texto.',
      ]),
    ).toEqual({
      message: 'email: E-mail inválido.',
      details: {
        fields: { email: ['E-mail inválido.'] },
        validation: [
          'email: E-mail inválido.',
          'Apelido precisa ser um texto.',
        ],
      },
    });
  });
});

/** A validação global da API, no formato comum de erro. */
describe('validação na API', () => {
  let app: NestFastifyApplication;

  const post = (payload: object) =>
    app.inject({ method: 'POST', url: '/api/probe', payload });

  beforeEach(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ProbeModule],
    }).compile();
    app = moduleRef.createNestApplication<NestFastifyApplication>(
      createFastifyAdapter(),
      { logger: false },
    );
    configureApp(app);
    await app.init();
    await app.getHttpAdapter().getInstance().ready();
  });

  afterEach(async () => {
    await app.close();
  });

  it('400 VALIDATION_ERROR: campo → mensagens, inclusive aninhados e as próprias do DTO', async () => {
    const res = await post({
      email: 'x',
      password: 'curta',
      nickname: 3,
      items: [{ qty: 50 }],
      extra: true,
    });

    expect(res.statusCode).toBe(400);
    const { error } = res.json<ErrorResponseBody>();
    const details = error.details as ValidationDetails;
    expect(error.code).toBe('VALIDATION_ERROR');
    // A primeira mensagem vai no topo, com o campo.
    expect(error.message).toBe('extra: Campo não permitido.');
    expect(details.fields).toEqual({
      email: ['E-mail inválido.'],
      password: ['Mínimo de 8 caracteres.'],
      nickname: ['Apelido precisa ser um texto.'],
      'items.0.qty': ['Máximo: 10.'],
      extra: ['Campo não permitido.'],
    });
    expect(details.validation).toContain('password: Mínimo de 8 caracteres.');
  });

  it('o corpo válido chega como o DTO, com os tipos dele', async () => {
    const res = await post({
      email: 'ana@clinica.com.br',
      password: 'senha-longa',
      age: 30,
    });

    expect(res.statusCode).toBe(201);
    expect(res.json()).toEqual({
      isDto: true,
      dto: { email: 'ana@clinica.com.br', password: 'senha-longa', age: 30 },
    });
  });

  it('o número em texto não passa como número', async () => {
    const res = await post({
      email: 'ana@clinica.com.br',
      password: 'senha-longa',
      age: '30',
    });

    expect(res.statusCode).toBe(400);
    expect(
      (res.json<ErrorResponseBody>().error.details as ValidationDetails).fields,
    ).toEqual({
      age: ['Deve ser um número inteiro.'],
    });
  });
});

describe('fromFlatValidation sem mensagens', () => {
  it('ainda diz que os dados são inválidos', () => {
    expect(fromFlatValidation([])).toEqual({
      message: 'Dados inválidos.',
      details: { fields: {}, validation: [] },
    });
  });
});
