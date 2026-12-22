import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { App } from '@/App';

/** Monta uma peça em `/peca`, com os providers do sistema e outra tela em `/`. */
export function renderInRouter(element: ReactNode) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <p>outra tela</p> },
      { path: '/peca', element },
    ],
    { initialEntries: ['/', '/peca'] },
  );
  const view = render(
    <App initialSession={null}>
      <RouterProvider router={router} />
    </App>,
  );
  return { ...view, router, user: userEvent.setup() };
}
