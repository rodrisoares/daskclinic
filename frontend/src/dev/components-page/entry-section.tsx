import { useState } from 'react';
import { z } from 'zod';
import { ClinicBadge } from '@/components/clinic-badge';
import { EntryHeading } from '@/components/entry/entry-heading';
import { EntryNote } from '@/components/entry/entry-note';
import { PlanPriceBox } from '@/components/entry/plan-price-box';
import { CodeField } from '@/components/form/code-field';
import { Form } from '@/components/form/form';
import { NumberStepperField } from '@/components/form/number-stepper-field';
import { NewPasswordFields } from '@/components/form/password-rules';
import { SoonLink } from '@/components/soon-link';
import { ConfirmIdentityDialog } from '@/components/two-factor/confirm-identity-dialog';
import { ReadQrCode } from '@/components/two-factor/read-qr-code';
import { RecoveryCodes } from '@/components/two-factor/recovery-codes';
import { SetupSteps } from '@/components/two-factor/setup-steps';
import type { SetupStep } from '@/components/two-factor/setup-steps';
import { Button } from '@/components/ui/button';
import { StepList } from '@/components/ui/step-list';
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

/** As mesmas etapas como ficam no Meu perfil, com a confirmação da senha. */
function ProfileVariants() {
  const notify = useNotify();
  const [open, setOpen] = useState(false);
  const form = useZodForm(schema, {
    app: '',
    recovery: '',
    newPassword: '',
    confirmation: '',
  });
  return (
    <Card className="md:col-span-2">
      <SetupSteps current="qr" variant="profile" />
      <ReadQrCode
        secret="ABCD EFGH IJKL MNOP"
        qrCodeDataUrl="data:image/gif;base64,R0lGODlhAQABAAAAACw="
        onNext={() => notify.success('Próxima etapa.')}
        onCancel={() => notify.info('Cancelado.')}
      />
      <Form
        form={form}
        className="max-w-[460px]"
        onSubmit={() => notify.success('Dados salvos.')}
      >
        <NewPasswordFields control={form.control} boxed />
      </Form>
      <Button
        variant="secondary"
        className="self-start"
        onClick={() => setOpen(true)}
      >
        Confirmar com a senha e o código
      </Button>
      <ConfirmIdentityDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Confirmar que é você"
        description="A recusa da senha ou do código volta para o campo."
        confirmLabel="Confirmar"
        withCode
        onConfirm={() => {
          setOpen(false);
          return Promise.resolve();
        }}
      />
    </Card>
  );
}

const PRICES = {
  id: 'exemplo',
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};

/** As vagas e o preço do cadastro da clínica. */
function SeatsAndPrices() {
  const form = useZodForm(z.object({ seats: z.string() }), { seats: '4' });
  return (
    <Card className="md:col-span-2">
      <Form form={form} className="max-w-[440px]" onSubmit={() => {}}>
        <NumberStepperField
          control={form.control}
          name="seats"
          label="Quantas vagas?"
          min={1}
          max={999}
          unit={(value) => (value === 1 ? 'vaga' : 'vagas')}
          labels={{
            group: 'Quantidade de vagas',
            less: 'Uma vaga a menos',
            more: 'Uma vaga a mais',
          }}
          invalidMessage="Digite quantas vagas, a partir de 1."
          hint="Os preços embaixo acompanham a quantidade."
        />
        <PlanPriceBox
          prices={PRICES}
          seats={Math.max(1, Number(form.watch('seats')))}
        />
      </Form>
    </Card>
  );
}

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
        <EntryHeading
          icon="shieldCheck"
          required="Exigido pela Clínica Modelo"
          title="Com a etiqueta de obrigatório"
        />
        <EntryNote>Uma explicação, na caixa cinza.</EntryNote>
        <Example title="Etapas em sequência">
          <StepList
            label="Etapas de exemplo"
            steps={['Feita', 'Atual', 'Depois']}
            current={1}
          />
        </Example>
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
      <ProfileVariants />
      <SeatsAndPrices />
    </div>
  );
}
