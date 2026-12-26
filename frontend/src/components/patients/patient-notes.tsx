import { useState } from 'react';
import { Link } from 'react-router';
import { SoonLink } from '@/components/soon-link';
import { WriteButton } from '@/components/subscription/write-button';
import { useNotify } from '@/hooks/use-notify';
import { patientPath } from '@/lib/patients/paths';
import type { PatientOwner } from '@/lib/patients/patients-api';
import { usePatientActions } from '@/lib/patients/use-patients';
import { joinNames } from '@/lib/session/person';

const NOTE =
  'flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-3 py-2.5 text-[13px] leading-[1.45]';
const LINK = 'font-medium underline hover:no-underline max-md:py-2';

/** O CPF digitado já tem dono nesta clínica. */
export function CpfOwnerNote({ owner }: { owner: PatientOwner }) {
  const notify = useNotify();
  const { reactivate } = usePatientActions();
  const [busy, setBusy] = useState(false);
  return (
    <div
      role="alert"
      className={`${NOTE} bg-tag-danger-bg text-tag-danger-text`}
    >
      <span className="min-w-0 flex-[1_1_260px] wrap-anywhere">
        Este CPF já é de <strong>{owner.name}</strong>, nesta clínica
        {owner.isActive ? '. ' : ', com o cadastro inativo. '}
        Cada CPF só pode ter um cadastro.
      </span>
      {!owner.isActive && (
        <WriteButton
          variant="secondary"
          size="sm"
          loading={busy}
          loadingText="Reativando..."
          onClick={() => {
            setBusy(true);
            reactivate(owner.id)
              .then(() => notify.success(`${owner.name}: cadastro reativado.`))
              .catch(notify.apiError)
              .finally(() => setBusy(false));
          }}
        >
          Reativar
        </WriteButton>
      )}
      <Link to={patientPath(owner.id)} className={LINK}>
        Abrir o cadastro
      </Link>
    </div>
  );
}

const namesOf = (owners: PatientOwner[]) => (
  <strong>{joinNames(owners.map(({ name }) => name))}</strong>
);

/** O celular digitado já está em outro cadastro. Avisa, mas não impede. */
export function PhoneOwnersNote({
  owners,
  mode,
}: {
  owners: PatientOwner[];
  mode: 'quick' | 'full' | 'edit';
}) {
  if (mode === 'edit') {
    return (
      <div
        role="status"
        className={`${NOTE} border border-pro-laranja-ring bg-notice-laranja-bg text-notice-laranja-text`}
      >
        <span className="min-w-0 flex-[1_1_260px] wrap-anywhere">
          Este celular também é de {namesOf(owners)}. Se for a mesma pessoa,
          junte os cadastros em vez de completar este.
        </span>
        <SoonLink className="font-medium text-current max-md:py-2">
          Comparar
        </SoonLink>
      </div>
    );
  }
  return (
    <div
      role="status"
      className={`${NOTE} bg-tag-warning-bg text-tag-warning-text`}
    >
      <span className="min-w-0 wrap-anywhere">
        Esse celular já está em {namesOf(owners)}.{' '}
        {mode === 'quick'
          ? 'Se for outra pessoa da mesma família, pode cadastrar assim mesmo.'
          : 'Pode ser a mesma pessoa. Se não for, siga normalmente: o aviso não impede o cadastro.'}
      </span>
    </div>
  );
}
