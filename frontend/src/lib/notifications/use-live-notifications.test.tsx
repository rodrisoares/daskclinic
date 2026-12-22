import { act, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { server } from '@/test/msw/server';
import { EMPTY_BELL } from '@/test/notifications';
import { renderApp } from '@/test/render-app';
import { FIRST_RETRY_MS, POLL_MS } from './use-live-notifications';

class FakeEventSource extends EventTarget {
  static readonly CLOSED = 2;
  static all: FakeEventSource[] = [];
  readyState = 1;
  readonly url: string;
  readonly options?: EventSourceInit;
  constructor(url: string, options?: EventSourceInit) {
    super();
    this.url = url;
    this.options = options;
    FakeEventSource.all.push(this);
  }
  close = () => {
    this.readyState = 2;
  };
  say(type: string, data: object = {}) {
    act(() => {
      this.dispatchEvent(
        new MessageEvent(type, { data: JSON.stringify(data) }),
      );
    });
  }
  /** A API recusou, e o navegador não tenta mais. */
  refuse() {
    this.readyState = 2;
    act(() => {
      this.dispatchEvent(new Event('error'));
    });
  }
}

let unread = 0;
let asked = 0;
let nextReturnAt: string | null = null;
beforeEach(() => {
  FakeEventSource.all = [];
  unread = 0;
  asked = 0;
  nextReturnAt = null;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('EventSource', FakeEventSource);
  server.use(
    http.get(apiUrl('/notifications/bell'), () => {
      asked += 1;
      return HttpResponse.json({ ...EMPTY_BELL, unread, nextReturnAt });
    }),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const bell = (name: string) => screen.findByRole('button', { name });
const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const open = async () => {
  renderApp('/app/inicio', { as: 'carla' });
  await waitFor(() => expect(asked).toBe(1));
  return FakeEventSource.all[0];
};
function setVisible(state: DocumentVisibilityState) {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('avisos em tempo real', () => {
  it('o número muda quando a API diz que algo mudou', async () => {
    const source = await open();
    expect(source.url).toBe(apiUrl('/notifications/stream'));
    expect(source.options).toEqual({ withCredentials: true });
    source.say('status', { live: true });
    await waitFor(() => expect(asked).toBe(2));
    unread = 1;
    source.say('changed');
    expect(await bell('Avisos, 1 não lido')).toBeVisible();
  });

  it('com o tempo real, não pergunta de minuto em minuto; sem ele, sim', async () => {
    const source = await open();
    source.say('status', { live: true });
    await waitFor(() => expect(asked).toBe(2));
    await wait(3 * POLL_MS);
    expect(asked).toBe(2);
    source.say('status', { live: false });
    await wait(POLL_MS + 100);
    expect(asked).toBe(3);
  });

  it('recusado, busca o sino para renovar o acesso e abre de novo', async () => {
    const source = await open();
    source.refuse();
    await waitFor(() => expect(asked).toBe(2));
    expect(FakeEventSource.all).toHaveLength(1);
    await wait(FIRST_RETRY_MS);
    expect(FakeEventSource.all).toHaveLength(2);
    FakeEventSource.all[1].refuse();
    await wait(FIRST_RETRY_MS);
    expect(FakeEventSource.all).toHaveLength(2);
    await wait(FIRST_RETRY_MS);
    expect(FakeEventSource.all).toHaveLength(3);
  });

  it('com a aba escondida, fecha; de volta, abre outra', async () => {
    const source = await open();
    setVisible('hidden');
    expect(source.readyState).toBe(2);
    setVisible('visible');
    expect(FakeEventSource.all).toHaveLength(2);
  });

  it('busca de novo na hora em que um adiado volta', async () => {
    nextReturnAt = new Date(Date.now() + 5_000).toISOString();
    await open();
    nextReturnAt = null;
    unread = 1;
    await wait(6_000);
    expect(await bell('Avisos, 1 não lido')).toBeVisible();
  });
});
