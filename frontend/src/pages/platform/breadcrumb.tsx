import { Link } from 'react-router';
import { CLINICS_PATH } from '@/lib/platform/paths';

/** "Clínicas / Clínica Modelo", e mais um nível, se a tela for de dentro. */
export function ClinicsBreadcrumb({
  current,
  parent,
}: {
  current: string;
  parent?: { label: string; to: string };
}) {
  const link = 'font-medium text-link underline hover:no-underline';
  return (
    <nav aria-label="Você está em" className="text-[13px] text-subtle">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link to={CLINICS_PATH} className={link}>
            Clínicas
          </Link>
        </li>
        <li aria-hidden="true">/</li>
        {parent && (
          <>
            <li className="min-w-0 wrap-anywhere">
              <Link to={parent.to} className={link}>
                {parent.label}
              </Link>
            </li>
            <li aria-hidden="true">/</li>
          </>
        )}
        <li aria-current="page" className="min-w-0 wrap-anywhere">
          {current}
        </li>
      </ol>
    </nav>
  );
}
