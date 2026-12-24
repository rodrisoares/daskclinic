import { useId, useState } from 'react';
import { z } from 'zod';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { PasswordRules } from '@/components/form/password-rules';
import { TextField } from '@/components/form/text-fields';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Modal, ModalCancel } from '@/components/ui/modal';
import { Notice } from '@/components/ui/notice';
import { Segmented } from '@/components/ui/segmented';
import { useNotify } from '@/hooks/use-notify';
import { ApiError, errorMessage } from '@/lib/api/api-error';
import { passwordProblem } from '@/lib/forms/new-password';
import { email, requiredText } from '@/lib/forms/schemas';
import { setFormApiError } from '@/lib/forms/set-form-api-error';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { attends, lacksSeat } from '@/lib/team/people';
import type { TeamViewer } from '@/lib/team/person-actions';
import { teamApi } from '@/lib/team/team-api';
import type { TeamSeats } from '@/lib/team/team-api';
import { useTeamAction } from '@/lib/team/use-team';
import { SECRETS_CLOSED_TEXT } from '@/lib/support/support-texts';
import { useIsSupport } from '@/lib/support/use-support';
import { RoleOptions } from './role-options';
import { SeatBlock } from './seat-block';

const schema = z
  .object({
    name: requiredText('Digite o nome.', 120),
    email: email('Digite o e-mail.', 'Digite um e-mail válido.'),
    role: z.enum(['OWNER', 'PROFESSIONAL', 'RECEPTION']),
    alsoAttends: z.boolean(),
    mode: z.enum(['invite', 'password']),
    tempPassword: z.string(),
  })
  .superRefine(({ mode, tempPassword }, context) => {
    if (mode === 'password' && passwordProblem(tempPassword)) {
      context.addIssue({
        code: 'custom',
        path: ['tempPassword'],
        message: 'A senha temporária ainda não segue a política.',
      });
    }
  });

const MODES = [
  { value: 'invite', label: 'Convite por e-mail' },
  { value: 'password', label: 'Senha temporária' },
] as const;

interface AddPersonDialogProps {
  open: boolean;
  onClose: () => void;
  seats: TeamSeats;
  viewer: TeamViewer;
}

/** "Adicionar pessoa": por convite ou com uma senha temporária. */
export function AddPersonDialog({
  open,
  onClose,
  seats,
  viewer,
}: AddPersonDialogProps) {
  const id = useId();
  const run = useTeamAction();
  const notify = useNotify();
  const isSupport = useIsSupport();
  const form = useZodForm<z.input<typeof schema>, z.output<typeof schema>>(
    schema,
    {
      name: '',
      email: '',
      role: 'PROFESSIONAL',
      alsoAttends: false,
      mode: 'invite',
      tempPassword: '',
    },
  );
  const { isSubmitting, isDirty } = form.formState;
  /** O e-mail que a API disse já ter conta: só o convite serve. */
  const [taken, setTaken] = useState<string | null>(null);
  const typed = form.watch();
  const { role, alsoAttends, mode, tempPassword } = typed;
  const needsSeat = attends(role, alsoAttends);
  const isInvite = mode === 'invite';
  const lacks = lacksSeat(needsSeat, seats);

  const changeMode = (next: 'invite' | 'password') => {
    if (next === 'password' && isSupport) {
      notify.info(SECRETS_CLOSED_TEXT);
      return;
    }
    form.setValue('mode', next, { shouldDirty: true });
    form.clearErrors();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Adicionar pessoa"
      width={640}
      dirty={isDirty}
      busy={isSubmitting}
      footer={
        <>
          <ModalCancel busy={isSubmitting} />
          <Button
            type="submit"
            form={id}
            disabled={lacks}
            loading={isSubmitting}
          >
            {isInvite ? 'Enviar convite' : 'Criar com senha temporária'}
          </Button>
        </>
      }
    >
      <Form
        id={id}
        form={form}
        className="gap-3.5"
        onSubmit={async (values) => {
          // O Enter num campo não passa pelo botão desligado.
          if (lacks) return;
          const address = values.email ?? '';
          const person = {
            name: values.name,
            email: address,
            role: values.role,
            ...(values.role === 'OWNER' && { alsoAttends: values.alsoAttends }),
          };
          setTaken(null);
          try {
            await run(() =>
              isInvite
                ? teamApi.invite(person)
                : teamApi.create({
                    ...person,
                    tempPassword: values.tempPassword,
                  }),
            );
            onClose();
            notify.success(
              isInvite
                ? `Convite enviado para ${address}.`
                : `Conta criada. Passe a senha temporária para ${values.name}; a troca é obrigatória no primeiro acesso.`,
            );
          } catch (error) {
            const code = error instanceof ApiError ? error.code : '';
            if (code === 'NO_FREE_SEAT') return;
            if (code === 'EMAIL_HAS_ACCOUNT' || code === 'ALREADY_EXISTS') {
              if (code === 'EMAIL_HAS_ACCOUNT') setTaken(typed.email);
              form.setError(
                'email',
                { type: 'api', message: errorMessage(error) },
                { shouldFocus: true },
              );
            } else setFormApiError(form, error);
          }
        }}
      >
        <div className="grid grid-cols-1 gap-3.5 min-[480px]:grid-cols-2">
          <TextField
            control={form.control}
            name="name"
            label="Nome"
            autoComplete="off"
            maxLength={120}
          />
          <div className="flex min-w-0 flex-col items-start gap-2">
            <TextField
              control={form.control}
              name="email"
              type="email"
              label="E-mail (será o login)"
              autoComplete="off"
              className="w-full"
            />
            {!isInvite && taken !== null && taken === typed.email && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => changeMode('invite')}
              >
                <Icon name="mail" size={16} />
                Enviar convite por e-mail
              </Button>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <span aria-hidden="true" className="text-sm font-medium text-label">
            Papel
          </span>
          <RoleOptions
            label="Papel"
            value={role}
            onChange={(next) =>
              form.setValue('role', next, { shouldDirty: true })
            }
            ownerDisabled={!viewer.isHolder}
            professionalDetail="Tem agenda e ocupa vaga."
          />
          {role === 'OWNER' && (
            <CheckboxField
              control={form.control}
              name="alsoAttends"
              label="Também atende"
              hint="Ganha agenda e ocupa uma vaga."
            />
          )}
          {!viewer.isHolder && (
            <p className="flex items-start gap-1.5 text-xs text-subtle">
              <Icon name="lock" size={14} strokeWidth={2} className="mt-px" />
              Só quem é titular
              {viewer.holderName && `, ${viewer.holderName},`} cria donos.
            </p>
          )}
        </div>
        <div className="flex flex-col items-start gap-2">
          <span aria-hidden="true" className="text-sm font-medium text-label">
            Como a pessoa entra
          </span>
          <Segmented
            label="Como a pessoa entra"
            options={MODES}
            value={mode}
            onChange={changeMode}
          />
          <p className="text-xs leading-[1.4] text-subtle">
            {isInvite
              ? 'A pessoa recebe um link que vale 7 dias, cria a senha e entra. Se já tiver conta na DaskClinic, só vincula a clínica.'
              : 'Você cria a senha e passa para a pessoa. A senha vale 24 horas; vencida, você define outra aqui.'}
          </p>
        </div>
        {!isInvite && (
          <div className="flex flex-col gap-2">
            <TextField
              control={form.control}
              name="tempPassword"
              label="Senha temporária"
              autoComplete="off"
              hint="No primeiro acesso, a troca é obrigatória. Até trocar, a pessoa não consegue fazer mais nada."
            />
            <PasswordRules password={tempPassword} />
          </div>
        )}
        {needsSeat ? (
          <SeatBlock
            seats={seats}
            viewer={viewer}
            who={
              isInvite
                ? 'A pessoa ocupa {v} já com o convite pendente.'
                : 'A pessoa ocupa {v} assim que a conta for criada.'
            }
          />
        ) : (
          <Notice>
            <strong className="font-semibold">
              {role === 'RECEPTION'
                ? 'A recepção não ocupa vaga.'
                : 'Dono que não atende não ocupa vaga.'}
            </strong>{' '}
            A fatura não muda.
          </Notice>
        )}
      </Form>
    </Modal>
  );
}
