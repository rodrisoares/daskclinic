import type { ComponentType } from 'react';
import { ApiSection } from './api-section';
import { ButtonsSection } from './buttons-section';
import { ChoicesSection } from './choices-section';
import { EntrySection } from './entry-section';
import { FieldsSection } from './fields-section';
import { HomeSection } from './home-section';
import { NoticesSection } from './notices-section';
import { NotificationsSection } from './notifications-section';
import { OnboardingSection } from './onboarding-section';
import { PatientsSection } from './patients-section';
import { ProfessionalsSection } from './professionals-section';
import { SettingsSection } from './settings-section';
import { StatesSection } from './states-section';
import { SubscriptionSection } from './subscription-section';
import { SupportSection } from './support-section';
import { TableSection } from './table-section';
import { TagsSection } from './tags-section';
import { WindowsSection } from './windows-section';

interface CatalogEntry {
  /** O endereço da seção na página, depois do `#`. */
  id: string;
  title: string;
  /** As telas da versão final para comparar, no claro e no escuro. Vazias sem tela no canvas. */
  light: string[];
  dark: string[];
  Component: ComponentType;
}

/** As peças da página, na ordem. Uma peça nova entra aqui e aparece no índice. */
export const CATALOG: CatalogEntry[] = [
  {
    id: 'botoes',
    title: 'Botões',
    light: ['vf-r8b-adm-usuarios', 'vf-r10b-atendimento'],
    dark: ['vf-r11b-usuarios', 'vf-r11b-chamado'],
    Component: ButtonsSection,
  },
  {
    id: 'etiquetas',
    title: 'Etiquetas',
    light: ['vf-r1b-agenda-dia', 'vf-r8b-adm-usuarios'],
    dark: ['vf-r11b-agenda-dia', 'vf-r11b-usuarios'],
    Component: TagsSection,
  },
  {
    id: 'escolhas',
    title: 'Escolhas e chave',
    light: ['vf-r8b-adm-usuarios', 'vf-r9b-clinicas'],
    dark: ['vf-r11b-usuarios'],
    Component: ChoicesSection,
  },
  {
    id: 'avisos',
    title: 'Faixas e avisos curtos',
    light: ['vf-r8b-adm-usuarios'],
    dark: ['vf-r11b-estados'],
    Component: NoticesSection,
  },
  {
    id: 'central-de-avisos',
    title: 'Avisos do sino',
    light: ['vf-r12-avisos-dono', 'vf-r12-avisos-recepcao'],
    dark: [],
    Component: NotificationsSection,
  },
  {
    id: 'campos',
    title: 'Campos',
    light: ['vf-r8b-config-servico', 'vf-r7a-meu-perfil', 'vf-r7b-login'],
    dark: ['vf-r11b-estados', 'vf-r11b-servico', 'vf-r11b-meu-perfil'],
    Component: FieldsSection,
  },
  {
    id: 'entrada',
    title: 'Telas de entrada',
    light: [
      'vf-r7b-login',
      'vf-r7b-dois-fatores',
      'vf-r14b-exige-2fa',
      'vf-r7a-cadastro',
    ],
    dark: ['vf-r11b-login'],
    Component: EntrySection,
  },
  {
    id: 'assinatura',
    title: 'Assinatura e cadeados',
    light: ['vf-r7b-avisos-assinatura'],
    dark: [],
    Component: SubscriptionSection,
  },
  {
    id: 'acesso-de-suporte',
    title: 'Acesso de suporte',
    light: ['vf-r9b-suporte-entrar', 'vf-r9b-suporte-vendo'],
    dark: [],
    Component: SupportSection,
  },
  {
    id: 'tabela',
    title: 'Tabela e cartões',
    light: ['vf-r8b-adm-usuarios', 'vf-r10b-chamados'],
    dark: ['vf-r11b-usuarios'],
    Component: TableSection,
  },
  {
    id: 'janelas',
    title: 'Janela, painel, folha e confirmação',
    light: ['vf-r8b-adm-usuarios', 'vf-r4b-caixa', 'vf-r1b-cel-agenda'],
    dark: ['vf-r11b-estados', 'vf-r11b-caixa', 'vf-r11b-cel-agenda'],
    Component: WindowsSection,
  },
  {
    id: 'estados',
    title: 'Carregando, vazio e erro',
    light: ['vf-r10b-chamados'],
    dark: ['vf-r11b-estados'],
    Component: StatesSection,
  },
  {
    id: 'api',
    title: 'Conversa com a API',
    light: [],
    dark: [],
    Component: ApiSection,
  },
  {
    id: 'configuracoes',
    title: 'Configurações',
    light: ['vf-r8a-config-clinica', 'vf-r8b-config-parametros'],
    dark: [],
    Component: SettingsSection,
  },
  {
    id: 'profissionais',
    title: 'Profissionais e grade',
    light: ['vf-r8b-config-profissionais', 'vf-r8b-config-servico-versao'],
    dark: [],
    Component: ProfessionalsSection,
  },
  {
    id: 'pacientes',
    title: 'Pacientes',
    light: ['vf-r2a-lista', 'vf-r2b-novo', 'vf-r2a-incompletos'],
    dark: [],
    Component: PatientsSection,
  },
  {
    id: 'inicio',
    title: 'Cartões do Início',
    light: ['vf-r6b-inicio-dono', 'vf-r6b-cel-inicio-dono'],
    dark: [],
    Component: HomeSection,
  },
  {
    id: 'passo-a-passo',
    title: 'Passo a passo inicial',
    light: ['vf-r7b-passo-a-passo'],
    dark: [],
    Component: OnboardingSection,
  },
];
