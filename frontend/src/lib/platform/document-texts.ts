import type { TagTone } from '@/components/ui/status-tag';
import type { LegalSection } from '@/lib/legal/legal-documents';
import { parseSections } from '@/lib/legal/legal-documents';
import { formatDate } from '@/lib/format/format';
import { firstNameOf, joinNames } from '@/lib/session/person';
import { personRole } from './clinic-people';
import type {
  AcceptanceClinic,
  DocumentKind,
  DocumentVersion,
  DocumentView,
} from './documents-api';
import { platformDate, platformDay } from './platform-days';

interface DocumentText {
  name: string;
  /** Com o artigo, no começo de uma frase: "O Contrato". */
  subject: string;
  /** "dos Termos de uso" */
  of: string;
  who: string;
  whoDetail: string;
}

export const DOCUMENT_TEXTS: Record<DocumentKind, DocumentText> = {
  TERMS_OF_USE: {
    name: 'Termos de uso',
    subject: 'Os Termos de uso já têm',
    of: 'dos Termos de uso',
    who: 'Todas as pessoas das clínicas',
    whoDetail:
      'Donos, recepção e profissionais aceitam no próximo acesso. A equipe da plataforma não aceita.',
  },
  PRIVACY_POLICY: {
    name: 'Política de privacidade',
    subject: 'A Política de privacidade já tem',
    of: 'da Política de privacidade',
    who: 'Todas as pessoas das clínicas',
    whoDetail:
      'Donos, recepção e profissionais aceitam no próximo acesso. A equipe da plataforma não aceita.',
  },
  DATA_PROCESSING_AGREEMENT: {
    name: 'Contrato de tratamento de dados',
    subject: 'O Contrato já tem',
    of: 'do Contrato',
    who: 'Só quem é titular, em nome da clínica',
    whoDetail:
      'Uma versão nova trava só quem é titular. O resto da equipe continua trabalhando.',
  },
  LINK_PRIVACY_POLICY: {
    name: 'Política de privacidade do link',
    subject: 'A Política do link já tem',
    of: 'da Política do link',
    who: 'Pacientes, ao agendar pelo link',
    whoDetail:
      'Texto único da DaskClinic, com os dados de cada clínica. A clínica não edita.',
  },
};

export const currentOf = ({ versions }: DocumentView) =>
  versions.find(({ status }) => status === 'IN_FORCE');

export const scheduledOf = ({ versions }: DocumentView) =>
  versions.find(({ status }) => status === 'SCHEDULED');

export const nextVersionOf = ({ versions }: DocumentView): number =>
  Math.max(0, ...versions.map(({ version }) => version)) + 1;

const count = (value: number, one: string, many: string) =>
  `${value.toLocaleString('pt-BR')} ${value === 1 ? one : many}`;

export const people = (value: number) => count(value, 'pessoa', 'pessoas');
export const holders = (value: number) => count(value, 'titular', 'titulares');
export const clinics = (value: number) => count(value, 'clínica', 'clínicas');

export const percent = (part: number, total: number): number =>
  total === 0 ? 0 : Math.floor((part / total) * 100);

/** "hoje" ou "22/12/2026" */
export const dayOrToday = (at: string, now: number): string =>
  platformDay(at) === platformDay(now) ? 'hoje' : platformDate(at);

export function versionStatus(
  { status, effectiveAt }: DocumentVersion,
  now: number,
): { label: string; tone: TagTone } {
  if (status === 'SCHEDULED') return { label: 'Agendada', tone: 'info' };
  if (status === 'REPLACED') return { label: 'Substituída', tone: 'neutral' };
  return {
    label:
      platformDay(effectiveAt) === platformDay(now)
        ? 'Em vigor desde hoje'
        : 'Em vigor',
    tone: 'success',
  };
}

/** Os aceites de uma versão, na linha dela. */
export function versionAcceptances(
  { kind, totals }: DocumentView,
  version: DocumentVersion,
): { value: string; detail: string } {
  const isContract = kind === 'DATA_PROCESSING_AGREEMENT';
  if (version.status === 'SCHEDULED') {
    return {
      value: `Começa em ${platformDate(version.effectiveAt)}`,
      detail: DOCUMENT_TEXTS[kind].who,
    };
  }
  if (!totals) {
    return {
      value: 'Em breve',
      detail: 'Os aceites das pacientes, quando o link de agendamento existir',
    };
  }
  if (version.status === 'REPLACED') {
    return {
      value: isContract
        ? holders(version.acceptedClinics)
        : people(version.acceptedPeople),
      detail: 'Os aceites dela ficam guardados',
    };
  }
  return isContract
    ? {
        value: `${totals.completeClinics} de ${holders(totals.clinics)}`,
        detail: 'Um aceite por clínica',
      }
    : {
        value: `${totals.acceptedPeople} de ${people(totals.people)}`,
        detail: `${percent(totals.acceptedPeople, totals.people)}% das pessoas`,
      };
}

export interface DocumentNumber {
  label: string;
  value: string;
  detail: string;
}

/** Os números do alto da tela, para o documento escolhido. */
export function documentNumbers(
  view: DocumentView,
  now: number,
): DocumentNumber[] {
  const { kind, totals } = view;
  const current = currentOf(view);
  const scheduled = scheduledOf(view);
  const published = (version: DocumentVersion) =>
    `Publicada em ${platformDate(version.createdAt)}${version.createdByName ? ` por ${firstNameOf(version.createdByName)}` : ''}.`;
  const inForce: DocumentNumber = current
    ? {
        label: 'Em vigor',
        value: `v${current.version}`,
        detail: `Desde ${dayOrToday(current.effectiveAt, now)}. ${published(current)}`,
      }
    : { label: 'Em vigor', value: 'Nenhuma', detail: 'Ainda não há versão.' };
  const name = current ? `a v${current.version}` : '';

  if (kind === 'LINK_PRIVACY_POLICY') {
    return [
      inForce,
      {
        label: 'Aceites de pacientes',
        value: 'Em breve',
        detail: 'Ao agendar pelo link, em todas as clínicas.',
      },
      {
        label: 'Quem edita o texto',
        value: 'Só a DaskClinic',
        detail: 'O texto leva o nome, o CNPJ e o contato de cada clínica.',
      },
    ];
  }
  if (!totals) return [inForce];
  if (kind === 'DATA_PROCESSING_AGREEMENT') {
    return [
      inForce,
      ...(scheduled
        ? [
            {
              label: 'Agendada',
              value: `v${scheduled.version}`,
              detail: `Começa em ${platformDate(scheduled.effectiveAt)}. ${published(scheduled)}`,
            },
          ]
        : []),
      {
        label: `Aceitaram ${name}`,
        value: `${totals.completeClinics} de ${totals.clinics}`,
        detail: 'Um titular por clínica, em nome dela.',
      },
      {
        label: 'Quem fica travado',
        value: 'Só titulares',
        detail: 'A equipe continua trabalhando até o aceite.',
      },
    ];
  }
  const missing = totals.people - totals.acceptedPeople;
  return [
    inForce,
    {
      label: `Aceitaram ${name}`,
      value: totals.acceptedPeople.toLocaleString('pt-BR'),
      detail: `${percent(totals.acceptedPeople, totals.people)}% das ${people(totals.people)} das clínicas.`,
    },
    {
      label: 'Faltam aceitar',
      value: missing.toLocaleString('pt-BR'),
      detail: 'Veem "Os termos mudaram" no próximo acesso.',
    },
    {
      label: 'Clínicas com todos',
      value: `${totals.completeClinics} de ${totals.clinics}`,
      detail: `${totals.partialClinics} com parte da equipe e ${totals.emptyClinics} sem nenhum aceite.`,
    },
  ];
}

/** O que acontece ao agendar a versão. */
export function publishEffects(
  view: DocumentView,
  version: number,
  effectiveOn: string,
): string[] {
  const day = effectiveOn ? formatDate(effectiveOn) : 'a data escolhida';
  const audit =
    'A versão nova, a data e quem publicou ficam na auditoria da plataforma.';
  switch (view.kind) {
    case 'DATA_PROCESSING_AGREEMENT':
      return [
        `Em ${day}, cada titular vê "Os termos mudaram" no próximo acesso. Só quem é titular fica travado até aceitar.`,
        audit,
      ];
    case 'LINK_PRIVACY_POLICY':
      return [
        `A partir de ${day}, as pacientes aceitam a v${version} ao agendar pelo link.`,
        'Os aceites antigos continuam guardados com a versão deles.',
        audit,
      ];
    default:
      return [
        `Em ${day}, ${view.totals ? `as ${people(view.totals.people)}` : 'as pessoas'} das clínicas veem "Os termos mudaram" no próximo acesso, com o resumo. Só segue quem aceitar.`,
        `Quem entrar por convite ou se cadastrar depois aceita direto a v${version}.`,
        'A equipe da plataforma não aceita.',
        audit,
      ];
  }
}

/** As seções do texto, com as que mudaram desde a versão anterior. */
export function markNewSections(
  body: string,
  previousBody: string | null,
): (LegalSection & { isNew: boolean })[] {
  const sameAs = (section: LegalSection) =>
    JSON.stringify([
      section.title,
      section.paragraphs.map((text) => text.replace(/\s+/g, ' ')),
    ]);
  const before =
    previousBody === null
      ? null
      : new Set(parseSections(previousBody).map(sameAs));
  return parseSections(body).map((section) => ({
    ...section,
    isNew: before !== null && !before.has(sameAs(section)),
  }));
}

export type ClinicProgress = 'ALL' | 'PARTIAL' | 'NONE';

export const progressOf = ({
  accepted,
  total,
}: Pick<AcceptanceClinic, 'accepted' | 'total'>): ClinicProgress =>
  accepted >= total ? 'ALL' : accepted === 0 ? 'NONE' : 'PARTIAL';

export const PROGRESS: Record<
  ClinicProgress,
  { label: string; tone: TagTone }
> = {
  ALL: { label: 'Todos aceitaram', tone: 'success' },
  PARTIAL: { label: 'Falta alguém', tone: 'warning' },
  NONE: { label: 'Ninguém aceitou', tone: 'danger' },
};

const MAX_NAMES = 3;

/** "Faltam Paulo, Beatriz e Lucas.", ou "e mais 4" quando são muitas. */
export function missingText(clinic: AcceptanceClinic): string {
  const names = clinic.people
    .filter(({ acceptedAt }) => !acceptedAt)
    .map(({ name }) => firstNameOf(name));
  if (names.length === 0) return 'Ninguém falta.';
  const shown =
    names.length > MAX_NAMES
      ? [
          ...names.slice(0, MAX_NAMES - 1),
          `mais ${names.length - MAX_NAMES + 1}`,
        ]
      : names;
  return `${names.length === 1 ? 'Falta' : 'Faltam'} ${joinNames(shown)}.`;
}

export interface AcceptanceRow {
  id: string;
  name: string;
  clinics: string;
  role: string;
  acceptedAt: string | null;
  lastAccessAt: string | null;
}

/** Cada pessoa uma vez, com as clínicas dela juntas: o aceite é por pessoa. */
export function acceptancePeople(list: AcceptanceClinic[]): AcceptanceRow[] {
  const found = new Map<
    string,
    { row: AcceptanceRow; clinics: string[]; roles: Set<string> }
  >();
  for (const clinic of list) {
    for (const person of clinic.people) {
      const known = found.get(person.userId);
      if (known) {
        known.clinics.push(clinic.name);
        known.roles.add(personRole(person));
      } else {
        const { userId: id, name, acceptedAt, lastAccessAt } = person;
        found.set(id, {
          row: { id, name, clinics: '', role: '', acceptedAt, lastAccessAt },
          clinics: [clinic.name],
          roles: new Set([personRole(person)]),
        });
      }
    }
  }
  return [...found.values()].map(({ row, clinics: names, roles }) => ({
    ...row,
    clinics: joinNames(names),
    role: [...roles].join(' · '),
  }));
}
