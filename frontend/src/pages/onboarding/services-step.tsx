import { useEffect, useRef } from 'react';
import { AffixBox } from '@/components/form/affix-field';
import { CHECK, CONTROL } from '@/components/form/control-styles';
import { FieldError } from '@/components/form/field';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { StatusTag } from '@/components/ui/status-tag';
import { formatCents, parseMoney } from '@/lib/format/format';
import { cleanDuration, offeredText } from '@/lib/onboarding/onboarding-drafts';
import type { RowErrors, ServiceRow } from '@/lib/onboarding/onboarding-drafts';
import type { ClinicType } from '@/lib/platform/clinics-api';
import { CLINIC_TYPES } from '@/lib/platform/clinic-texts';
import { cn } from '@/lib/utils';

function Row({
  row: { key, name, duration, price, isOffered },
  errors = {},
  onChange,
}: {
  row: ServiceRow;
  errors?: RowErrors<string>[string];
  onChange: (changes: Partial<ServiceRow>) => void;
}) {
  const shown = name.trim() || 'este serviço';
  const attributes = (field: string) => ({
    'aria-invalid': errors[field] ? (true as const) : undefined,
    'aria-describedby': errors[field] ? `${key}-${field}` : undefined,
  });
  return (
    <li
      data-row={key}
      className="flex flex-col gap-1.5 border-t border-overlay-divider px-3.5 py-2.5 first:border-t-0 md:py-2"
    >
      <div
        className={cn(
          'flex flex-wrap items-center gap-2.5',
          !isOffered && 'opacity-60',
        )}
      >
        <label className="flex items-center self-stretch pr-1">
          <input
            type="checkbox"
            checked={isOffered}
            aria-label={`Oferecer ${shown}`}
            onChange={({ target }) => onChange({ isOffered: target.checked })}
            className={CHECK}
          />
        </label>
        <input
          {...attributes('name')}
          type="text"
          autoComplete="off"
          maxLength={120}
          value={name}
          aria-label="Nome do serviço"
          onChange={({ target }) => onChange({ name: target.value })}
          className={cn(
            CONTROL,
            'min-w-0 flex-1 basis-0 md:h-[38px] md:text-sm',
          )}
        />
        <span className="flex gap-2.5 max-sm:basis-full min-[360px]:max-sm:pl-8">
          <AffixBox
            {...attributes('duration')}
            suffix="min"
            inputMode="numeric"
            value={duration}
            aria-label={`Duração de ${shown}, em minutos`}
            onChange={({ target }) =>
              onChange({ duration: cleanDuration(target.value) })
            }
            className="w-[92px] flex-none md:h-[38px]"
          />
          <AffixBox
            {...attributes('price')}
            prefix="R$"
            inputMode="decimal"
            value={price}
            aria-label={`Preço de ${shown}`}
            onChange={({ target }) =>
              onChange({ price: target.value.replace(/[^\d.,]/g, '') })
            }
            onBlur={() => {
              const cents = parseMoney(price);
              if (cents !== null) onChange({ price: formatCents(cents) });
            }}
            className="sm:w-[128px] md:h-[38px]"
          />
        </span>
      </div>
      {['name', 'duration', 'price'].map((field) => (
        <FieldError
          key={field}
          id={`${key}-${field}`}
          message={errors[field]}
        />
      ))}
    </li>
  );
}

export function ServicesStep({
  type,
  rows,
  errors,
  onChange,
}: {
  type: ClinicType | null;
  rows: ServiceRow[];
  errors: RowErrors<string>;
  onChange: (rows: ServiceRow[]) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const added = useRef<string | null>(null);
  // A linha nova recebe o foco, pronta para digitar o nome.
  useEffect(() => {
    if (!added.current) return;
    list.current
      ?.querySelector<HTMLInputElement>(
        `[data-row="${added.current}"] input[type="text"]`,
      )
      ?.focus();
    added.current = null;
  }, [rows]);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2.5">
        {type && <StatusTag tone="info">{CLINIC_TYPES[type]}</StatusTag>}
        <span role="status" className="text-[13px] text-label">
          {offeredText(rows)}
        </span>
      </div>
      {rows.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-surface-border">
          <div
            aria-hidden="true"
            className="flex gap-2.5 border-b border-overlay-divider bg-surface-raised px-3.5 py-2 text-xs font-medium text-label max-sm:hidden"
          >
            <span className="w-[22px]" />
            <span className="flex-1">Serviço</span>
            <span className="w-[92px]">Duração</span>
            <span className="w-[128px]">Preço</span>
          </div>
          <ul ref={list}>
            {rows.map((row) => (
              <Row
                key={row.key}
                row={row}
                errors={errors[row.key]}
                onChange={(changes) =>
                  onChange(
                    rows.map((other) =>
                      other.key === row.key ? { ...other, ...changes } : other,
                    ),
                  )
                }
              />
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2.5">
        <Button
          variant="secondary"
          size="sm"
          className="max-md:h-11"
          onClick={() => {
            const key = crypto.randomUUID();
            added.current = key;
            onChange([
              ...rows,
              {
                ...{ key, name: '', duration: '30', price: '0,00' },
                ...{ isOffered: true, showOnline: true },
              },
            ]);
          }}
        >
          <Icon name="plus" size={16} strokeWidth={2} />
          Adicionar serviço
        </Button>
        <span className="text-[13px] text-subtle">
          Preços e durações são sugestões. Tudo pode mudar depois em
          Configurações › Serviços.
        </span>
      </div>
    </>
  );
}
