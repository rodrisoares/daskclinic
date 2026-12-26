import type { ReactNode } from 'react';
import { SoonLink } from '@/components/soon-link';
import { WriteButton } from '@/components/subscription/write-button';
import { applyMask } from '@/lib/format/masks';
import {
  DUPLICATE_REASONS,
  guardianText,
  missingText,
} from '@/lib/patients/patient-texts';
import type { PatientRow } from '@/lib/patients/patients-api';
import { joinNames } from '@/lib/session/person';
import { cn } from '@/lib/utils';

const BOX =
  'flex flex-wrap items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-[13px] leading-[1.45]';

const Strong = ({ children }: { children: ReactNode }) => (
  <strong className="font-medium">{children}</strong>
);

/** O cadastro incompleto, o possível duplicado e o menor de idade. */
export function PatientNotices({
  patient,
  canEdit,
  showDuplicates = true,
  guardianPhone,
  onEdit,
}: {
  patient: Pick<
    PatientRow,
    'name' | 'missing' | 'duplicates' | 'isMinor' | 'guardian'
  >;
  canEdit: boolean;
  showDuplicates?: boolean;
  /** Onde cabe, o celular do responsável vai junto do nome. */
  guardianPhone?: string;
  onEdit: () => void;
}) {
  const { name, missing, duplicates, isMinor, guardian } = patient;
  return (
    <>
      {missing.length > 0 && (
        <div className={cn(BOX, 'bg-tag-warning-bg text-tag-warning-text')}>
          <span className="flex-[1_1_220px]">
            <Strong>Cadastro incompleto.</Strong> Falta: {missingText(missing)}.
          </span>
          {canEdit && (
            <WriteButton
              variant="link"
              size="sm"
              className="-my-1.5 text-current underline max-md:h-11"
              onClick={onEdit}
            >
              Completar agora
            </WriteButton>
          )}
        </div>
      )}
      {showDuplicates && duplicates.length > 0 && (
        <div
          className={cn(
            BOX,
            'border border-pro-laranja-ring bg-notice-laranja-bg text-notice-laranja-text',
          )}
        >
          <span className="flex-[1_1_220px] wrap-anywhere">
            <Strong>Possível duplicado:</Strong>{' '}
            {joinNames([name, ...duplicates.map((item) => item.name)])}{' '}
            {DUPLICATE_REASONS[duplicates[0].reason]}.
          </span>
          {canEdit && (
            <SoonLink className="font-medium text-current underline hover:no-underline max-md:py-2">
              Comparar e juntar
            </SoonLink>
          )}
        </div>
      )}
      {isMinor && guardian && (
        <div className={cn(BOX, 'bg-notice-lilas-bg text-notice-lilas-text')}>
          <span className="wrap-anywhere">
            <Strong>Menor de idade.</Strong> Responsável:{' '}
            {guardianText(guardian)}
            {guardianPhone && `, ${applyMask('phone', guardianPhone)}`}. O
            responsável assina os termos e recebe as mensagens.
          </span>
        </div>
      )}
    </>
  );
}
