import { StreamableFile } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { DomainException } from '../errors/domain.exception';
import { ErrorCode } from '../errors/error-codes';
import type { ImageUpload } from './image-upload';
import { stripJpegMetadata } from './jpeg-metadata';
import { stripPngMetadata } from './png-metadata';

export type ImageMimeType = 'image/png' | 'image/jpeg';

export interface ImageFile {
  bytes: Buffer;
  mimeType: string;
}

export const EXTENSION_OF: Readonly<Record<ImageMimeType, string>> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
};

/**
 * A imagem pronta para guardar, sem os metadados. O tipo vem dos primeiros bytes, e não do que o
 * navegador disse.
 */
export function acceptImage(
  upload: ImageUpload | null,
  maxBytes: number,
): { bytes: Buffer; mimeType: ImageMimeType } {
  if (upload && (!upload.bytes || upload.bytes.length > maxBytes)) {
    throw new DomainException({
      code: ErrorCode.FILE_TOO_LARGE,
      message: `A imagem passa de ${maxBytes / (1024 * 1024)} MB. Escolha uma menor.`,
      details: { maxBytes },
    });
  }
  const bytes = upload?.bytes;
  const png = bytes && stripPngMetadata(bytes);
  if (png) return { bytes: png, mimeType: 'image/png' };
  const jpeg = bytes && stripJpegMetadata(bytes);
  if (jpeg) return { bytes: jpeg, mimeType: 'image/jpeg' };
  throw new DomainException({
    code: ErrorCode.FILE_TYPE_INVALID,
    message: 'Este arquivo não é uma imagem PNG ou JPG.',
  });
}

/**
 * A resposta com uma imagem. O navegador só a guarda quando o endereço traz a
 * versão certa, que nunca muda de conteúdo.
 */
export function imageResponse(
  reply: FastifyReply,
  { bytes, mimeType }: ImageFile,
  isVersioned: boolean,
): StreamableFile {
  reply.headers({
    'cache-control': isVersioned
      ? 'private, max-age=86400, immutable'
      : 'private, no-cache',
    'x-content-type-options': 'nosniff',
    // O front fica em outra porta, ou outro subdomínio, do mesmo site.
    'cross-origin-resource-policy': 'same-site',
  });
  return new StreamableFile(bytes, { type: mimeType, length: bytes.length });
}
