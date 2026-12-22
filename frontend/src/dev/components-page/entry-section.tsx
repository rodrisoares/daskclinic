import { useState } from 'react';
import { z } from 'zod';
import { ClinicBadge } from '@/components/clinic-badge';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { NewPasswordFields } from '@/components/form/password-rules';
import { SoonLink } from '@/components/soon-link';
import { RecoveryCodes } from '@/components/two-factor/recovery-codes';
import { SetupSteps } from '@/components/two-factor/setup-steps';
import type { SetupStep } from '@/components/two-factor/setup-steps';
import { Button } from '@/components/ui/button';
import { useNotify } from '@/hooks/use-notify';
import { checkConfirmation, newPasswordFields } from '@/lib/forms/new-password';
import { useZodForm } from '@/lib/forms/use-zod-form';
import { Card, Example } from './section';

const schema = z
  .object({ app: z.string(), recovery: z.string(), ...newPasswordFields })
  .superRefine(checkConfirmation);

const STEPS: SetupStep[] = ['qr', 'code', 'codes'];
const CODES = Array.from(
  { length: 10 },
  (_, index) => `ABCD-EFG${(index + 1) % 10}`,
);

/** As peças das telas de entrada: o alto do cartão, os códigos e a senha nova. */
export function EntrySection() {
  const notify = useNotify();
  const [step, setStep] = useState<SetupStep>('qr');
  const form = useZodForm(schema, {
    app: '',
    recovery: '',
    newPassword: '',
    confirmation: '',
  });
  return (
    <div className="grid items-start gap-4 md:grid-cols-2">
      <Card>
        <EntryHeading icon="key" title="Azul, para um passo">
          O texto de baixo explica o que fazer.
        </EntryHeading>
        <EntryHeading
          icon="mail"
          tone="success"
          title="Verde, para o que deu certo"
        />
        <EntryHeading
          icon="lock"
          tone="warning"
          title="Âmbar, para o que parou"
        />
        <EntryHeading badge="Primeiro acesso" title="Com um selo" />
        <EntryNote>Uma explicação, na caixa cinza.</EntryNote>
        <Example title="Quadrado da clínica">
          <ClinicBadge clinic={{ initials: 'CM', color: 'azul' }} />
          <ClinicBadge clinic={{ initials: 'MJ', color: 'verde' }} />
          <ClinicBadge clinic={{ initials: 'IA', color: 'roxo' }} />
        </Example>
        <Example title="Link sem destino ainda">
          <SoonLink>Fale com o suporte</SoonLink>
        </Example>
      </Card>
      <Card>
        <Form form={form} onSubmit={() => notify.success('Dados salvos.')}>
          <CodeField
            control={form.control}
            name="app"
            kind="app"
            label="Código do app"
          />
          <CodeField
            control={form.control}
            name="recovery"
            kind="recovery"
            label="Código de recuperação"
          />
          <NewPasswordFields control={form.control} />
          <Button type="submit" size="xl">
            Botão das telas de entrada
          </Button>
        </Form>
      </Card>
      <Card className="md:col-span-2">
        <SetupSteps current={step} />
        <Button
          variant="secondary"
          size="sm"
          className="self-center"
          onClick={() => setStep(STEPS[(STEPS.indexOf(step) + 1) % 3])}
        >
          Mudar de etapa
        </Button>
        <RecoveryCodes
          codes={CODES}
          email="nome@exemplo.com"
          finishing={false}
          onFinish={() => notify.success('Códigos guardados.')}
        />
      </Card>
    </div>
  );
}
