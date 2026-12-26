import { screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { beforeEach, expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import type { SessionView } from '@/lib/session/session-api';
import { server } from '@/test/msw/server';
import { myProfessional } from '@/test/professionals';
import { renderApp } from '@/test/render-app';
import { SESSIONS } from '@/test/sessions';
import { stubResizeObserver } from '@/test/support';

vi.mock('@/lib/images/image-file', async (original) => ({
  ...(await original<object>()),
  // O jsdom não abre imagens.
  preparePhoto: (file: File) =>
    Promise.resolve(new Blob([file], { type: 'image/jpeg' })),
}));

const withPhoto = (photoVersion: string | null): SessionView => ({
  ...SESSIONS.ana,
  user: { ...SESSIONS.ana.user, photoVersion },
});

beforeEach(() => {
  stubResizeObserver();
  server.use(
    http.get(apiUrl('/account/email-change'), () =>
      HttpResponse.json({ pending: null }),
    ),
    http.get(apiUrl('/my-professional'), () =>
      HttpResponse.json(myProfessional()),
    ),
  );
});

const photos = () =>
  [...document.querySelectorAll('img')].filter(({ src }) =>
    src.includes('/people/ana/photo'),
  );

it('envia a foto, que aparece também no menu', async () => {
  let type = '';
  server.use(
    http.put(apiUrl('/account/photo'), ({ request }) => {
      type = request.headers.get('Content-Type') ?? '';
      return HttpResponse.json(withPhoto('p1'));
    }),
  );
  const { user } = renderApp('/app/meu-perfil', { session: withPhoto(null) });
  await screen.findByRole('button', { name: 'Trocar foto' });
  expect(photos()).toHaveLength(0);
  await user.upload(
    screen.getByTestId('image-input'),
    new File(['x'], 'eu.jpg', { type: 'image/jpeg' }),
  );
  await screen.findByRole('button', { name: 'Remover' });
  expect(type).toBe('image/jpeg');
  expect(photos().length).toBeGreaterThan(1);
});

it('remover pergunta antes', async () => {
  const removed = vi.fn();
  server.use(
    http.delete(apiUrl('/account/photo'), () => {
      removed();
      return HttpResponse.json(withPhoto(null));
    }),
  );
  const { user } = renderApp('/app/meu-perfil', { session: withPhoto('p1') });
  await user.click(await screen.findByRole('button', { name: 'Remover' }));
  const dialog = await screen.findByRole('alertdialog');
  expect(removed).not.toHaveBeenCalled();
  await user.click(
    [...dialog.querySelectorAll('button')].find(
      ({ textContent }) => textContent === 'Remover',
    ) as HTMLElement,
  );
  await waitFor(() => expect(photos()).toHaveLength(0));
  expect(removed).toHaveBeenCalledOnce();
});
