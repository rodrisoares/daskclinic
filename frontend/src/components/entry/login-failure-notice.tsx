import { Link } from 'react-router';
import { Notice } from '@/components/ui/notice';
import { ENTRY } from '@/lib/navigation/entry-paths';
import type { LoginFailure } from '@/lib/session/login-refusal';

/** A senha recusada, com as tentativas que restam ou como criar outra. */
export function LoginFailureNotice({
  failure: { title, detail, locked },
  email,
}: {
  failure: LoginFailure;
  email: string;
}) {
  return (
    <Notice tone="error" className="rounded-xl px-3.5 py-3 text-sm">
      <strong className="font-semibold">{title}</strong>
      {detail && ` ${detail}`}
      {locked && (
        <Link
          to={ENTRY.forgotPassword}
          state={{ email }}
          className="mt-1 block font-medium text-inherit underline hover:no-underline"
        >
          Criar uma senha nova
        </Link>
      )}
    </Notice>
  );
}
