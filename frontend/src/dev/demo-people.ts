import type { Person } from '@/lib/session/session';

const CLINICA_MODELO = { id: 'clinica-modelo', name: 'Clínica Modelo' };

/**
 * Uma pessoa por papel, com os nomes das telas, para ver a estrutura sem login.
 * O `main.tsx` só as carrega em desenvolvimento, e elas ficam fora do build.
 */
export const DEMO_PEOPLE: Person[] = [
  {
    id: 'ana',
    name: 'Ana Lima',
    initials: 'AL',
    color: 'rosa',
    profile: 'owner',
    role: 'Dona · também atende',
    accountLine: 'Dona titular · atende como Dra. Ana Lima',
    clinics: [
      { ...CLINICA_MODELO, role: 'Dona titular' },
      {
        id: 'clinica-modelo-jardins',
        name: 'Clínica Modelo Jardins',
        role: 'Dona',
      },
    ],
  },
  {
    id: 'fernanda',
    name: 'Fernanda Lopes',
    initials: 'FL',
    color: 'laranja',
    profile: 'reception',
    role: 'Recepção',
    accountLine: 'Recepção · Clínica Modelo',
    clinics: [{ ...CLINICA_MODELO, role: 'Recepção' }],
  },
  {
    id: 'carla',
    name: 'Carla Souza',
    initials: 'CS',
    color: 'azul',
    profile: 'professional',
    role: 'Profissional',
    accountLine: 'Profissional · Clínica Modelo',
    clinics: [{ ...CLINICA_MODELO, role: 'Profissional' }],
  },
  {
    id: 'bruno',
    name: 'Bruno Teixeira',
    initials: 'BT',
    color: 'cinza',
    profile: 'superAdmin',
    role: 'Super admin',
    accountLine: 'Super admin · equipe da DaskClinic',
    clinics: [],
  },
  {
    id: 'julia',
    name: 'Júlia Ramos',
    initials: 'JR',
    color: 'agua',
    profile: 'supportAgent',
    role: 'Atendente',
    accountLine: 'Atendente · equipe da DaskClinic',
    clinics: [],
  },
];
