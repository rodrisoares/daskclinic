import { useRouteError } from 'react-router';
import { PageCrash } from './page-crash';
import { ScreenCrash } from './screen-crash';

/** O `errorElement` das telas de dentro da moldura. */
export function RouteScreenCrash() {
  return <ScreenCrash error={useRouteError()} />;
}

/** O `errorElement` de todo o resto. */
export function RoutePageCrash() {
  return <PageCrash error={useRouteError()} />;
}
