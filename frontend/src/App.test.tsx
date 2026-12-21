import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEMO_PEOPLE } from '@/dev/demo-people';
import { PROFILE_MENUS } from '@/lib/navigation/profile-menus';
import { renderApp } from '@/test/render-app';

describe('página de entrada', () => {
  it('sem as pessoas fictícias, só avisa que o sistema está em construção', () => {
    renderApp('/', { demoPeople: [] });

    expect(
      screen.getByRole('heading', { level: 1, name: 'DaskClinic' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Sistema em construção.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('sem as pessoas fictícias, uma pessoa guardada não entra', () => {
    const { path } = renderApp('/app/inicio', { as: 'ana', demoPeople: [] });

    expect(path()).toBe('/');
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it.each(DEMO_PEOPLE)('$name entra na tela inicial do papel', async (item) => {
    const { user, path } = renderApp();

    await user.click(screen.getByRole('button', { name: RegExp(item.name) }));

    expect(path()).toBe(PROFILE_MENUS[item.profile].home);
    expect(screen.getByRole('navigation')).toBeInTheDocument();
  });

  it('quem já entrou vai direto para a tela inicial', () => {
    expect(renderApp('/', { as: 'julia' }).path()).toBe('/plataforma/chamados');
  });
});

describe('áreas', () => {
  it('sem ninguém no sistema, volta para a entrada', () => {
    expect(renderApp('/app/agenda').path()).toBe('/');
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
