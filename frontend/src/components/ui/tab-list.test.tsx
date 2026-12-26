import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { TabList } from './tab-list';

const TABS = [
  { id: 'a', label: 'Primeira' },
  { id: 'b', label: 'Segunda' },
  { id: 'c', label: 'Terceira' },
] as const;

function Tabs() {
  const [current, setCurrent] = useState<'a' | 'b' | 'c'>('a');
  return (
    <TabList
      {...{ tabs: TABS, current }}
      label="Abas"
      onChange={setCurrent}
      scrolls
    />
  );
}

afterEach(() => vi.restoreAllMocks());

it('a aba aberta fica à vista, para os dois lados', async () => {
  // Cada aba com 100 de largura, numa lista de 150.
  vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockImplementation(
    function (this: HTMLElement) {
      const index = TABS.findIndex(({ label }) => label === this.textContent);
      return Math.max(index, 0) * 100;
    },
  );
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(150);
  const user = userEvent.setup();
  render(<Tabs />);
  const list = screen.getByRole('tablist', { name: 'Abas' });
  expect(list.scrollLeft).toBe(0);
  await user.click(screen.getByRole('tab', { name: 'Terceira' }));
  expect(list.scrollLeft).toBe(150);
  await user.keyboard('{Home}');
  expect(screen.getByRole('tab', { name: 'Primeira' })).toHaveFocus();
  expect(list.scrollLeft).toBe(0);
});
