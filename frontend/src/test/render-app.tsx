import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { App } from '@/App';
import { DEMO_PEOPLE } from '@/dev/demo-people';
import { devRoutes } from '@/dev/dev-routes';
import type { Person } from '@/lib/session/session';
import { routes } from '@/routes';

interface RenderAppOptions {
  /** O id da pessoa fictícia que já está no sistema. */
  as?: string;
  demoPeople?: Person[];
}

/** Abre o sistema num endereço, com as rotas de verdade e as de desenvolvimento. */
export function renderApp(
  path = '/',
  { as, demoPeople = DEMO_PEOPLE }: RenderAppOptions = {},
) {
  if (as) window.localStorage.setItem('daskclinic:demo-person', as);
  const router = createMemoryRouter([...devRoutes, ...routes], {
    initialEntries: [path],
  });
  const view = render(
    <App demoPeople={demoPeople}>
      <RouterProvider router={router} />
    </App>,
  );
  return {
    ...view,
    router,
    user: userEvent.setup(),
    path: () => router.state.location.pathname,
  };
}
