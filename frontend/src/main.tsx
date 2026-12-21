import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { App } from './App';
import './index.css';
import { routes } from './routes';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Elemento #root não encontrado no index.html.');
}

// O import dinâmico deixa as pessoas fictícias fora do build. Com o import
// comum, a lista ia junto, mesmo sem uso.
const demoPeople = import.meta.env.DEV
  ? (await import('./dev/demo-people')).DEMO_PEOPLE
  : [];

createRoot(root).render(
  <StrictMode>
    <App demoPeople={demoPeople}>
      <RouterProvider router={createBrowserRouter(routes)} />
    </App>
  </StrictMode>,
);
