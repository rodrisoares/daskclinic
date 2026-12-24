import { Link } from 'react-router';
import { CLINICS_PATH } from '@/lib/platform/paths';

/** "Clínicas / Clínica Modelo" */
export function ClinicsBreadcrumb({ current }: { current: string }) {
  return (
    <nav aria-label="Você está em" className="text-[13px] text-subtle">
      <ol className="flex flex-wrap items-center gap-1.5">
        <li>
          <Link
            to={CLINICS_PATH}
            className="font-medium text-link underline hover:no-underline"
          >
            Clínicas
          </Link>
        </li>
        <li aria-hidden="true">/</li>
        <li aria-current="page" className="min-w-0 wrap-anywhere">
          {current}
        </li>
      </ol>
    </nav>
  );
}
