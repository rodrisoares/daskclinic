// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { findCurrent, isGroup, matchesPath, splitForMobile } from './menu';
import {
  isPlatformProfile,
  PLATFORM_ROOT,
  PROFILE_MENUS,
} from './profile-menus';
import type { ProfileKey } from './profile-menus';

const PROFILES = Object.keys(PROFILE_MENUS) as ProfileKey[];
const labels = (key: ProfileKey) =>
  PROFILE_MENUS[key].entries.map((entry) => entry.label);

describe('menus por papel', () => {
  it('cada papel tem os itens da tela, na ordem', () => {
    expect(labels('owner')).toEqual([
      'Início',
      'Agenda',
      'Pacientes',
      'Vendas',
      'Financeiro',
      'Relatórios',
      'Estoque',
      'Configurações',
      'Administração',
    ]);
    expect(labels('reception')).toEqual([
      'Início',
      'Agenda',
      'Pacientes',
      'Caixa e cobranças',
      'Vendas',
    ]);
    expect(labels('professional')).toEqual([
      'Início',
      'Minha agenda',
      'Pacientes',
      'Orçamentos',
      'Meus números',
    ]);
    expect(labels('superAdmin')).toEqual([
      'Visão geral',
      'Clínicas',
      'Clínicas em risco',
      'Financeiro',
      'Suporte',
      'Plataforma',
      'Clínica de demonstração',
    ]);
    expect(labels('supportAgent')).toEqual([
      'Chamados',
      'Clínicas',
      'Clínicas em risco',
      'Central de ajuda',
      'Modelos de resposta',
    ]);
  });

  it.each(PROFILES)('%s: endereços sem repetição e na área certa', (key) => {
    const menu = PROFILE_MENUS[key];
    const paths = [
      ...menu.entries.flatMap((entry) =>
        isGroup(entry) ? entry.children : [entry],
      ),
      ...menu.pages,
    ].map((link) => link.to);

    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toContain(menu.home);
    for (const path of paths) {
      expect(path.startsWith(`${PLATFORM_ROOT}/`)).toBe(isPlatformProfile(key));
    }
  });

  it.each(PROFILES)('%s: a barra do celular tem até 5 lugares', (key) => {
    const menu = PROFILE_MENUS[key];
    const { bar, more } = splitForMobile(menu);

    // Um nome errado na lista sumiria da barra sem avisar.
    expect(bar).toHaveLength(menu.bar.length);
    expect(bar.length + more.length).toBe(menu.entries.length);
    expect(bar.length + (more.length > 0 ? 1 : 0)).toBeLessThanOrEqual(5);
  });
});

describe('tela atual', () => {
  const menu = PROFILE_MENUS.owner;

  it('uma tela de dentro marca o item dela', () => {
    expect(findCurrent(menu, '/app/pacientes/123')?.label).toBe('Pacientes');
    expect(findCurrent(menu, '/app/pacientes/')?.label).toBe('Pacientes');
  });

  it('o endereço mais específico ganha', () => {
    expect(findCurrent(menu, '/app/ajuda/chamados')?.label).toBe(
      'Meus chamados',
    );
    expect(findCurrent(menu, '/app/ajuda')?.label).toBe('Central de ajuda');
  });

  it('um começo de nome parecido não conta', () => {
    expect(matchesPath('/app/agenda', '/app/agenda-antiga')).toBe(false);
    expect(findCurrent(menu, '/app/outra')).toBeUndefined();
  });
});
