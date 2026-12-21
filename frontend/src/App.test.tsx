import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { App } from './App';

describe('App', () => {
  it('mostra o nome do sistema como título da página', () => {
    render(<App />);

    expect(
      screen.getByRole('heading', { level: 1, name: 'DaskClinic' }),
    ).toBeInTheDocument();
  });

  it('avisa que o sistema está em construção', () => {
    render(<App />);

    expect(screen.getByText('Sistema em construção.')).toBeInTheDocument();
  });
});
