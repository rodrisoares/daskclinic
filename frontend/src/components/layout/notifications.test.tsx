import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it } from 'vitest';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { NotificationsPopover } from './notifications';

describe('número do sino', () => {
  it.each([
    [1, 'Avisos, 1 não lido', '1'],
    [5, 'Avisos, 5 não lidos', '5'],
    [120, 'Avisos, 120 não lidos', '99+'],
  ])('com %i, diz "%s" e mostra %s', (unread, name, badge) => {
    render(
      <MemoryRouter>
        <NotificationsPopover menu={PROFILE_MENUS.owner} unread={unread} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('button', { name })).toHaveTextContent(badge);
  });
});
