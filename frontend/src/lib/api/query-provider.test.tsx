import { useQuery } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEMO_PEOPLE } from '@/dev/demo-people';
import { SessionProvider } from '@/lib/session/session-provider';
import { useSession } from '@/lib/session/session';
import { server } from '@/test/msw/server';
import { ApiError, NETWORK_ERROR, TIMEOUT } from './api-error';
import { apiUrl } from './api-url';
import { api } from './client';
import { createQueryClient, shouldRetry } from './query-client';
import { QueryProvider } from './query-provider';

const multi = DEMO_PEOPLE.find((person) => person.clinics.length > 1)!;
const [first, second] = multi.clinics;

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('shouldRetry', () => {
  const error = (code: string, status: number | null) =>
    new ApiError({ code, message: '', status });

  it.each([
    ['queda', 0, error(NETWORK_ERROR, null), true],
    ['queda de novo', 1, error(NETWORK_ERROR, null), false],
    ['500', 0, error('INTERNAL_ERROR', 500), true],
    ['demora', 0, error(TIMEOUT, null), false],
    ['404', 0, error('NOT_FOUND', 404), false],
    ['429', 0, error('RATE_LIMITED', 429), false],
    ['defeito nosso', 0, new TypeError('x'), false],
  ])('%s', (_name, failures, reason, expected) => {
    expect(shouldRetry(failures, reason)).toBe(expected);
  });
});

/** Uma tela que mostra de quem são os dados que a API mandou. */
function Screen() {
  const { data } = useQuery({
    queryKey: ['dados'],
    queryFn: ({ signal }) => api.get<string>('/dados', { signal }),
  });
  return <p>{data ? `dados de ${data}` : 'carregando'}</p>;
}

function Harness() {
  const { clinic, selectClinic, signOut } = useSession();
  const [open, setOpen] = useState(true);
  return (
    <>
      <h1>{clinic?.name ?? 'fora'}</h1>
      <button onClick={() => selectClinic(second.id)}>trocar</button>
      <button onClick={signOut}>sair</button>
      <button onClick={() => setOpen(!open)}>tela</button>
      {open && <Screen />}
    </>
  );
}

function renderHarness() {
  window.localStorage.setItem('daskclinic:demo-person', multi.id);
  return render(
    <SessionProvider demoPeople={DEMO_PEOPLE}>
      <QueryProvider>
        <Harness />
      </QueryProvider>
    </SessionProvider>,
  );
}

/** A API responde com a clínica que está ativa quando o pedido chega. */
function serve() {
  const calls = vi.fn();
  server.use(
    http.get(apiUrl('/dados'), () => {
      calls();
      return HttpResponse.json(screen.getByRole('heading').textContent ?? '');
    }),
  );
  return calls;
}

const click = (name: string) => act(() => screen.getByText(name).click());

describe('QueryProvider', () => {
  it('ao trocar de clínica, busca de novo, e o dado antigo some na hora', async () => {
    serve();
    renderHarness();
    await screen.findByText(`dados de ${first.name}`);

    click('trocar');
    await waitFor(() =>
      expect(screen.queryByText(`dados de ${first.name}`)).toBeNull(),
    );
    expect(await screen.findByText(`dados de ${second.name}`)).toBeVisible();
  });

  it('o dado de uma tela fechada também não volta', async () => {
    serve();
    renderHarness();
    await screen.findByText(`dados de ${first.name}`);
    click('tela');
    click('sair');
    click('tela');

    expect(screen.getByText('carregando')).toBeVisible();
    expect(await screen.findByText('dados de fora')).toBeVisible();
  });

  it('a resposta atrasada da clínica anterior é largada', async () => {
    let release = () => {};
    let calls = 0;
    server.use(
      http.get(apiUrl('/dados'), async () => {
        calls += 1;
        if (calls > 1) return HttpResponse.json(second.name);
        await new Promise<void>((resolve) => (release = resolve));
        return HttpResponse.json(first.name);
      }),
    );
    renderHarness();
    await waitFor(() => expect(calls).toBe(1));
    click('trocar');
    await screen.findByText(`dados de ${second.name}`);

    release();
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(screen.getByText(`dados de ${second.name}`)).toBeVisible();
  });

  it('dentro de 1 minuto, reabrir a tela ou voltar à aba não busca de novo; depois, busca', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const calls = serve();
    renderHarness();
    await screen.findByText(`dados de ${first.name}`);
    const focus = () =>
      act(() => {
        window.dispatchEvent(new Event('visibilitychange'));
      });

    click('tela');
    click('tela');
    focus();
    expect(calls).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 61_000);
    focus();
    // O dado antigo segue na tela enquanto o novo não chega.
    expect(screen.getByText(`dados de ${first.name}`)).toBeVisible();
    await waitFor(() => expect(calls).toHaveBeenCalledTimes(2));
  });
});

describe('sem internet', () => {
  it('buscar e salvar falham na hora, em vez de esperar parados', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const client = createQueryClient();
    const down = new ApiError({ code: TIMEOUT, message: 'x' });
    const fail = () => Promise.reject(down);

    await expect(
      client.fetchQuery({ queryKey: ['a'], queryFn: fail }),
    ).rejects.toBe(down);
    await expect(
      client
        .getMutationCache()
        .build(client, { mutationFn: fail })
        .execute(undefined),
    ).rejects.toBe(down);
  });
});
