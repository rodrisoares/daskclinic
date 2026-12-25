import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import type { FastifyRequest } from 'fastify';

const MB = 1024 * 1024;
/** O maior envio de imagem de todas as rotas: o logo. */
export const IMAGE_BODY_LIMIT = 2 * MB;

/** O corpo de um envio de imagem, ainda sem conferir. */
export class ImageUpload {
  /** `bytes` é `null` quando o envio passou do limite. */
  constructor(readonly bytes: Buffer | null) {}
}

/**
 * Lê o corpo até o fim e guarda só o que cabe. Responder no meio do envio
 * fecharia a conexão, e o navegador mostraria uma falha de rede no lugar do
 * erro.
 */
async function readImage(body: AsyncIterable<Buffer>): Promise<ImageUpload> {
  let chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of body) {
    size += chunk.length;
    if (size > IMAGE_BODY_LIMIT) chunks = [];
    else chunks.push(chunk);
  }
  return new ImageUpload(
    size > IMAGE_BODY_LIMIT ? null : Buffer.concat(chunks),
  );
}

/**
 * Ensina o Fastify a ler uma imagem. Só os envios (`PUT`) a aceitam: nas outras
 * rotas, ela continua sendo um formato recusado.
 */
export function registerImageParser(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(
      ['image/png', 'image/jpeg'],
      async (request: { method: string }, body: AsyncIterable<Buffer>) => {
        if (request.method !== 'PUT') {
          throw Object.assign(new Error('Formato de envio não aceito.'), {
            statusCode: 415,
          });
        }
        return readImage(body);
      },
    );
}

/** A imagem enviada, ou `null` se o corpo não for uma. */
export const UploadedImage = createParamDecorator(
  (_data: unknown, context: ExecutionContext): ImageUpload | null => {
    const { body } = context.switchToHttp().getRequest<FastifyRequest>();
    return body instanceof ImageUpload ? body : null;
  },
);
