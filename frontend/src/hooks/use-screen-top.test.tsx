import { act, render } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { expect, it, vi } from 'vitest';
import { useScreenTop } from './use-screen-top';

function Screen() {
  useScreenTop();
  return null;
}

it('sobe ao topo só numa tela nova', async () => {
  const scroll = vi.fn();
  window.scrollTo = scroll;
  const router = createMemoryRouter([{ path: '*', element: <Screen /> }], {
    initialEntries: ['/lista'],
  });
  render(<RouterProvider router={router} />);
  const go = (to: string | number) =>
    act(async () => {
      await (typeof to === 'number'
        ? router.navigate(to)
        : router.navigate(to));
    });
  expect(scroll).not.toHaveBeenCalled();
  await go('/lista?aba=dados');
  expect(scroll).not.toHaveBeenCalled();
  await go('/pessoa');
  expect(scroll).toHaveBeenCalledExactlyOnceWith({
    ...{ top: 0, behavior: 'instant' },
  });
  // O navegador repõe o ponto em que a pessoa estava.
  await go(-1);
  expect(scroll).toHaveBeenCalledTimes(1);
});
