import type { NestFastifyApplication } from '@nestjs/platform-fastify';

export const CSP_REPORT_CONTENT_TYPE = 'application/csp-report';
/** Um aviso tem 1 ou 2 KB. */
const CSP_REPORT_BODY_LIMIT = 16 * 1024;

/**
 * Ensina o Fastify a ler o aviso de CSP, que o navegador manda com um tipo de
 * conteúdo próprio. Um corpo que não é JSON vira vazio, e a rota o ignora.
 */
export function registerCspReportParser(app: NestFastifyApplication): void {
  app
    .getHttpAdapter()
    .getInstance()
    .addContentTypeParser(
      CSP_REPORT_CONTENT_TYPE,
      { parseAs: 'string', bodyLimit: CSP_REPORT_BODY_LIMIT },
      (_request, body, done) => {
        let parsed: unknown = null;
        try {
          parsed = JSON.parse(String(body));
        } catch {
          // Fica vazio.
        }
        done(null, parsed);
      },
    );
}
