import type { ClinicRole } from '@/lib/session/session-api';
import { ROLE_NAMES } from '@/lib/team/people';

const ROLES: ClinicRole[] = ['RECEPTION', 'PROFESSIONAL', 'OWNER'];

interface RoleOptionsProps {
  label: string;
  value: ClinicRole;
  onChange: (role: ClinicRole) => void;
  /** Só quem é titular escolhe "Dono(a)". */
  ownerDisabled: boolean;
  professionalDetail: string;
  disabled?: boolean;
}

/** Os três papéis, lado a lado, com o que cada um faz. */
export function RoleOptions({
  label,
  value,
  onChange,
  ownerDisabled,
  professionalDetail,
  disabled,
}: RoleOptionsProps) {
  const details: Record<ClinicRole, string> = {
    RECEPTION: 'Agenda, pacientes e caixa.',
    PROFESSIONAL: professionalDetail,
    OWNER: 'Vê e configura tudo.',
  };
  return (
    <div
      role="group"
      aria-label={label}
      className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-3"
    >
      {ROLES.map((role) => (
        <button
          key={role}
          type="button"
          aria-pressed={role === value}
          disabled={disabled || (role === 'OWNER' && ownerDisabled)}
          onClick={() => onChange(role)}
          className="flex min-w-0 flex-col items-start gap-[3px] rounded-xl border border-button-secondary-border bg-button-secondary p-2.5 text-left text-sm disabled:cursor-not-allowed disabled:opacity-(--button-disabled-opacity) aria-pressed:border-brand aria-pressed:bg-info-soft aria-pressed:inset-ring aria-pressed:inset-ring-brand"
        >
          <span className="font-semibold">{ROLE_NAMES[role]}</span>
          <span className="text-xs leading-[1.35] text-subtle">
            {details[role]}
          </span>
        </button>
      ))}
    </div>
  );
}
