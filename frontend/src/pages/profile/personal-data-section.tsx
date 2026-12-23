import { useEffect, useId, useState } from 'react';
import { z } from 'zod';
import { CONTROL } from '@/components/form/control-styles';
import { FieldHint } from '@/components/form/field';
import { Form } from '@/components/form/form';
import { MaskedField, TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { UnsavedGuard } from '@/components/ui/unsaved-guard';
import { UserAvatar } from '@/components/user-avatar';
import { useNotify } from '@/hooks/use-notify';
import { accountApi } from '@/lib/account/account-api';
import { applyMask } from '@/lib/format/masks';
import { cellPhone, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { usePerson, useSession } from '@/lib/session/session';
import type { SessionView } from '@/lib/session/session-api';
import { cn } from '@/lib/utils';
import { ClinicsTable } from './clinics-table';
import { EmailChangeDialog } from './email-change-dialog';
import { SectionCard } from './section-card';
import { useEmailChange } from './use-email-change';

const schema = z.object({
  name: requiredText('Digite o seu nome.', 120),
  phone: cellPhone(),
});

const toValues = ({
  name,
  phone,
}: Pick<SessionView['user'], 'name' | 'phone'>) => ({
  name,
  phone: applyMask('phone', phone ?? ''),
});

/** O e-mail de acesso, só para ler, e a troca dele. */
function AccessEmail({
  current,
  onGuardChange,
}: {
  current: string;
  onGuardChange: (guards: boolean) => void;
}) {
  const id = useId();
  const change = useEmailChange();
  const { pending } = change;
  const [open, setOpen] = useState(false);
  /** Cada abertura começa com os campos vazios. */
  const [opening, setOpening] = useState(0);
  const show = () => {
    setOpening((count) => count + 1);
    setOpen(true);
  };

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1.5">
        <label htmlFor={id} className="text-sm font-medium text-label">
          E-mail de acesso
        </label>
        <div className="flex gap-2 max-md:flex-col">
          <input
            id={id}
            type="email"
            readOnly
            value={current}
            aria-describedby={`${id}-hint`}
            className={cn(
              CONTROL,
              'min-w-0 flex-1 bg-input-disabled text-subtle max-md:flex-none',
            )}
          />
          {!pending && (
            // Até a resposta chegar, só guarda o lugar: a tela não pula.
            <Button
              variant="secondary"
              className={cn(change.loading && 'invisible')}
              disabled={change.loading}
              aria-hidden={change.loading || undefined}
              onClick={show}
            >
              Trocar e-mail
            </Button>
          )}
        </div>
        <FieldHint id={`${id}-hint`}>
          Para trocar, mandamos um código para o e-mail novo. Até você
          confirmar, vale o atual.
        </FieldHint>
      </div>
      <div role="status" className="empty:hidden">
        {pending && (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2.5 rounded-xl border border-warning-soft-border bg-warning-strong px-3.5 py-3">
            <Icon
              name="clock"
              size={20}
              strokeWidth={2}
              className="text-warning-strong-text"
            />
            <p className="min-w-0 flex-[1_1_260px] text-sm leading-normal wrap-anywhere">
              <strong className="font-semibold">
                Aguardando confirmação: {pending.newEmail}.
              </strong>{' '}
              Até você digitar o código enviado para ele, o e-mail de acesso
              continua sendo {current}.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button variant="secondary" size="md" onClick={show}>
                Digitar o código
              </Button>
              <Button
                variant="link"
                size="md"
                className="underline"
                loading={change.canceling}
                onClick={() => void change.cancel()}
              >
                Cancelar a troca
              </Button>
            </div>
          </div>
        )}
      </div>
      {opening > 0 && (
        <EmailChangeDialog
          key={opening}
          open={open}
          onClose={() => setOpen(false)}
          change={change}
          onGuardChange={onGuardChange}
        />
      )}
    </>
  );
}

function PersonalData({ session }: { session: SessionView }) {
  const { refreshed } = useSession();
  const { initials, color } = usePerson();
  const notify = useNotify();
  const { name: savedName, phone: savedPhone } = session.user;
  const form = useZodForm(schema, toValues(session.user));
  const { reset } = form;
  const { isDirty, dirtyFields, isSubmitting } = form.formState;
  // O que outra aba salvou aparece nos campos em que a pessoa não mexeu.
  useEffect(() => {
    reset(toValues({ name: savedName, phone: savedPhone }), {
      keepDirtyValues: true,
      keepErrors: true,
      keepIsSubmitted: true,
    });
  }, [reset, savedName, savedPhone]);
  /** A janela do e-mail pergunta por ela, e só cabe uma pergunta por vez. */
  const [emailGuards, setEmailGuards] = useState(false);

  return (
    <SectionCard
      title="Dados pessoais"
      description="Como você aparece para a equipe e como a DaskClinic fala com você."
    >
      <UserAvatar
        initials={initials}
        color={color}
        className="size-[72px] font-heading text-2xl"
      />
      <Form
        form={form}
        className="gap-[18px]"
        onSubmit={async ({ name, phone }) => {
          try {
            const next = await accountApi.saveProfile({
              ...(dirtyFields.name && { name }),
              ...(dirtyFields.phone && { phone }),
            });
            refreshed(next);
            form.reset(toValues(next.user));
            notify.success('Dados salvos.');
          } catch (error) {
            setFormApiError(form, error);
          }
        }}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            control={form.control}
            name="name"
            label="Nome completo"
            autoComplete="name"
          />
          <MaskedField
            control={form.control}
            name="phone"
            mask="phone"
            label="Celular"
            optional
            autoComplete="tel"
            hint="Só para avisos da conta. As pacientes não veem."
          />
        </div>
        <AccessEmail
          current={session.user.email}
          onGuardChange={setEmailGuards}
        />
        <div className="border-t border-overlay-divider pt-3.5">
          <Button
            type="submit"
            loading={isSubmitting}
            loadingText="Salvando..."
          >
            Salvar alterações
          </Button>
        </div>
      </Form>
      {isDirty && !emailGuards && (
        <UnsavedGuard
          asking={false}
          busy={isSubmitting}
          onDiscard={() => form.reset()}
          onKeepEditing={() => undefined}
        />
      )}
      {session.clinics.length > 0 && <ClinicsTable clinics={session.clinics} />}
    </SectionCard>
  );
}

/** O nome, o celular, o e-mail de acesso e as clínicas da pessoa. */
export function PersonalDataSection() {
  const { session } = useSession();
  return session && <PersonalData session={session} />;
}
