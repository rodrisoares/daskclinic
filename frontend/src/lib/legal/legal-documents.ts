import {
  clockTime,
  dayOf,
  PLATFORM_TIME_ZONE,
} from '@/lib/notifications/notification-times';
import { formatDate } from '@/lib/format/format';
import type { LegalKind } from './legal-api';

/** O nome de cada documento e o endereço da página pública dele. */
export const LEGAL_DOCUMENTS: Record<
  LegalKind,
  { name: string; path: string }
> = {
  TERMS_OF_USE: { name: 'Termos de uso', path: '/termos-de-uso' },
  PRIVACY_POLICY: {
    name: 'Política de privacidade',
    path: '/politica-de-privacidade',
  },
  DATA_PROCESSING_AGREEMENT: {
    name: 'Contrato de tratamento de dados',
    path: '/contrato-de-tratamento-de-dados',
  },
};

export const isLegalPath = (pathname: string): boolean =>
  Object.values(LEGAL_DOCUMENTS).some(({ path }) => path === pathname);

const platformDay = (at: string | number) =>
  dayOf(clockTime(at, PLATFORM_TIME_ZONE));

/** O dia em que uma versão começa, no horário de Brasília: "22/12/2026". */
export const effectiveDate = (at: string): string =>
  formatDate(platformDay(at));

/** "vale desde hoje, 22/12/2026" ou "vale desde 22/12/2026" */
export function sinceEffective(at: string, now = Date.now()): string {
  const today = platformDay(at) === platformDay(now) ? 'hoje, ' : '';
  return `vale desde ${today}${effectiveDate(at)}`;
}

export interface LegalSection {
  title: string | null;
  paragraphs: string[];
}

/** O texto guardado, em seções. */
export function parseSections(body: string): LegalSection[] {
  const sections: LegalSection[] = [];
  for (const block of body.split(/\r?\n\s*\r?\n/)) {
    const text = block.trim();
    if (!text) continue;
    if (text.startsWith('## ')) {
      const [title, ...rest] = text.slice(3).split(/\r?\n/);
      sections.push({ title: title.trim(), paragraphs: [] });
      const below = rest.join(' ').trim();
      if (below) sections[sections.length - 1].paragraphs.push(below);
      continue;
    }
    if (sections.length === 0) sections.push({ title: null, paragraphs: [] });
    sections[sections.length - 1].paragraphs.push(text);
  }
  return sections;
}
