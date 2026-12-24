import { StatusTag } from '@/components/ui/status-tag';
import type { LegalSection } from '@/lib/legal/legal-documents';

/** O texto de um documento, em seções. */
export function LegalText({
  sections,
  heading: Heading = 'h2',
}: {
  sections: (LegalSection & { isNew?: boolean })[];
  heading?: 'h2' | 'h3';
}) {
  return sections.map(({ title, paragraphs, isNew }, index) => (
    <section key={index} className="flex flex-col gap-2">
      {(title || isNew) && (
        <div className="flex flex-wrap items-center gap-2">
          {title && (
            <Heading className="text-[17px] leading-[1.35] font-semibold wrap-anywhere">
              {title}
            </Heading>
          )}
          {isNew && <StatusTag tone="info">Novo nesta versão</StatusTag>}
        </div>
      )}
      {paragraphs.map((text, line) => (
        <p
          key={line}
          className="text-[15px] leading-[1.65] wrap-anywhere text-label"
        >
          {text}
        </p>
      ))}
    </section>
  ));
}
