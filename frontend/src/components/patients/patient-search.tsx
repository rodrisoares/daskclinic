import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { CONTROL } from '@/components/form/control-styles';
import { Icon } from '@/components/icon';
import { Spinner } from '@/components/ui/spinner';
import { StatusTag } from '@/components/ui/status-tag';
import { UserAvatar } from '@/components/user-avatar';
import { useDebounced } from '@/hooks/use-debounced';
import { applyMask } from '@/lib/format/masks';
import { ageText } from '@/lib/patients/patient-texts';
import type { PatientSuggestion } from '@/lib/patients/patients-api';
import { canSuggest, usePatientSuggestions } from '@/lib/patients/use-patients';
import { initialsOf, personColor } from '@/lib/session/person';
import { cn } from '@/lib/utils';

const WAIT_MS = 250;

/** "(11) 99320-4410 · 34 anos". */
const detailsOf = ({ contactPhone, cpf, age }: PatientSuggestion): string =>
  [
    contactPhone && applyMask('phone', contactPhone),
    cpf && applyMask('cpf', cpf),
    age !== null && ageText(age),
  ]
    .filter(Boolean)
    .join(' · ');

interface PatientSearchProps {
  label: string;
  placeholder: string;
  /** Na barra do topo, as sugestões flutuam. Num formulário, ficam no lugar. */
  floating?: boolean;
  adultsOnly?: true;
  /** Quem não pode ser escolhido, como a própria pessoa. */
  exceptId?: string;
  onPick: (patient: PatientSuggestion) => void;
  /** O Enter sem escolher ninguém. */
  onSubmit?: (text: string) => void;
  /** Embaixo de "Nenhum paciente encontrado". */
  emptyAction?: (close: () => void) => ReactNode;
  autoFocus?: boolean;
}

/**
 * A busca que sugere pacientes enquanto a pessoa digita. As setas andam pelas
 * sugestões, o Enter escolhe, e o Esc as fecha.
 */
export function PatientSearch({
  label,
  placeholder,
  floating = false,
  adultsOnly,
  exceptId,
  onPick,
  onSubmit,
  emptyAction,
  autoFocus,
}: PatientSearchProps) {
  const id = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const settled = useDebounced(text, WAIT_MS);
  const query = usePatientSuggestions(settled, {
    ...(adultsOnly && { adultsOnly }),
    ...(exceptId && { exceptId }),
  });

  const isWaiting = settled !== text || query.isPending;
  const patients = isWaiting ? [] : (query.data?.patients ?? []);
  const shown = open && canSuggest(text);
  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  const reset = () => {
    setText('');
    close();
  };
  const pick = (patient: PatientSuggestion) => {
    reset();
    onPick(patient);
  };
  const optionId = (index: number) => `${id}-option-${index}`;

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape' && shown) {
      // O Esc fecha só as sugestões, e não a janela de fora.
      event.preventDefault();
      event.stopPropagation();
      close();
      return;
    }
    if (event.key === 'Enter') {
      event.preventDefault();
      if (shown && active >= 0 && patients[active]) {
        pick(patients[active]);
      } else if (onSubmit && text.trim()) {
        const search = text.trim();
        reset();
        onSubmit(search);
      }
      return;
    }
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    if (!shown) {
      setOpen(true);
      return;
    }
    if (patients.length === 0) return;
    const next = active + step;
    setActive(next < 0 ? patients.length - 1 : next % patients.length);
  };

  const isEmpty = !isWaiting && !query.isError && patients.length === 0;
  const listbox = (
    <ul
      id={`${id}-list`}
      role="listbox"
      aria-label="Pacientes sugeridos"
      className="flex flex-col gap-0.5"
    >
      {patients.map((patient, index) => (
        <li
          key={patient.id}
          id={optionId(index)}
          role="option"
          aria-selected={index === active}
          ref={
            index === active
              ? (row) => row?.scrollIntoView?.({ block: 'nearest' })
              : undefined
          }
          // O clique não tira o foco do campo antes de a escolha valer.
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => pick(patient)}
          className={cn(
            'flex min-h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-left',
            index === active ? 'bg-surface-active' : 'hover:bg-surface-hover',
          )}
        >
          <UserAvatar
            initials={initialsOf(patient.name)}
            color={personColor(patient.id)}
          />
          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="text-sm font-medium wrap-anywhere">
              {patient.name}
            </span>
            <span className="text-xs text-subtle">{detailsOf(patient)}</span>
          </span>
          {!patient.isActive && <StatusTag>Inativo</StatusTag>}
        </li>
      ))}
    </ul>
  );

  return (
    <div
      className="relative flex min-w-0 flex-1 flex-col gap-1.5"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <div
        className={
          floating
            ? 'flex h-[38px] min-w-0 items-center gap-2 rounded-md bg-search px-3 text-muted-foreground ring-1 ring-input-border ring-inset focus-within:ring-2 focus-within:ring-ring'
            : 'relative flex min-w-0 flex-col gap-1.5'
        }
      >
        {floating && <Icon name="search" size={16} />}
        <label
          htmlFor={id}
          className={floating ? 'sr-only' : 'text-sm font-medium text-label'}
        >
          {label}
        </label>
        <input
          id={id}
          type="search"
          role="combobox"
          aria-expanded={shown}
          aria-controls={shown ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={
            shown && active >= 0 && patients[active]
              ? optionId(active)
              : undefined
          }
          autoComplete="off"
          autoFocus={autoFocus}
          value={text}
          maxLength={100}
          placeholder={placeholder}
          onChange={(event) => {
            setText(event.target.value);
            setActive(-1);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          className={
            floating
              ? 'min-w-0 flex-1 bg-transparent text-sm text-ellipsis text-foreground outline-none placeholder:text-muted-foreground'
              : cn(CONTROL, 'text-ellipsis placeholder:text-placeholder')
          }
        />
      </div>
      {shown && (
        <div
          className={cn(
            'rounded-xl border border-overlay-border bg-surface-overlay p-1.5 text-sm text-foreground',
            floating &&
              'absolute inset-x-0 top-full z-50 mt-1.5 max-h-[min(460px,calc(100dvh-90px))] min-w-[340px] overflow-y-auto shadow-overlay',
          )}
        >
          {listbox}
          <div role="status" className="empty:hidden">
            {isWaiting && (
              <span className="flex min-h-11 items-center gap-2 px-2.5 text-[13px] text-subtle">
                <Spinner />
                Buscando...
              </span>
            )}
            {!isWaiting && query.isError && (
              <span className="flex min-h-11 items-center px-2.5 text-[13px] text-error-text">
                Não foi possível buscar agora. Tente de novo em instantes.
              </span>
            )}
            {isEmpty && (
              <span className="flex min-h-11 items-center px-2.5 text-[13px] text-subtle">
                Nenhum paciente encontrado
              </span>
            )}
          </div>
          {isEmpty && emptyAction?.(reset)}
        </div>
      )}
    </div>
  );
}
