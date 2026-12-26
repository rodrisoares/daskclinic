import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { SessionView } from '@/lib/session/session-api';
import { forgetSignup } from '@/lib/session/signup-memory';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import { renderApp } from '@/test/render-app';
import { onboardingView } from '@/test/onboarding';
import { SESSIONS } from '@/test/sessions';

type User = ReturnType<typeof renderApp>['user'];

const PASSWORD = 'Modelo#2026';
const EMAIL = 'julia@exemplo.com';
/** A tela busca os preços de novo a cada 10 segundos. */
const WAIT = { timeout: 15_000 };
const VERSIONS = ['v-termos', 'v-privacidade', 'v-contrato'];
const PRICES = {
  id: 'precos',
  baseMonthlyCents: 7990,
  seatMonthlyCents: 2290,
  semiannualDiscountPct: 10,
  annualDiscountPct: 25,
};
const SESSION: SessionView = {
  ...SESSIONS.ana,
  clinics: [
    { ...SESSIONS.ana.clinics[0], name: 'Clínica Nova', onboardingStep: 1 },
  ],
};
const CONFIRMED = { session: SESSION, trialEndsAt: '2026-12-30T02:59:59.999Z' };

const pending = (over: object = {}) => ({
  ticket: 'comprovante',
  email: EMAIL,
  attemptsLeft: 5,
  resendInSeconds: 60,
  sendsLeft: 3,
  ...over,
});

const onOptions = (over: object = {}) =>
  server.use(
    http.get(apiUrl('/auth/signup'), () =>
      HttpResponse.json({
        prices: PRICES,
        legalVersionIds: VERSIONS,
        captchaRequired: false,
        ...over,
      }),
    ),
  );

/** Responde a um POST, uma resposta por vez, e guarda o que foi mandado. */
function onPost(path: string, ...replies: (Response | object)[]) {
  const sent: unknown[] = [];
  let next = 0;
  server.use(
    http.post(apiUrl(`/auth/signup${path}`), async ({ request }) => {
      sent.push(await request.json());
      const reply = replies[Math.min(next++, replies.length - 1)];
      return reply instanceof Response
        ? reply.clone()
        : HttpResponse.json(reply);
    }),
  );
  return sent;
}

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const link = (name: string) => screen.getByRole('link', { name });
const field = (name: string) => screen.getByLabelText<HTMLInputElement>(name);
const submit = (user: User) =>
  user.click(button('Criar conta e começar o teste'));

async function fill(user: User) {
  await user.type(field('Seu nome'), 'Júlia Prado');
  await user.type(field('E-mail'), EMAIL);
  await user.type(field('Senha'), PASSWORD);
  await user.type(field('Nome da clínica'), 'Clínica Nova');
  await user.click(screen.getByRole('checkbox'));
}

beforeEach(() => onOptions());
afterEach(() => {
  forgetSignup();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('cadastro', () => {
  it('o login leva até ele, e quem já entrou vai ao Início', async () => {
    const { user, path, unmount } = renderApp('/entrar');
    await user.click(link('Teste grátis por 7 dias'));
    expect(path()).toBe('/cadastro');
    expect(document.title).toBe('Criar conta · DaskClinic');
    unmount();
    expect(renderApp('/cadastro', { as: 'ana' }).path()).toBe('/app/inicio');
  });

  it('confere os campos antes de mandar', async () => {
    const { user } = renderApp('/cadastro');
    await submit(user);
    for (const text of [
      'Digite o seu nome.',
      'Digite o seu e-mail.',
      'A senha ainda não atende a todas as regras.',
      'Digite o nome da clínica.',
      /^Para criar a conta, aceite os Termos de uso/,
    ]) {
      expect(await screen.findByText(text)).toBeVisible();
    }
    expect(field('Seu nome')).toHaveFocus();
  });

  it('as vagas mudam o preço, pelos botões e digitando', async () => {
    const { user } = renderApp('/cadastro');
    expect(await screen.findByText('Preço com 1 vaga')).toBeVisible();
    expect(await screen.findByText(/431,46 por semestre/)).toBeVisible();
    const less = button('Uma vaga a menos');
    expect(less).toHaveAttribute('aria-disabled', 'true');
    await user.click(less);
    expect(field('Quantas vagas?')).toHaveValue('1');

    for (let i = 0; i < 3; i += 1) await user.click(button('Uma vaga a mais'));
    expect(screen.getByText('Preço com 4 vagas')).toBeVisible();
    expect(screen.getByText(/1\.543,50 por ano/)).toBeVisible();

    await user.clear(field('Quantas vagas?'));
    expect(
      screen.getByText('Digite quantas vagas, a partir de 1.'),
    ).toBeVisible();
    expect(screen.getByText('Preço com 1 vaga')).toBeVisible();
    await user.type(field('Quantas vagas?'), '0a12345');
    expect(field('Quantas vagas?')).toHaveValue('123');
    await user.clear(field('Quantas vagas?'));
    await user.type(field('Quantas vagas?'), '999');
    expect(button('Uma vaga a mais')).toHaveAttribute('aria-disabled', 'true');
  });

  it('começa com as vagas escolhidas no site', async () => {
    renderApp('/cadastro?vagas=7');
    expect(field('Quantas vagas?')).toHaveValue('7');
    expect(await screen.findByText('Preço com 7 vagas')).toBeVisible();
  });

  it.each(['0', '-1', '1000', '2.5', 'abc', '', '007', '1e2'])(
    'um número de vagas estranho no endereço começa com 1: "%s"',
    async (text) => {
      renderApp(`/cadastro?vagas=${text}`);
      expect(field('Quantas vagas?')).toHaveValue('1');
      await screen.findByText(/431,46 por semestre/);
    },
  );

  it('ao voltar para corrigir, as vagas digitadas valem mais que as do site', async () => {
    onPost('', pending());
    const { user, router } = renderApp('/cadastro?vagas=3');
    await fill(user);
    await user.click(button('Uma vaga a mais'));
    await submit(user);
    await screen.findByRole('heading', { name: 'Confirme o seu e-mail' });

    await act(() => router.navigate(-1));
    expect(field('Quantas vagas?')).toHaveValue('4');

    // Uma escolha nova no site vale mais que a digitada antes.
    await act(() => router.navigate('/'));
    await act(() => router.navigate('/cadastro?vagas=9'));
    expect(field('Seu nome')).toHaveValue('Júlia Prado');
    expect(field('Quantas vagas?')).toHaveValue('9');
  });

  it('enquanto os preços não chegam, guarda o lugar deles sem mostrar valor', async () => {
    renderApp('/cadastro');
    expect(screen.getByText('Carregando os preços...')).toBeInTheDocument();
    const place = screen.getByText('Semestral').closest('[aria-hidden]');
    expect(place?.querySelector('.invisible dl')).not.toBeNull();
    await screen.findByText(/431,46 por semestre/);
    expect(screen.getByText('Semestral').closest('[aria-hidden]')).toBeNull();
    expect(screen.queryByText('Carregando os preços...')).toBeNull();
  });

  it('manda os dados com as versões em vigor e abre a confirmação', async () => {
    const sent = onPost('', pending());
    const { user, path } = renderApp('/cadastro');
    await fill(user);
    await user.click(button('Uma vaga a mais'));
    await submit(user);
    await screen.findByRole('heading', { name: 'Confirme o seu e-mail' });
    expect(path()).toBe('/confirmar-email');
    expect(sent).toEqual([
      {
        name: 'Júlia Prado',
        email: EMAIL,
        password: PASSWORD,
        clinicName: 'Clínica Nova',
        seats: 2,
        acceptedVersionIds: VERSIONS,
      },
    ]);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(PASSWORD);

    // "Corrija aqui" devolve tudo, menos a senha e o aceite.
    await user.click(link('Errou o e-mail? Corrija aqui'));
    expect(field('Seu nome')).toHaveValue('Júlia Prado');
    expect(field('E-mail')).toHaveValue(EMAIL);
    expect(field('Nome da clínica')).toHaveValue('Clínica Nova');
    expect(field('Quantas vagas?')).toHaveValue('2');
    expect(field('Senha')).toHaveValue('');
    expect(screen.getByRole('checkbox')).not.toBeChecked();
  });

  it('mostra no campo o e-mail temporário e o que já recebeu códigos demais', async () => {
    onPost(
      '',
      apiErrorResponse(400, 'EMAIL_DISPOSABLE', 'Este e-mail é temporário.'),
      apiErrorResponse(429, 'SIGNUP_EMAIL_LIMITED', 'Já recebeu vários.', {
        retryInSeconds: 600,
      }),
    );
    const { user } = renderApp('/cadastro');
    await fill(user);
    await submit(user);
    expect(await screen.findByText('Este e-mail é temporário.')).toBeVisible();
    expect(field('E-mail')).toHaveFocus();
    expect(field('Senha')).toHaveValue(PASSWORD);
    await submit(user);
    expect(
      await screen.findByText(
        /^Este e-mail já recebeu vários códigos na última hora\. Tente de novo a partir das \d\d:\d\d\.$/,
      ),
    ).toBeVisible();
  });

  it('com um documento atualizado no meio, pede o aceite da versão nova', async () => {
    const sent = onPost(
      '',
      apiErrorResponse(409, 'LEGAL_VERSION_OUTDATED', 'Foi atualizado.'),
      pending(),
    );
    const { user, path } = renderApp('/cadastro');
    await fill(user);
    onOptions({ legalVersionIds: ['v-nova'] });
    await submit(user);
    expect(await screen.findByText('Foi atualizado.')).toBeVisible();
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    await user.click(screen.getByRole('checkbox'));
    await submit(user);
    await waitFor(() => expect(path()).toBe('/confirmar-email'));
    expect(sent.at(-1)).toMatchObject({ acceptedVersionIds: ['v-nova'] });
  });

  it('com a API fora, só avisa depois do clique, e os preços voltam sozinhos', async () => {
    server.use(
      http.get(apiUrl('/auth/signup'), () => HttpResponse.error()),
      http.post(apiUrl('/auth/signup'), () => HttpResponse.error()),
    );
    const { user } = renderApp('/cadastro');
    expect(screen.getByText('Preço com 1 vaga')).toBeVisible();
    await waitFor(
      () => expect(screen.queryByText('Preço com 1 vaga')).toBeNull(),
      { timeout: 5000 },
    );
    expect(screen.queryByText(/Sem conexão/)).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();

    await fill(user);
    await submit(user);
    expect(
      await screen.findByText(/Sem conexão com o servidor/, {}, WAIT),
    ).toBeVisible();

    onOptions();
    expect(
      await screen.findByText(/431,46 por semestre/, {}, WAIT),
    ).toBeVisible();
    expect(field('Seu nome')).toHaveValue('Júlia Prado');
  }, 40_000);

  it('do 3º cadastro da rede em diante, pede a verificação', async () => {
    vi.stubEnv('VITE_TURNSTILE_SITE_KEY', 'chave');
    let give: (token: string) => void = () => {};
    window.turnstile = {
      render: (_element, { callback }) => {
        give = callback;
        return 'id';
      },
      remove: () => {},
    };
    const script = vi
      .spyOn(document.head, 'append')
      .mockImplementation((node) => {
        setTimeout(() => {
          (node as HTMLScriptElement).onload?.(new Event('x'));
        });
      });
    onOptions({ captchaRequired: true });
    const sent = onPost('', pending());
    const { user } = renderApp('/cadastro');
    await fill(user);
    expect(await screen.findByText(/a partir do 3º cadastro/)).toBeVisible();
    await submit(user);
    expect(
      await screen.findByText('Marque a verificação para criar a conta.'),
    ).toBeVisible();
    expect(sent).toEqual([]);
    act(() => give('prova'));
    await submit(user);
    await waitFor(() =>
      expect(sent[0]).toMatchObject({ captchaToken: 'prova' }),
    );
    script.mockRestore();
    delete window.turnstile;
  });
});

describe('confirmar pelo código', () => {
  const open = (status: Response | object = pending()) => {
    sessionStorage.setItem('daskclinic:signup-ticket', 'comprovante');
    onPost('/status', status);
    return renderApp('/confirmar-email');
  };
  const codeField = () => screen.findByLabelText('Código de 6 números');
  const send = async (user: User, code = '123456') => {
    await user.type(await codeField(), code);
    await user.click(button('Confirmar o e-mail'));
  };
  const wrong = (attemptsLeft: number) =>
    apiErrorResponse(400, 'EMAIL_CODE_INVALID', 'x', { attemptsLeft });

  it('sem um cadastro em andamento, volta ao começo', () => {
    expect(renderApp('/confirmar-email').path()).toBe('/cadastro');
  });

  it('depois do F5, continua na tela, com o e-mail e a espera', async () => {
    open(pending({ resendInSeconds: 42 }));
    expect(await screen.findByText(EMAIL)).toBeVisible();
    expect(screen.getByText('Você pode pedir outro em 0:42.')).toBeVisible();
    expect(button('Reenviar o código')).toBeDisabled();
  });

  it('confirma, mostra o fim do teste e leva ao passo a passo', async () => {
    const sent = onPost('/confirm', CONFIRMED);
    const { user, path } = open();
    await send(user);
    expect(
      await screen.findByRole('heading', { name: 'E-mail confirmado' }),
    ).toBeVisible();
    expect(screen.getByRole('status')).toHaveTextContent(
      'A Clínica Nova foi criada em teste grátis até 29/12/2026, com tudo liberado.',
    );
    expect(sent).toEqual([{ ticket: 'comprovante', code: '123456' }]);
    expect(sessionStorage.getItem('daskclinic:signup-ticket')).toBeNull();
    server.use(
      http.get(apiUrl('/onboarding'), () =>
        HttpResponse.json(onboardingView()),
      ),
    );
    await user.click(link('Começar o passo a passo'));
    expect(path()).toBe('/passo-a-passo');
  });

  it('sem "Clínica" no começo do nome, o artigo sai', async () => {
    const [clinic] = CONFIRMED.session.clinics;
    onPost('/confirm', {
      ...CONFIRMED,
      session: {
        ...CONFIRMED.session,
        clinics: [{ ...clinic, name: 'Espaço Lírio' }],
      },
    });
    const { user } = open();
    await send(user);
    await screen.findByRole('heading', { name: 'E-mail confirmado' });
    expect(screen.getByRole('status')).toHaveTextContent(
      /(?<!A )Espaço Lírio foi criada/,
    );
  });

  it('diz o que houve com cada código', async () => {
    onPost(
      '/confirm',
      wrong(4),
      wrong(1),
      wrong(0),
      apiErrorResponse(400, 'EMAIL_CODE_EXPIRED', 'x', { attemptsLeft: 0 }),
      apiErrorResponse(400, 'EMAIL_CODE_EXPIRED', 'x'),
    );
    const { user } = open();
    await codeField();
    await user.click(button('Confirmar o e-mail'));
    expect(
      await screen.findByText('Digite os 6 números do código.'),
    ).toBeVisible();
    for (const text of [
      /Restam 4 tentativas; depois, este código deixa de valer\.$/,
      /Resta 1 tentativa; depois/,
      /^Foram 5 tentativas erradas e este código deixou de valer/,
      /^Foram 5 tentativas erradas e este código deixou de valer/,
      /^Este código venceu: cada código vale 15 minutos/,
    ]) {
      await send(user);
      expect(await screen.findByText(text)).toBeVisible();
      expect(await codeField()).toHaveValue('');
    }
  });

  it('reenvia, avisa e, no terceiro, mostra a hora do próximo', async () => {
    onPost('/resend', pending({ sendsLeft: 0, resendInSeconds: 1800 }));
    const { user } = open(pending({ resendInSeconds: 0, sendsLeft: 1 }));
    await user.type(await codeField(), '12');
    await user.click(button('Reenviar o código'));
    expect(
      await screen.findByText(
        `Enviamos um código novo para ${EMAIL}. O anterior deixou de valer.`,
        { selector: 'p' },
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        /^Você já pediu 3 códigos novos na última hora\. Peça outro a partir das \d\d:\d\d,/,
      ),
    ).toBeVisible();
    expect(await codeField()).toHaveValue('');
  });

  it.each(['/status', '/confirm', '/resend'])(
    'se o cadastro acabou (%s), oferece entrar ou começar de novo',
    async (path) => {
      const gone = apiErrorResponse(409, 'SIGNUP_MISSING', 'x');
      onPost(path, gone);
      const { user } = open(
        path === '/status' ? gone : pending({ resendInSeconds: 0 }),
      );
      if (path === '/confirm') await send(user);
      if (path === '/resend') {
        await user.click(
          await screen.findByRole('button', { name: 'Reenviar o código' }),
        );
      }
      expect(
        await screen.findByRole('heading', {
          name: 'Este cadastro não está mais aberto',
        }),
      ).toBeVisible();
      expect(link('Entrar')).toHaveAttribute('href', '/entrar');
      expect(link('Fazer o cadastro de novo')).toHaveAttribute(
        'href',
        '/cadastro',
      );
    },
  );
});

describe('confirmar pelo link', () => {
  const PATH = '/confirmar-email#token=abc';
  const PREVIEW = { email: EMAIL, clinicName: 'Clínica Nova' };

  it('pede a senha do cadastro, e só com ela entra', async () => {
    onPost('/link/preview', PREVIEW);
    const sent = onPost(
      '/link',
      apiErrorResponse(400, 'INVALID_PASSWORD', 'Senha incorreta.'),
      CONFIRMED,
    );
    const { user, router } = renderApp(PATH);
    expect(await screen.findByText('Clínica Nova')).toBeVisible();
    await user.click(button('Confirmar o e-mail'));
    expect(await screen.findByText('Digite a sua senha.')).toBeVisible();
    await user.type(field('Senha'), 'errada');
    await user.click(button('Confirmar o e-mail'));
    expect(await screen.findByText('Senha incorreta.')).toBeVisible();
    expect(field('Senha')).toHaveValue('');
    await user.type(field('Senha'), PASSWORD);
    await user.click(button('Confirmar o e-mail'));
    expect(
      await screen.findByRole('heading', { name: 'E-mail confirmado' }),
    ).toBeVisible();
    expect(sent.at(-1)).toEqual({ token: 'abc', password: PASSWORD });
    expect(router.state.location.hash).toBe('');
  });

  it('vencido ou já usado, avisa', async () => {
    onPost('/link/preview', apiErrorResponse(409, 'SIGNUP_MISSING', 'x'));
    renderApp(PATH);
    expect(
      await screen.findByText(/O link vale 24 horas e funciona uma vez só/),
    ).toBeVisible();
  });
});
