import { useId } from 'react';
import { AffixBox } from '@/components/form/affix-field';
import { CHECK } from '@/components/form/control-styles';
import { FieldError } from '@/components/form/field';
import { ProfessionalPill } from '@/components/professionals/professional-avatar';
import { Notice } from '@/components/ui/notice';
import { SectionCard } from '@/components/ui/section-card';
import { StatusTag } from '@/components/ui/status-tag';
import { formatMoney, onlyDigits } from '@/lib/format/format';
import type {
  performersDraft,
  PerformerValues,
} from '@/lib/services/performers';
import { priceText } from '@/lib/services/service-texts';
import type { ServicePerformer } from '@/lib/services/services-api';

type Draft = ReturnType<typeof performersDraft>;

/** O que foi digitado, em centavos: os dois últimos números são eles. */
const toCents = (typed: string): number | null => {
  const digits = onlyDigits(typed)
    .replace(/^0+(?=\d)/, '')
    .slice(0, 10);
  return digits === '' ? null : Number(digits);
};
/** Sem o "R$", que já está na caixa. */
const amount = (cents: number) => formatMoney(cents).replace(/^R\$\s*/, '');

function PerformerRow({
  person,
  values,
  errors,
  defaults,
  onChange,
}: Draft['people'][number] & {
  defaults: { priceCents: number | null; durationMinutes: string };
  onChange: (next: Partial<PerformerValues>) => void;
}) {
  const id = useId();
  const { performs, priceCents, durationMinutes } = values;
  const field = 'flex min-w-0 flex-col gap-1';
  const label = 'text-[13px] text-label';
  return (
    <li className="grid grid-cols-2 items-start gap-2.5 border-t border-overlay-divider py-2.5 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,1fr)]">
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 has-disabled:cursor-not-allowed max-md:col-span-2 md:mt-[23px] md:min-h-10">
        <input
          type="checkbox"
          checked={performs}
          onChange={({ target }) => onChange({ performs: target.checked })}
          className={CHECK}
        />
        <ProfessionalPill professional={person} />
      </label>
      <div className={field}>
        <label htmlFor={`${id}-price`} className={label}>
          Preço próprio
          <span className="sr-only"> de {person.displayName}</span>
        </label>
        <AffixBox
          id={`${id}-price`}
          prefix="R$"
          inputMode="numeric"
          disabled={!performs}
          value={performs && priceCents !== null ? amount(priceCents) : ''}
          placeholder={
            performs && defaults.priceCents !== null
              ? amount(defaults.priceCents)
              : ''
          }
          aria-invalid={errors.price ? true : undefined}
          aria-describedby={errors.price ? `${id}-price-error` : undefined}
          onChange={({ target }) =>
            onChange({ priceCents: toCents(target.value) })
          }
        />
        <FieldError id={`${id}-price-error`} message={errors.price} />
      </div>
      <div className={field}>
        <label htmlFor={`${id}-duration`} className={label}>
          Duração própria
          <span className="sr-only"> de {person.displayName}</span>
        </label>
        <AffixBox
          id={`${id}-duration`}
          suffix="min"
          inputMode="numeric"
          disabled={!performs}
          value={performs ? durationMinutes : ''}
          placeholder={performs ? defaults.durationMinutes : ''}
          aria-invalid={errors.duration ? true : undefined}
          aria-describedby={
            errors.duration ? `${id}-duration-error` : undefined
          }
          onChange={({ target }) =>
            onChange({
              durationMinutes: onlyDigits(target.value)
                .replace(/^0+(?=\d)/, '')
                .slice(0, 3),
            })
          }
        />
        <FieldError id={`${id}-duration-error`} message={errors.duration} />
      </div>
    </li>
  );
}

/** Quem faz o serviço, com o preço e a duração de cada pessoa. */
export function PerformersCard({
  draft: { people, performing },
  defaults,
  readOnly,
  onChange,
}: {
  draft: Draft;
  /** O preço e a duração do serviço, como estão na tela. */
  defaults: { priceCents: number | null; durationMinutes: string };
  readOnly: boolean;
  onChange: (person: ServicePerformer, next: PerformerValues) => void;
}) {
  return (
    <SectionCard
      icon="patients"
      title="Quem realiza, e por quanto"
      subtitle="Marque quem faz o serviço: só dá para agendar com quem está marcado. Preço e duração próprios são opcionais; em branco, vale o padrão."
    >
      {people.length === 0 ? (
        <p className="text-sm text-label">
          Ninguém tem agenda na clínica ainda. Quem atende aparece aqui.
        </p>
      ) : (
        <fieldset disabled={readOnly} className="min-w-0">
          <legend className="sr-only">Quem realiza o serviço</legend>
          <ul>
            {people.map(({ person, values, errors }) => (
              <PerformerRow
                key={person.id}
                {...{ person, values, errors, defaults }}
                onChange={(next) => onChange(person, { ...values, ...next })}
              />
            ))}
          </ul>
        </fieldset>
      )}
      {performing.length === 0 ? (
        <Notice tone="warning">
          Ninguém marcado: assim, o serviço não pode ser agendado.
        </Notice>
      ) : (
        <div className="flex flex-col gap-1.5 rounded-xl border border-surface-border bg-surface-raised p-3">
          <h3 className="text-[13px] font-semibold">
            O que a agenda, o link, a cobrança e o orçamento vão usar
          </h3>
          <ul className="flex flex-col gap-1">
            {performing.map(({ person, values }) => {
              const cents = values.priceCents ?? defaults.priceCents;
              const minutes =
                values.durationMinutes || defaults.durationMinutes;
              return (
                <li
                  key={person.id}
                  className="flex flex-wrap justify-between gap-x-2.5 text-sm"
                >
                  <span className="min-w-0 wrap-anywhere">
                    {person.displayName}
                  </span>
                  <span className="tabular-nums">
                    <strong className="font-semibold">
                      {cents === null ? '—' : priceText(cents)}
                    </strong>{' '}
                    · {minutes || '—'} min
                    {(values.priceCents !== null ||
                      values.durationMinutes !== '') && (
                      <StatusTag tone="info" className="ml-1.5 px-2 py-0.5">
                        próprio
                      </StatusTag>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </SectionCard>
  );
}
