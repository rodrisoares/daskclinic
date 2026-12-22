import { useState } from 'react';
import { z } from 'zod';
import { CheckboxField } from '@/components/form/choice-fields';
import { Form } from '@/components/form/form';
import { Icon } from '@/components/icon';
import { Button } from '@/components/ui/button';
import { Notice } from '@/components/ui/notice';
import { copyText } from '@/lib/copy-text';
import { useZodForm } from '@/lib/forms/use-zod-form';

const FILE_NAME = 'codigos-recuperacao-daskclinic.txt';

/** Como a pessoa chegou aos códigos. */
const VARIANTS = {
  entry: {
    status: 'Código confirmado: o app já está ligado à sua conta.',
    missing: 'Marque que guardou os códigos para entrar.',
    finish: 'Concluir e entrar',
    finishing: 'Entrando...',
  },
  activation: {
    status: '',
    missing: 'Marque que guardou os códigos para concluir.',
    finish: 'Concluir e ligar a verificação',
    finishing: 'Concluindo...',
  },
  renewal: {
    status: 'Os códigos antigos deixaram de valer.',
    missing: 'Marque que guardou os códigos para concluir.',
    finish: 'Concluir',
    finishing: 'Concluindo...',
  },
};

function download(codes: string[], email: string): void {
  const text = [
    'DaskClinic: códigos de recuperação',
    `Conta: ${email}`,
    'Cada código funciona uma vez.',
    '',
    ...codes.map((code, index) => `${index + 1}. ${code}`),
    '',
  ].join('\r\n');
  const url = URL.createObjectURL(
    new Blob([text], { type: 'text/plain;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = FILE_NAME;
  link.click();
  URL.revokeObjectURL(url);
}

interface RecoveryCodesProps {
  codes: string[];
  email: string;
  variant?: keyof typeof VARIANTS;
  finishing?: boolean;
  onFinish: () => void;
}

/** Os 10 códigos, mostrados uma vez só. */
export function RecoveryCodes({
  codes,
  email,
  variant = 'entry',
  finishing = false,
  onFinish,
}: RecoveryCodesProps) {
  const texts = VARIANTS[variant];
  const schema = z.object({
    saved: z.boolean().refine(Boolean, texts.missing),
  });
  const form = useZodForm(schema, { saved: false });
  const [message, setMessage] = useState('');
  return (
    <div className="flex flex-col gap-3.5">
      {texts.status && (
        <p
          role="status"
          className="flex items-center gap-2 text-sm font-medium text-success-text"
        >
          <Icon name="check" strokeWidth={2} />
          {texts.status}
        </p>
      )}
      <Notice tone="warning" className="rounded-xl px-3.5 py-3 text-sm">
        <strong className="block font-semibold">
          Guarde estes 10 códigos de recuperação
        </strong>
        Se perder o celular, é com eles que você entra. Cada um funciona uma
        vez. Guarde fora do celular, por exemplo impressos ou num gerenciador de
        senhas.
      </Notice>
      <ol
        aria-label="Códigos de recuperação"
        className="grid grid-cols-2 gap-x-5 gap-y-2 rounded-xl border border-surface-border bg-surface-raised p-3.5"
      >
        {codes.map((code, index) => (
          <li
            key={code}
            className="flex gap-2.5 font-mono text-[15px] font-medium tracking-[.06em]"
          >
            <span className="w-5 flex-none text-right text-muted-foreground">
              {index + 1}
            </span>
            {code}
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="md"
          className="px-3"
          onClick={() => {
            download(codes, email);
            setMessage(`Baixado: ${FILE_NAME}`);
          }}
        >
          <Icon name="download" size={16} />
          Baixar (.txt)
        </Button>
        <Button
          variant="secondary"
          size="md"
          className="px-3"
          onClick={() =>
            void copyText(codes.join('\n')).then((copied) =>
              setMessage(
                copied
                  ? 'Os 10 códigos foram copiados.'
                  : 'Não foi possível copiar. Baixe o arquivo.',
              ),
            )
          }
        >
          <Icon name="copy" size={16} />
          Copiar os 10
        </Button>
        <span
          aria-live="polite"
          className="text-[13px] wrap-anywhere text-success-text"
        >
          {message}
        </span>
      </div>
      <Form form={form} className="gap-3" onSubmit={onFinish}>
        <CheckboxField
          control={form.control}
          name="saved"
          label="Guardei os códigos em lugar seguro"
        />
        <Button
          type="submit"
          size={variant === 'entry' ? 'xl' : 'lg'}
          className={variant === 'entry' ? undefined : 'self-start'}
          loading={finishing}
          loadingText={texts.finishing}
        >
          {texts.finish}
          {variant === 'entry' && <Icon name="arrowRight" strokeWidth={2} />}
        </Button>
      </Form>
    </div>
  );
}
