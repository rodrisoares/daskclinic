import { screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { OnboardingView } from '@/lib/onboarding/onboarding-api';
import { clinicProfile } from '@/test/clinic-settings';
import { apiErrorResponse } from '@/test/msw/api-error-response';
import { server } from '@/test/msw/server';
import {
  onboardingView,
  serveOnboarding,
  sessionAtStep,
} from '@/test/onboarding';
import { recordCalls } from '@/test/record-calls';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { setViewportWidth } from '@/test/viewport';

const PATH = '/passo-a-passo';
const TYPED = clinicProfile({
  ...onboardingView().clinic,
  type: 'FACIAL_HARMONIZATION',
});

const button = (name: string | RegExp) => screen.getByRole('button', { name });
const field = (name: string | RegExp) =>
  screen.getByRole<HTMLInputElement>('textbox', { name });
const title = (name: string) =>
  screen.findByRole('heading', { level: 1, name });

/** Abre o passo a passo parado num passo. */
async function open(changes: Partial<OnboardingView> = {}, search = '') {
  const view = onboardingView({ clinic: TYPED, ...changes });
  serveOnboarding(view);
  const recorded = recordCalls();
  const app = renderApp(PATH + search, { session: sessionAtStep(view.step) });
  await screen.findByRole('progressbar');
  // O passo entra no endereço logo depois, e a troca fecharia uma janela aberta.
  await waitFor(() =>
    expect(app.router.state.location.search).toContain('passo='),
  );
  const next = (after: Partial<OnboardingView>) => ({ ...view, ...after });
  return { ...app, ...recorded, view, next };
}

describe('quem abre', () => {
  it('sem sessão, vai ao login e volta depois', async () => {
    const { path } = renderApp(PATH);
    await waitFor(() => expect(path()).toBe('/entrar'));
  });

  it('pronta, em somente leitura, no suporte ou de outro papel: Início', () => {
    const at = sessionAtStep(3);
    for (const session of [
      sessionAtStep(null),
      SESSIONS.fernanda,
      {
        ...at,
        clinics: [{ ...at.clinics[0], situation: 'READ_ONLY' as const }],
      },
    ]) {
      const { path, unmount } = renderApp(PATH, { session });
      expect(path()).toBe('/app/inicio');
      unmount();
    }
  });

  it('a API falhou: diz e tenta de novo', async () => {
    let fails = true;
    server.use(
      http.get(apiUrl('/onboarding'), () =>
        fails
          ? apiErrorResponse(403, 'FORBIDDEN', 'Não pode.')
          : HttpResponse.json(onboardingView()),
      ),
    );
    const { user } = renderApp(PATH, { session: sessionAtStep(1) });
    const again = await screen.findByRole('button', { name: /de novo/ });
    fails = false;
    await user.click(again);
    expect(await title('Que tipo de clínica é a sua?')).toBeVisible();
    expect(document.title).toBe('Passo a passo inicial · DaskClinic');
  });
});

it('o Início mostra onde parou, só para quem é titular', async () => {
  serveOnboarding(onboardingView({ step: 3, clinic: TYPED }));
  const { user, path, unmount } = renderApp('/app/inicio', {
    session: sessionAtStep(3),
  });
  expect(screen.getByText('Continue de onde parou')).toBeVisible();
  expect(
    screen.getByText('Passo 3 de 7 · Horário de funcionamento'),
  ).toBeVisible();
  await user.click(button('Continuar'));
  expect(path()).toBe(PATH);
  expect(await title('Quando a clínica abre?')).toBeVisible();
  unmount();
  renderApp('/app/inicio', { session: sessionAtStep(null) });
  expect(screen.queryByText('Continue de onde parou')).toBeNull();
});

describe('os passos', () => {
  it('1: pede o tipo, salva e segue; o Voltar do navegador volta', async () => {
    const { user, answer, calls, next, router } = await open({
      clinic: onboardingView().clinic,
    });
    await user.click(button('Continuar'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Escolha o tipo da clínica.',
    );
    answer('put', '/onboarding/type', () => next({ step: 2, clinic: TYPED }));
    await user.click(screen.getByRole('radio', { name: /Harmonização/ }));
    await user.click(button('Continuar'));
    expect(await title('Os dados da clínica')).toHaveFocus();
    expect(calls).toEqual([
      { path: '/onboarding/type', body: { type: 'FACIAL_HARMONIZATION' } },
    ]);
    await router.navigate(-1);
    expect(await title('Que tipo de clínica é a sua?')).toBeVisible();
    // Sem mudança, não grava de novo.
    await user.click(button('Continuar'));
    expect(await title('Os dados da clínica')).toBeVisible();
    expect(calls).toHaveLength(1);
  });

  it('2: só o que mudou, e o erro da API fica no campo', async () => {
    const { user, answer, calls, next } = await open({ step: 2 });
    await user.clear(field('Nome da clínica'));
    await user.click(button('Continuar'));
    expect(await screen.findByText('Escreva o nome da clínica.')).toBeVisible();
    await user.type(field('Nome da clínica'), 'Clínica Nova');
    await user.type(field(/Instagram/), 'instagram.com/Nova.Clinica');
    answer('put', '/onboarding/clinic', () =>
      apiErrorResponse(400, 'VALIDATION_ERROR', 'x', {
        fields: { instagram: ['Esse não existe.'] },
      }),
    );
    await user.click(button('Continuar'));
    expect(await screen.findByText('Esse não existe.')).toBeVisible();
    // Ir ao passo 1 e voltar não perde o que foi digitado.
    await user.click(button('Voltar'));
    await user.click(button('Continuar'));
    expect(field(/Instagram/).value).toContain('Nova.Clinica');
    answer('put', '/onboarding/clinic', () => next({ step: 3 }));
    await user.click(button('Continuar'));
    expect(await title('Quando a clínica abre?')).toBeVisible();
    expect(calls.at(-1)?.body).toEqual({ instagram: 'nova.clinica' });
  });

  it('3: copia a segunda e manda só os dias que mudaram', async () => {
    const { user, answer, calls, next } = await open({ step: 3 });
    const opens = screen.getByLabelText('Segunda: abre às');
    await user.clear(opens);
    await user.click(button('Continuar'));
    expect(screen.getByRole('alert')).toBeVisible();
    await user.type(opens, '09:00');
    await user.click(button('Copiar a segunda para os dias úteis'));
    expect(screen.getByLabelText('Sexta: abre às')).toHaveValue('09:00');
    await user.click(
      screen.getByRole('switch', { name: 'Sábado: clínica aberta' }),
    );
    answer('put', '/onboarding/hours', () => next({ step: 4 }));
    await user.click(button('Continuar'));
    expect(await title('Você também atende?')).toBeVisible();
    const { week } = calls[0].body as OnboardingView;
    expect(week.map(({ weekday }) => weekday)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('4: "Sim" já vem marcado, e "Não" não manda o resto', async () => {
    const { user, answer, calls, next } = await open({ step: 4 });
    expect(screen.getByRole('radio', { name: /^Sim/ })).toBeChecked();
    await user.clear(field('Nome na agenda e no link público'));
    await user.click(button('Continuar'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Digite como você quer aparecer na agenda e no link.',
    );
    await user.click(screen.getByRole('radio', { name: /^Não/ }));
    answer('put', '/onboarding/attending', () => next({ step: 5 }));
    await user.click(button('Continuar'));
    expect(await title('Estes são os seus serviços?')).toBeVisible();
    expect(calls[0].body).toEqual({ alsoAttends: false });
  });

  it('4: sem vaga livre, aumenta ali mesmo', async () => {
    const seats = { ...onboardingView().seats, others: ['Rui', 'Lia'] };
    const { user, answer, calls, next } = await open({ step: 4, seats });
    await user.click(button('Continuar'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Para também atender, aumente as vagas.',
    );
    answer('patch', '/subscription/seats', () => ({}));
    answer('put', '/subscription/seats', () => ({}));
    answer('post', '/subscription/seats', () => ({}));
    serveOnboarding(next({ seats: { ...seats, total: 3 } }));
    await user.click(button('Aumentar para 3 vagas'));
    expect(
      await screen.findByText(
        'Agora a clínica tem 3 vagas. Sem custo no teste.',
        { selector: 'p' },
      ),
    ).toBeVisible();
    expect(calls[0].body).toEqual({ seats: 3, currentSeats: 2, release: [] });
    expect(screen.queryByText(/Falta 1 vaga/)).toBeNull();
  });

  it('5: o que está marcado entra, e o erro da API fica na linha', async () => {
    const { user, answer, calls, next } = await open({ step: 5 });
    expect(screen.getByText('3 de 3 serviços marcados')).toBeVisible();
    await user.click(
      screen.getByRole('checkbox', { name: 'Oferecer Avaliação facial' }),
    );
    await user.click(button('Adicionar serviço'));
    expect(screen.getAllByLabelText('Nome do serviço')[3]).toHaveFocus();
    await user.keyboard('Retorno');
    answer('put', '/onboarding/services', () =>
      apiErrorResponse(400, 'VALIDATION_ERROR', 'x', {
        fields: { 'services.2.name': ['Já existe um serviço com esse nome.'] },
      }),
    );
    await user.click(button('Continuar'));
    const rows = screen
      .getAllByRole('listitem')
      .filter((row) => within(row).queryByRole('checkbox'));
    expect(
      await within(rows[3]).findByText('Já existe um serviço com esse nome.'),
    ).toBeVisible();
    // Mexer no campo tira o aviso.
    await user.type(screen.getAllByLabelText('Nome do serviço')[3], ' 2');
    expect(screen.queryByRole('alert')).toBeNull();
    answer('put', '/onboarding/services', () => next({ step: 6 }));
    await user.click(button('Continuar'));
    expect(await title('Quer convidar a equipe agora?')).toBeVisible();
    expect(calls.at(-1)?.body).toMatchObject({
      services: [
        { suggestion: 'toxina', durationMinutes: 45, priceCents: 120_000 },
        { suggestion: 'retorno' },
        { name: 'Retorno 2', durationMinutes: 30, priceCents: 0 },
      ],
    });
  });

  it('6: sem vaga não envia; tirar um convite resolve', async () => {
    const attending = { ...onboardingView().attending, alsoAttends: true };
    const { user, answer, calls, next } = await open({ step: 6, attending });
    const add = async (name: string, index: number) => {
      const names = screen.getAllByRole('textbox', { name: 'Nome' });
      await user.type(names[index], name);
      await user.type(
        screen.getAllByRole('textbox', { name: 'E-mail' })[index],
        `${name}@exemplo.com`,
      );
    };
    await add('Rui', 0);
    await user.click(button('Adicionar pessoa'));
    await add('Lia', 1);
    expect(screen.getByText('Lia, sem vaga')).toBeVisible();
    await user.click(button('Enviar 2 convites e continuar'));
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Para enviar os convites, aumente as vagas ou tire um convite de profissional.',
    );
    expect(calls).toEqual([]);
    await user.click(button('Tirar Lia da lista'));
    answer('post', '/onboarding/invites', () =>
      apiErrorResponse(400, 'VALIDATION_ERROR', 'x', {
        fields: { 'people.0.email': ['Esse e-mail já está na equipe.'] },
      }),
    );
    await user.click(button('Enviar 1 convite e continuar'));
    expect(
      await screen.findByText('Esse e-mail já está na equipe.'),
    ).toBeVisible();
    answer('post', '/onboarding/invites', () =>
      next({
        step: 7,
        invites: [
          { id: 'i', name: 'Rui', email: 'r@x.com', role: 'PROFESSIONAL' },
        ],
      }),
    );
    await user.click(button('Enviar 1 convite e continuar'));
    expect(await title('Sua clínica está pronta!')).toBeVisible();
    expect(screen.getByText('1 convite enviado')).toBeVisible();
    await user.click(button('Voltar'));
    expect(screen.getByText('Convite enviado')).toBeVisible();
  });

  it('6: pular segue sem convite', async () => {
    const { user, answer, calls, next } = await open({ step: 6 });
    answer('post', '/onboarding/skip-invites', () => next({ step: 7 }));
    await user.click(button('Pular este passo'));
    expect(await title('Sua clínica está pronta!')).toBeVisible();
    expect(calls).toHaveLength(1);
  });

  it('7: com algo por salvar, pergunta; depois conclui e vai ao Início', async () => {
    const { user, answer, calls, next, path, router } = await open({ step: 7 });
    expect(button('Copiar o link')).toBeDisabled();
    await user.click(button('Mudar Clínica'));
    await user.type(field(/^Rua/), 'Rua X');
    await router.navigate(`${PATH}?passo=7`);
    await title('Sua clínica está pronta!');
    await user.click(button('Ir para o Início'));
    const ask = await screen.findByRole('alertdialog');
    expect(calls).toEqual([]);
    answer('post', '/onboarding/complete', () => next({ isCompleted: true }));
    server.use(
      http.get(apiUrl('/auth/session'), () =>
        HttpResponse.json(sessionAtStep(null)),
      ),
    );
    await user.click(within(ask).getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(path()).toBe('/app/inicio'));
    expect(calls).toHaveLength(1);
    expect(screen.queryByText('Continue de onde parou')).toBeNull();
  });
});

describe('a prévia do link', () => {
  const online = () => screen.getByText('Agendar horário').closest('div');

  it('no computador, mostra o que está na tela, sem o retorno', async () => {
    const { user } = await open({ step: 5 });
    const preview = online()?.parentElement;
    expect(preview).toHaveTextContent('Toxina botulínica · 45 min');
    expect(preview).not.toHaveTextContent('Retorno');
    await user.click(
      screen.getByRole('checkbox', { name: 'Oferecer Toxina botulínica' }),
    );
    expect(preview).not.toHaveTextContent('Toxina');
  });

  it('no celular, abre pelo botão', async () => {
    setViewportWidth(390);
    const { user } = await open({ step: 2 });
    expect(screen.queryByText('Agendar horário')).toBeNull();
    await user.click(button('Ver a prévia do link'));
    expect(
      await screen.findByRole('dialog', { name: 'Prévia do seu link' }),
    ).toHaveTextContent('Agendar horário');
  });
});
