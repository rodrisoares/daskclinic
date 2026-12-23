import './lib/forms/zod-setup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { App } from './App';
import { AppCrashBoundary } from './components/errors/app-crash-boundary';
import './index.css';
import { watchLooseErrors } from './lib/errors/loose-errors';
import { appRoutes } from './routes';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Elemento #root não encontrado no index.html.');
}

watchLooseErrors();

// O import dinâmico deixa fora do build as páginas de desenvolvimento. Com o
// import comum, iam junto, mesmo sem uso.
const devRoutes = import.meta.env.DEV
  ? (await import('./dev/dev-routes')).devRoutes
  : [];

// As letras chegam antes da tela: trocadas depois, os títulos mudariam de lugar.
for (const font of ['600 1em Sora', '500 1em Roboto', '700 1em Roboto']) {
  document.fonts.load(font).catch(() => {});
}

createRoot(root).render(
  <StrictMode>
    <AppCrashBoundary>
      <App>
        <RouterProvider router={createBrowserRouter(appRoutes(devRoutes))} />
      </App>
    </AppCrashBoundary>
  </StrictMode>,
);
