import { namedClinic } from '../../../common/utils/clinic-text';
import {
  DEFAULT_TIME_ZONE,
  shortDateTime,
} from '../../../common/utils/zoned-time';
import { authConfig } from '../../../config/auth-config';
import type { EmailToSend } from '../../email/email.service';

const url = (path: string) => `${authConfig().appUrl}${path}`;

/** O link vai depois do `#`, que o navegador não manda a servidor nenhum. */
export function signupCodeEmail(
  to: string,
  clinicName: string,
  code: string,
  linkToken: string,
): EmailToSend {
  return {
    to,
    template: 'signup-code',
    content: {
      subject: 'Confirme o seu e-mail na DaskClinic',
      headline: 'Confirme o seu e-mail',
      paragraphs: [
        `Falta pouco para criar ${namedClinic(clinicName)}. Digite este código na tela do cadastro:`,
        code,
        'O código vale 15 minutos, com 5 tentativas.',
        'O link vale 24 horas e pede a senha que você criou.',
      ],
      button: {
        label: 'Confirmar pelo link',
        url: `${url('/confirmar-email')}#token=${linkToken}`,
      },
      footnote:
        'Se não foi você, ignore este e-mail: nada é criado sem a confirmação.',
    },
  };
}

/** No lugar do código, para quem já tem conta. A tela não muda. */
export function accountExistsEmail(to: string): EmailToSend {
  const [day, time] = shortDateTime(new Date(), DEFAULT_TIME_ZONE).split(', ');
  return {
    to,
    template: 'signup-account-exists',
    content: {
      subject: 'Você já tem uma conta na DaskClinic',
      headline: 'Você já tem uma conta',
      paragraphs: [
        `Em ${day}, às ${time}, alguém tentou criar uma conta nova com este e-mail. Você já tem uma conta na DaskClinic, então nada novo foi criado.`,
        'Se foi você, entre com a sua senha ou crie uma senha nova.',
      ],
      button: { label: 'Entrar', url: url('/entrar') },
      secondButton: {
        label: 'Redefinir a senha',
        url: url('/esqueci-a-senha'),
      },
      footnote:
        'Não foi você? Pode ignorar este e-mail: a sua conta continua igual.',
    },
  };
}
