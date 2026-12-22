import type { RouteObject } from 'react-router';
import { ComponentsPage } from './components-page/components-page';

/** As páginas que só existem em desenvolvimento. O `main.tsx` as põe no roteador. */
export const devRoutes: RouteObject[] = [
  { path: '/dev/componentes', Component: ComponentsPage },
];
