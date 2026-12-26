import { activeClinicOf } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';

/** O que a pessoa pode fazer nos pacientes. Quem recusa de verdade é a API. */
export function usePatientAccess() {
  const { session } = useSession();
  const role = activeClinicOf(session)?.role;
  return {
    /** Cadastrar, editar, desativar e ver o saldo. O profissional só consulta. */
    canEdit: role === 'OWNER' || role === 'RECEPTION',
    /** Renomear e apagar etiquetas e juntar cadastros. */
    isOwner: role === 'OWNER',
    isSupport: session?.support != null,
  };
}
