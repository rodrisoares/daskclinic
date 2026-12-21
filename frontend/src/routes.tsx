import { Navigate } from 'react-router';
import type { RouteObject } from 'react-router';
import { InternalArea } from '@/components/layout/internal-area';
import { CLINIC_ROOT, PLATFORM_ROOT } from '@/lib/navigation/profile-menus';
import { EntryPage } from '@/pages/entry-page';
import { PlaceholderPage } from '@/pages/placeholder-page';

/** Uma tela nova entra nos `children` da área dela, antes do `*`. */
function internalRoutes(root: string, platform: boolean): RouteObject {
  return {
    path: root,
    element: <InternalArea platform={platform} />,
    children: [
      { index: true, element: <Navigate to="/" replace /> },
      { path: '*', element: <PlaceholderPage /> },
    ],
  };
}

export const routes: RouteObject[] = [
  { path: '/', element: <EntryPage /> },
  internalRoutes(CLINIC_ROOT, false),
  internalRoutes(PLATFORM_ROOT, true),
  { path: '*', element: <Navigate to="/" replace /> },
];
