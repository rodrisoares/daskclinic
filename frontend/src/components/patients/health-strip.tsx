import type { ReactNode } from 'react';
import { Icon } from '@/components/icon';
import { WriteButton } from '@/components/subscription/write-button';
import {
  adviceText,
  allergiesText,
  CONTRAINDICATION_LABELS,
  HIDDEN_HEALTH,
} from '@/lib/patients/patient-texts';
import type { PatientView } from '@/lib/patients/patients-api';
import { joinNames } from '@/lib/session/person';
import { cn } from '@/lib/utils';

const STRIP =
  'flex items-start gap-2.5 rounded-[10px] border px-4 py-3 text-sm leading-[1.45]';

const Quiet = ({ children }: { children: ReactNode }) => (
  <div
    role="note"
    className="flex flex-wrap items-center gap-x-3 gap-y-1 px-1 text-[13px] leading-[1.45] text-subtle"
  >
    {children}
  </div>
);

/** A alergia em destaque, as contraindicações, ou que ninguém perguntou. */
export function HealthStrip({
  health,
  onFill,
}: {
  health: PatientView['health'];
  /** Quem só consulta não preenche. */
  onFill?: () => void;
}) {
  if (!health) {
    return (
      <Quiet>
        <Icon name="lock" size={14} strokeWidth={2} />
        <span>{HIDDEN_HEALTH}</span>
      </Quiet>
    );
  }
  const allergies = allergiesText(health);
  const contraindications = joinNames(
    health.contraindications.map((item) =>
      CONTRAINDICATION_LABELS[item].toLowerCase(),
    ),
  );
  const isNoneKnown = health.allergies.includes('NONE_KNOWN');

  if (allergies || contraindications) {
    return (
      <div
        role="note"
        className={cn(
          STRIP,
          allergies
            ? 'border-error-soft-border bg-error-soft text-error-soft-text'
            : 'border-warning-soft-border bg-warning-soft text-warning-soft-text',
        )}
      >
        <Icon name="alert" size={20} strokeWidth={2} />
        <div className="flex min-w-0 flex-wrap gap-x-4 gap-y-1 wrap-anywhere">
          {allergies && (
            <>
              <strong className="min-w-0 font-bold">
                Alergia: {allergies}.
              </strong>
              {adviceText(health.allergies) && (
                <span className="min-w-0">{adviceText(health.allergies)}</span>
              )}
              <span className="min-w-0 text-label">
                Contraindicações: {contraindications || 'nenhuma informada'}
              </span>
            </>
          )}
          {!allergies && (
            <>
              <strong className="min-w-0 font-bold">
                Contraindicações: {contraindications}.
              </strong>
              <span className="min-w-0 text-label">
                Alergias: {isNoneKnown ? 'nenhuma conhecida' : 'não informadas'}
              </span>
            </>
          )}
        </div>
      </div>
    );
  }
  if (isNoneKnown) {
    return (
      <Quiet>
        <Icon name="check" size={16} strokeWidth={2} />
        <span>
          Nenhuma alergia conhecida. Contraindicações: nenhuma informada
        </span>
      </Quiet>
    );
  }
  return (
    <Quiet>
      <span className="flex items-center gap-2.5">
        <Icon name="info" size={16} strokeWidth={2} />
        Alergias não informadas
      </span>
      {onFill && (
        <WriteButton
          variant="link"
          size="sm"
          className="-my-1.5 underline max-md:h-11"
          onClick={onFill}
        >
          Preencher
        </WriteButton>
      )}
    </Quiet>
  );
}
