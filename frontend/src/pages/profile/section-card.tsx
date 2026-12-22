import { useId } from 'react';
import type { ReactNode } from 'react';

interface SectionCardProps {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}

/** Uma seção do "Meu perfil": título, explicação e o conteúdo. */
export function SectionCard({
  title,
  description,
  children,
}: SectionCardProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-[18px]">
      <div className="flex flex-col gap-1 border-b border-surface-border pb-3.5">
        <h2
          id={id}
          className="font-heading text-xl leading-[1.3] font-semibold"
        >
          {title}
        </h2>
        {description && (
          <p className="text-sm leading-normal text-nav-text">{description}</p>
        )}
      </div>
      {children}
    </section>
  );
}
