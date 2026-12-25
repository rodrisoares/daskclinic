import { photoUrl } from '@/lib/images/person-photo';
import { useId } from 'react';
import { Link } from 'react-router';
import { useController } from 'react-hook-form';
import { z } from 'zod';
import { FieldError } from '@/components/form/field';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { WriteButton } from '@/components/subscription/write-button';
import { Notice } from '@/components/ui/notice';
import { UserAvatar } from '@/components/user-avatar';
import { useNotify } from '@/hooks/use-notify';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { ownershipApi } from '@/lib/ownership/ownership-api';
import type { OwnershipCandidate } from '@/lib/ownership/ownership-api';
import { useOwnershipAction } from '@/lib/ownership/use-ownership';
import { firstNameOf, initialsOf } from '@/lib/session/person';
import { useReadOnly } from '@/lib/subscription/read-only';
import { StageCard } from './ownership-parts';

const TEAM_PATH = '/app/administracao/usuarios';

const schema = z.object({
  memberId: z.string().min(1, 'Escolha para quem passar a titularidade.'),
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

/** Quem é titular escolhe outro dono e confirma com a senha. */
export function ChooseOwner({ owners }: { owners: OwnershipCandidate[] }) {
  const id = useId();
  const run = useOwnershipAction();
  const notify = useNotify();
  const { isReadOnly, isSupport } = useReadOnly();
  const form = useZodForm(schema, {
    memberId: owners.length === 1 ? owners[0].id : '',
    password: '',
  });
  const {
    field: { ref: fieldRef, value, onChange, onBlur },
    fieldState,
  } = useController({ control: form.control, name: 'memberId' });
  // Quem estava escolhido pode ter deixado de ser dono.
  const chosen = owners.find((owner) => owner.id === value);
  const invite = (
    <Link to={TEAM_PATH} className="text-link underline hover:no-underline">
      convide essa pessoa como dono(a) em Usuários
    </Link>
  );

  return (
    <StageCard title="Passar a titularidade">
      <p className="text-sm leading-[1.45] text-label">
        A titularidade só vai para alguém que já é dono. A pessoa recebe o
        pedido por e-mail e no sino e precisa aceitar. Até lá, nada muda.
      </p>
      {owners.length === 0 ? (
        <p className="text-sm leading-[1.45] text-label">
          Ainda não há outro dono na clínica. Primeiro {invite}; depois de ela
          aceitar, ela aparece aqui.
        </p>
      ) : (
        <Form
          form={form}
          className="gap-3.5"
          onSubmit={async ({ memberId, password }) => {
            const to = owners.find((owner) => owner.id === memberId);
            if (!to) {
              form.setError('memberId', {
                message: 'Escolha para quem passar a titularidade.',
              });
              return;
            }
            try {
              await run(() => ownershipApi.request(memberId, password));
              notify.success(
                `Pedido enviado a ${firstNameOf(to.name)} por e-mail e no sino.`,
              );
            } catch (error) {
              setPasswordError(form, error);
            }
          }}
        >
          <fieldset
            role="radiogroup"
            disabled={isReadOnly || isSupport}
            aria-invalid={fieldState.error ? true : undefined}
            aria-describedby={fieldState.error ? `${id}-error` : undefined}
            className="flex min-w-0 flex-col gap-2"
          >
            <legend className="mb-2 text-sm font-medium">1. Para quem</legend>
            {owners.map((owner, index) => (
              <label
                key={owner.id}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-button-secondary-border bg-button-secondary px-3.5 py-3 text-sm has-checked:border-brand has-checked:bg-info-soft has-checked:inset-ring has-checked:inset-ring-brand has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand"
              >
                <UserAvatar
                  initials={initialsOf(owner.name)}
                  color="cinza"
                  photo={photoUrl(owner.photo)}
                  className="size-9 text-[13px]"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="font-semibold wrap-anywhere">
                    {owner.name}
                  </span>
                  <span className="text-[13px] wrap-anywhere text-subtle">
                    Dono(a) ·{' '}
                    {owner.alsoAttends ? 'também atende' : 'não atende'} ·{' '}
                    {owner.email}
                  </span>
                </span>
                <input
                  type="radio"
                  ref={index === 0 ? fieldRef : undefined}
                  name={`${id}-owner`}
                  value={owner.id}
                  checked={value === owner.id}
                  onChange={() => onChange(owner.id)}
                  onBlur={onBlur}
                  className="size-5 flex-none accent-brand outline-none"
                />
              </label>
            ))}
            <FieldError
              id={`${id}-error`}
              message={fieldState.error?.message}
            />
            <p className="text-[13px] leading-[1.45] text-label">
              Quer passar para alguém de fora? Primeiro {invite}; depois de ela
              aceitar, ela aparece aqui.
            </p>
          </fieldset>
          {chosen && !chosen.twoFactorEnabled && (
            <Notice tone="warning">
              {chosen.name} está sem 2FA. Como titular controla o plano e os
              donos, vale ligar o 2FA em Meu perfil antes de aceitar.
            </Notice>
          )}
          <fieldset
            disabled={isReadOnly || isSupport}
            className="flex min-w-0 flex-col"
          >
            <legend className="mb-2 text-sm font-medium">
              2. Confirme que é você
            </legend>
            <PasswordField
              control={form.control}
              name="password"
              label="Sua senha"
              autoComplete="current-password"
              className="md:max-w-[360px]"
            />
          </fieldset>
          <WriteButton
            closedInSupport
            type="submit"
            icon="mail"
            loading={form.formState.isSubmitting}
            className="self-start max-md:h-auto max-md:min-h-12 max-md:w-full max-md:py-2 max-md:whitespace-normal"
          >
            {chosen
              ? `Enviar o pedido a ${firstNameOf(chosen.name)}`
              : 'Enviar o pedido'}
          </WriteButton>
        </Form>
      )}
    </StageCard>
  );
}
