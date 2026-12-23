import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderApp } from '@/test/render-app';

describe('endereço que não existe', () => {
  it.each([
    ['ana', '/app/inicio'],
    ['fernanda', '/app/inicio'],
    ['carla', '/app/inicio'],
    ['bruno', '/plataforma/visao-geral'],
    ['julia', '/plataforma/chamados'],
  ] as const)('%s vai para a tela inicial do papel', (as, home) => {
    expect(renderApp('/nao-existe', { as }).path()).toBe(home);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('sem ninguém no sistema, leva ao login', () => {
    expect(renderApp('/nao-existe').path()).toBe('/entrar');
  });
});

describe('áreas', () => {
  it('sem ninguém no sistema, volta para o login', () => {
    expect(renderApp('/app/agenda').path()).toBe('/entrar');
  });

  it('a clínica não abre a área da plataforma', () => {
    const { path } = renderApp('/plataforma/clinicas', { as: 'ana' });
    expect(path()).toBe('/app/inicio');
  });

  it('a plataforma não abre a área da clínica', () => {
    const { path } = renderApp('/app/pacientes', { as: 'bruno' });
    expect(path()).toBe('/plataforma/visao-geral');
  });

  it('um endereço fora do menu do papel mostra "Página não encontrada"', async () => {
    const { user, path } = renderApp('/app/relatorios', { as: 'fernanda' });

    expect(
      screen.getByRole('heading', { name: 'Página não encontrada' }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('link', { name: 'Voltar ao início' }));
    expect(path()).toBe('/app/inicio');
  });

  it('a raiz da área e um endereço desconhecido levam ao início', () => {
    expect(renderApp('/app', { as: 'ana' }).path()).toBe('/app/inicio');
    expect(renderApp('/xyz', { as: 'ana' }).path()).toBe('/app/inicio');
  });

  it('o título da aba segue a tela', () => {
    renderApp('/app/configuracoes/salas', { as: 'ana' });
    expect(document.title).toBe('Salas e equipamentos · DaskClinic');
  });
});
