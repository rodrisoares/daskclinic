import { Link } from 'react-router';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { buttonStyles } from '@/components/ui/button-styles';
import { StatusTag } from '@/components/ui/status-tag';
import { attentionCards } from '@/lib/platform/clinic-texts';
import type { AttentionCard } from '@/lib/platform/clinic-texts';
import type { ClinicsAttention } from '@/lib/platform/clinics-api';
import { clinicPath } from '@/lib/platform/paths';
import { cn } from '@/lib/utils';

/** "Para agir agora". Sem nenhum caso, não aparece. */
export function AttentionSection({
  attention,
  now,
  onPick,
}: {
  attention: ClinicsAttention;
  now: number;
  onPick: (id: AttentionCard['id']) => void;
}) {
  const cards = attentionCards(attention, now);
  if (cards.length === 0) return null;
  return (
    <section aria-labelledby="para-agir" className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2
          id="para-agir"
          className="font-heading text-[17px] leading-[1.3] font-semibold"
        >
          Para agir agora
        </h2>
        <span className="text-[13px] text-subtle">
          Cada cartão filtra a lista abaixo.
        </span>
      </div>
      <ul className="grid grid-cols-1 gap-3 @min-[560px]:grid-cols-2 @min-[960px]:grid-cols-4">
        {cards.map((card) => (
          <li
            key={card.id}
            className={cn(
              'flex min-w-0 flex-col items-start gap-2 rounded-[14px] border border-t-4 border-surface-border bg-surface p-3.5',
              card.tone === 'error' ? 'border-t-error' : 'border-t-brand',
            )}
          >
            <StatusTag tone={card.tone === 'error' ? 'danger' : 'info'}>
              <Icon name={card.icon} size={14} strokeWidth={2.2} />
              {card.tag}
            </StatusTag>
            <h3 className="text-[15px] leading-[1.3] font-semibold">
              {card.title}
            </h3>
            <p className="text-[13px] leading-[1.45] wrap-anywhere text-nav-text">
              {card.text}
            </p>
            {card.clinicId ? (
              <Link
                to={clinicPath(card.clinicId)}
                className={cn(
                  buttonStyles({ variant: 'secondary', size: 'sm' }),
                  'mt-auto max-md:h-11',
                )}
              >
                {card.action}
              </Link>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                className="mt-auto max-md:h-11"
                onClick={() => onPick(card.id)}
              >
                {card.action}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
