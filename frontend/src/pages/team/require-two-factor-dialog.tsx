import { useId, useState } from 'react';
import { z } from 'zod';
import { Form } from '@/components/form/form';
import { PasswordField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { StepList } from '@/components/ui/step-list';
import { useNotify } from '@/hooks/use-notify';
import { setPasswordError } from '@/lib/forms/set-password-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { joinNames } from '@/lib/session/person';
import { useSession } from '@/lib/session/session';
import type { ClinicRole } from '@/lib/session/session-api';
import type { TeamPerson } from '@/lib/team/people';
import { teamApi } from '@/lib/team/team-api';
import { requireTexts } from '@/lib/team/two-factor-rules';
import { useTeamAction } from '@/lib/team/use-team';
import { cn } from '@/lib/utils';
import { PersonAvatar, PersonName } from './person-view';

const schema = z.object({
  password: z.string().min(1, 'Digite a sua senha para confirmar.'),
});

/** O que falta para cada um, na lista de quem ainda não tem o 2FA. */
function setupText({ situation, member }: TeamPerson): string {
  if (situation === 'pending') {
    return 'Convite pendente: configura ao criar a conta';
  }
  if (situation === 'expired') {
    return 'Convite vencido: configura se aceitar um convite novo';
  }
  return member?.isMe
    ? 'Você configura no próximo login'
    : 'Configura no próximo login';
}

/** Exigir o 2FA de um papel, ou deixar de exigir: quem é afetado e a senha. */
export function RequireTwoFactorDialog({
  open,
  onClose,
  role,
  turningOn,
  people,
}: {
  open: boolean;
  onClose: () => void;
  role: ClinicRole;
  turningOn: boolean;
  people: TeamPerson[];
}) {
  const id = useId();
  const run = useTeamAction();
  const notify = useNotify();
  const { clinic, reload } = useSession();
  const [confirming, setConfirming] = useState(false);
  const form = useZodForm(schema, { password: '' });
  const { isSubmitting, isDirty } = form.formState;

  const inRole = people.filter(
    (person) => person.role === role && person.situation !== 'disabled',
  );
  const lacks = inRole.filter(({ member }) => !member?.twoFactorEnabled);
  const missing = lacks
    .filter(({ situation }) => situation === 'active')
    .map(({ name }) => name);
  const already = inRole
    .filter(({ member }) => member?.twoFactorEnabled)
    .map(({ name }) => name);
  const texts = requireTexts(role, turningOn, missing, clinic?.name ?? '');

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={texts.title}
      width={560}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        confirming ? (
          <>
            <Button
              key="back"
              variant="secondary"
              className="md:mr-auto"
              disabled={isSubmitting}
              onClick={() => {
                form.reset();
                setConfirming(false);
              }}
            >
              Voltar
            </Button>
            <Button
              key="confirm"
              type="submit"
              form={id}
              variant={turningOn ? 'primary' : 'danger'}
              loading={isSubmitting}
            >
              {texts.confirm}
            </Button>
          </>
        ) : (
          <>
            <ModalCancel key="cancel" />
            <Button key="next" onClick={() => setConfirming(true)}>
              Continuar
              <Icon name="arrowRight" size={16} strokeWidth={2} />
            </Button>
          </>
        )
      }
    >
      <StepList
        label="Etapas"
        steps={texts.steps}
        current={confirming ? 1 : 0}
      />
      {confirming ? (
        <Form
          id={id}
          form={form}
          onSubmit={async ({ password }) => {
            try {
              await run(() =>
                teamApi.requireTwoFactor(role, turningOn, password),
              );
              onClose();
              notify.success(texts.done);
              // O próprio 2FA também pode ter passado a ser exigido.
              void reload();
            } catch (error) {
              setPasswordError(form, error);
            }
          }}
        >
          <div
            role="note"
            className={cn(
              'flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm leading-normal',
              turningOn
                ? 'border-info-soft-border bg-info-soft text-info-text'
                : 'border-surface-border bg-surface-raised text-label',
            )}
          >
            <Icon name="shieldCheck" strokeWidth={2} className="mt-px" />
            <span className="min-w-0 flex-1 wrap-anywhere">
              {texts.summary}
            </span>
          </div>
          <PasswordField
            control={form.control}
            name="password"
            label="Sua senha, para confirmar"
            autoComplete="current-password"
            hint="A mudança vai para a auditoria, com você e o horário."
          />
        </Form>
      ) : (
        <>
          <p className="text-sm leading-normal">{texts.intro}</p>
          {turningOn && lacks.length > 0 && (
            <div className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">
                Ainda não têm o 2FA ({lacks.length})
              </h3>
              <ul className="grid grid-cols-1 gap-2 md:grid-cols-2">
                {lacks.map((person) => (
                  <li
                    key={person.id}
                    className="flex min-w-0 items-center gap-2.5 rounded-xl border border-warning-soft-border bg-warning-soft px-3 py-2.5"
                  >
                    <PersonAvatar
                      person={person}
                      className="size-[30px] text-[11px]"
                    />
                    <span className="flex min-w-0 flex-1 flex-col gap-px">
                      <span className="text-sm font-semibold wrap-anywhere">
                        <PersonName person={person} />
                      </span>
                      <span className="text-xs leading-[1.35] text-warning-soft-text">
                        {setupText(person)}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {turningOn && already.length > 0 && (
            <p className="text-[13px] leading-[1.45] text-label">
              {already.length === 1 ? 'Já tem' : 'Já têm'}: {joinNames(already)}
              .
            </p>
          )}
          <ul className="flex list-disc flex-col gap-1.5 rounded-xl border border-surface-border bg-surface-raised py-3 pr-3.5 pl-8 text-sm leading-normal text-label">
            {texts.effects.map((effect) => (
              <li key={effect}>{effect}</li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  );
}
