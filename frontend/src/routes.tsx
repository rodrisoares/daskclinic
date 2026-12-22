import { Navigate } from 'react-router';
import type { RouteObject } from 'react-router';
import {
  RoutePageCrash,
  RouteScreenCrash,
} from '@/components/errors/route-crash';
import { InternalArea } from '@/components/layout/internal-area';
import { CLINIC_ROOT, PLATFORM_ROOT } from '@/lib/navigation/profile-menus';
import { EntryPage } from '@/pages/entry-page';
import { PlaceholderPage } from '@/pages/placeholder-page';

/**
 * Uma tela nova entra nos `children` da área dela, antes do `*`. A tela que
 * quebra dá lugar ao aviso de erro, e a moldura continua.
 */
function internalRoutes(root: string, platform: boolean): RouteObject {
  return {
    path: root,
    element: <InternalArea platform={platform} />,
    children: [
      {
        errorElement: <RouteScreenCrash />,
        children: [
          { index: true, element: <Navigate to="/" replace /> },
          { path: '*', element: <PlaceholderPage /> },
        ],
      },
    ],
  };
}

const routes: RouteObject[] = [
  { path: '/', element: <EntryPage /> },
  internalRoutes(CLINIC_ROOT, false),
  internalRoutes(PLATFORM_ROOT, true),
  { path: '*', element: <Navigate to="/" replace /> },
];

/** Todas as rotas, com as de desenvolvimento na frente. */
export function appRoutes(devRoutes: RouteObject[] = []): RouteObject[] {
  return [
    { errorElement: <RoutePageCrash />, children: [...devRoutes, ...routes] },
  ];
}
