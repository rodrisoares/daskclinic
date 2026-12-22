import { render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import type { InitialEntry } from 'react-router';
import { App } from '@/App';
import { devRoutes } from '@/dev/dev-routes';
import type { SessionView } from '@/lib/session/session-api';
import { appRoutes } from '@/routes';
import { SESSIONS } from './sessions';
import type { SessionName } from './sessions';

interface RenderAppOptions {
  /** Quem já está no sistema, pelo nome. */
  as?: SessionName;
  /** Outra sessão. `undefined` deixa a página perguntar à API, como de verdade. */
  session?: SessionView | null;
}

/** Abre o sistema num endereço, com as rotas de verdade e as de desenvolvimento. */
export function renderApp(
  path: InitialEntry = '/',
  options: RenderAppOptions = {},
) {
  const session =
    'session' in options
      ? options.session
      : options.as
        ? SESSIONS[options.as]
        : null;
  const router = createMemoryRouter(appRoutes(devRoutes), {
    initialEntries: [path],
  });
  const view = render(
    <App initialSession={session}>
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
