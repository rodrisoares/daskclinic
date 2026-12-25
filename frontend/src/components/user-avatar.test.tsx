import { fireEvent, render, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { expect, it, vi } from 'vitest';
import { apiUrl } from '@/lib/api/api-url';
import { server } from '@/test/msw/server';
import { UserAvatar } from './user-avatar';

const avatar = (photo?: string) => (
  <UserAvatar initials="AL" color="rosa" photo={photo} />
);

it('tenta a foto mais uma vez, com a sessão renovada, e volta às iniciais', async () => {
  const asked = vi.fn();
  server.use(
    http.get(apiUrl('/auth/session'), () => {
      asked();
      return HttpResponse.json({});
    }),
  );
  const { container, rerender } = render(avatar('/foto?v=1'));
  const photo = () => container.querySelector('img') as HTMLElement;
  expect(photo()).toHaveAttribute('src', '/foto?v=1');
  fireEvent.error(photo());
  await waitFor(() =>
    expect(photo()).toHaveAttribute('src', '/foto?v=1#retry'),
  );
  fireEvent.error(photo());
  expect(photo()).toBeNull();
  expect(container).toHaveTextContent('AL');
  expect(asked).toHaveBeenCalledOnce();
  // Uma foto nova começa do zero.
  rerender(avatar('/foto?v=2'));
  expect(photo()).toHaveAttribute('src', '/foto?v=2');
});

it('sem foto, só as iniciais', () => {
  const { container } = render(avatar());
  expect(container.querySelector('img')).toBeNull();
});
