import { z } from 'zod';
import { isCnpj, isCpf } from '@/lib/format/documents';
import { formatDate } from '@/lib/format/format';
import { applyMask, removeMask } from '@/lib/format/masks';
import { cep, optionalText, phone, requiredText } from '@/lib/forms/schemas';
import { clockTime } from '@/lib/notifications/notification-times';
import { CLINIC_TYPES } from '@/lib/platform/clinic-texts';
import type { ClinicType } from '@/lib/platform/clinics-api';
import { isBrandColor } from './brand-color';
import type {
  ClinicProfile,
  ClinicProfileChanges,
  DocumentType,
} from './clinic-settings-api';
import type { SettingsChange } from './settings-change';

/** O começo do endereço público de cada clínica. */
export const PUBLIC_HOST = 'daskclinic.com.br/';
/** As trocas do nome no link que cabem em 90 dias. */
export const MAX_SLUG_CHANGES = 3;

/** Os fusos do Brasil: na lista de escolha e, curto, no "o que muda". */
export const TIME_ZONES: Record<string, { label: string; short: string }> = {
  'America/Sao_Paulo': {
    label: 'Horário de Brasília (UTC−3)',
    short: 'Brasília (UTC−3)',
  },
  'America/Manaus': {
    label: 'Amazonas (UTC−4)',
    short: 'Amazonas (UTC−4)',
  },
  'America/Cuiaba': {
    label: 'Mato Grosso (UTC−4)',
    short: 'Mato Grosso (UTC−4)',
  },
  'America/Rio_Branco': { label: 'Acre (UTC−5)', short: 'Acre (UTC−5)' },
  'America/Noronha': {
    label: 'Fernando de Noronha (UTC−2)',
    short: 'Noronha (UTC−2)',
  },
};

export const STATES =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(
    ' ',
  );

/** O que a tela guarda: tudo em texto, com as máscaras. */
export interface ProfileValues {
  name: string;
  type: string;
  documentType: DocumentType;
  document: string;
  brandColor: string;
  phone: string;
  instagram: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string;
  district: string;
  city: string;
  state: string;
  timezone: string;
  slug: string;
}

/** O nome de usuário, do que foi digitado ou colado: "@modelo" ou o endereço. */
export const instagramUser = (text: string): string =>
  text
    .trim()
    .toLowerCase()
    .replace(/^(https?:\/\/)?(www\.)?instagram\.com\//, '')
    .replace(/^@/, '')
    .replace(/[/?#].*$/, '');

const documentMask = (type: DocumentType) =>
  type === 'CPF' ? ('cpf' as const) : ('cnpj' as const);

export function toProfileValues(profile: ClinicProfile): ProfileValues {
  const documentType = profile.documentType ?? 'CNPJ';
  return {
    name: profile.name,
    type: profile.type ?? '',
    documentType,
    document: applyMask(documentMask(documentType), profile.document ?? ''),
    brandColor: profile.brandColor,
    phone: applyMask('phone', profile.phone ?? ''),
    instagram: profile.instagram ? `@${profile.instagram}` : '',
    postalCode: applyMask('cep', profile.postalCode ?? ''),
    street: profile.street ?? '',
    number: profile.number ?? '',
    complement: profile.complement ?? '',
    district: profile.district ?? '',
    city: profile.city ?? '',
    state: profile.state ?? '',
    timezone: profile.timezone,
    slug: profile.slug,
  };
}

export const COLOR_PROBLEM =
  'A cor precisa estar no formato #RRGGBB, por exemplo #1976D2.';

const profileFields = z.object({
  name: requiredText('Escreva o nome da clínica.', 120),
  type: z.string(),
  documentType: z.enum(['CNPJ', 'CPF']),
  document: z.string(),
  brandColor: z.string().refine(isBrandColor, COLOR_PROBLEM),
  phone: phone(),
  instagram: z
    .string()
    .refine(
      (text) => /^[a-z0-9._]{0,30}$/.test(instagramUser(text)),
      'Digite o nome de usuário do Instagram, como @clinicamodelo.',
    ),
  postalCode: cep(),
  street: optionalText(160),
  number: optionalText(20),
  complement: optionalText(80),
  district: optionalText(100),
  city: optionalText(100),
  state: z.string(),
  timezone: z.string().min(1, 'Escolha o fuso da clínica.'),
  slug: z.string(),
});

/**
 * Só confere. O que vai para a API sai do `profileDraft()`. O documento que já
 * estava salvo passa sem conferir de novo, como na API: senão, ele impediria de
 * salvar os outros campos.
 */
export const profileSchema = (
  saved: Pick<ProfileValues, 'documentType' | 'document'>,
) =>
  profileFields.superRefine(({ documentType, document }, context) => {
    const isSaved =
      documentType === saved.documentType && document === saved.document;
    const isValid = documentType === 'CPF' ? isCpf : isCnpj;
    if (isSaved || document.trim() === '' || isValid(document)) return;
    context.addIssue({
      code: 'custom',
      path: ['document'],
      message:
        documentType === 'CPF'
          ? 'CPF inválido. Confira os números.'
          : 'CNPJ inválido. Confira o que foi digitado.',
    });
  });

/** O que a tela tem agora, como a API guarda. */
function toStored(values: ProfileValues) {
  const text = (value: string) => value.trim() || null;
  const document =
    removeMask(documentMask(values.documentType), values.document) || null;
  return {
    name: values.name.trim(),
    type: (values.type || null) as ClinicType | null,
    // Sem o número, o tipo não quer dizer nada.
    documentType: document ? values.documentType : null,
    document,
    brandColor: values.brandColor.trim().toUpperCase(),
    phone: removeMask('phone', values.phone) || null,
    instagram: instagramUser(values.instagram) || null,
    postalCode: removeMask('cep', values.postalCode) || null,
    street: text(values.street),
    number: text(values.number),
    complement: text(values.complement),
    district: text(values.district),
    city: text(values.city),
    state: values.state || null,
    timezone: values.timezone,
    slug: values.slug.trim(),
  };
}

type Stored = ReturnType<typeof toStored>;
type Field = keyof Stored;

const LABELS: Record<Field, string> = {
  name: 'Nome da clínica',
  type: 'Tipo de clínica',
  documentType: 'Documento',
  document: 'CNPJ ou CPF',
  brandColor: 'Cor da clínica',
  phone: 'Telefone e WhatsApp',
  instagram: 'Instagram',
  postalCode: 'CEP',
  street: 'Rua',
  number: 'Número',
  complement: 'Complemento',
  district: 'Bairro',
  city: 'Cidade',
  state: 'UF',
  timezone: 'Fuso horário',
  slug: 'Endereço do link',
};

const ADDRESS: Field[] = [
  'postalCode',
  'street',
  'number',
  'complement',
  'district',
  'city',
  'state',
];

function shown(field: Field, stored: Stored | ClinicProfile): string {
  const value = stored[field];
  if (value === null || value === '') return '(vazio)';
  if (field === 'type') return CLINIC_TYPES[value as ClinicType];
  if (field === 'timezone') return TIME_ZONES[value]?.short ?? value;
  if (field === 'slug') return PUBLIC_HOST + value;
  if (field === 'phone') return applyMask('phone', value);
  if (field === 'instagram') return `@${value}`;
  if (field === 'postalCode') return applyMask('cep', value);
  if (field === 'document') {
    return applyMask(documentMask(stored.documentType ?? 'CNPJ'), value);
  }
  return value;
}

export interface ProfileDraft {
  /** O que vai para a API. */
  changes: ClinicProfileChanges;
  /** As linhas do "o que muda". */
  rows: SettingsChange[];
  /** O que acontece depois de salvar. */
  effects: string[];
}

/** A diferença entre o que está salvo e o que está na tela. */
export function profileDraft(
  saved: ClinicProfile,
  values: ProfileValues,
): ProfileDraft {
  const stored = toStored(values);
  const changed = (Object.keys(LABELS) as Field[]).filter(
    (field) => stored[field] !== saved[field],
  );
  const has = (...fields: Field[]) =>
    fields.some((field) => changed.includes(field));

  const changes: ClinicProfileChanges = Object.fromEntries(
    changed.map((field) => [field, stored[field]]),
  );
  if (has('document', 'documentType')) {
    changes.documentType = stored.documentType;
    changes.document = stored.document;
  }

  const rows = changed
    // Preencher ou apagar o documento já diz o tipo na linha do número.
    .filter(
      (field) =>
        field !== 'documentType' || (stored.documentType && saved.documentType),
    )
    .map((field) => ({
      label: LABELS[field],
      from: shown(field, saved),
      to: shown(field, stored),
    }));

  const effects: string[] = [];
  if (has('slug')) {
    effects.push(
      `${PUBLIC_HOST}${saved.slug} para de abrir na hora. Atualize a bio do Instagram, o Google e os QR codes impressos.`,
      'Os links de agendamento e de orçamento já enviados às pacientes continuam funcionando, porque cada um tem um código próprio.',
      `O nome antigo fica guardado para a sua clínica por 90 dias. ${slugChangesText(saved.slugChange.left - 1)}`,
    );
  }
  if (has('brandColor')) {
    effects.push(
      'O link público, a página do orçamento e os próximos PDFs passam a usar a cor nova. Recibos já emitidos não mudam.',
    );
  }
  if (has('name')) {
    effects.push(
      'O nome novo aparece no link, nas mensagens e nos próximos PDFs.',
    );
  }
  if (has('type')) {
    effects.push(
      'Muda só as sugestões de modelos de ficha e de serviços. Nada do que já existe é alterado.',
    );
  }
  if (has('timezone')) {
    effects.push(
      'A agenda, os avisos e os relatórios passam a mostrar as horas no fuso novo. Nenhum agendamento muda de lugar.',
    );
  }
  if (has('phone')) {
    effects.push(
      stored.phone
        ? 'O botão do WhatsApp no link público passa a abrir o número novo.'
        : 'O botão do WhatsApp no link público fica sem número para abrir.',
    );
  }
  if (has('document', 'documentType')) {
    effects.push(
      stored.document
        ? 'O documento novo sai nos próximos recibos e na política de privacidade do link.'
        : 'Os próximos recibos e a política de privacidade do link ficam sem o documento.',
    );
  }
  if (has(...ADDRESS)) {
    effects.push('"Como chegar" passa a abrir o endereço novo.');
  }
  return { changes, rows, effects };
}

/** Quantas trocas do nome ainda cabem, contadas depois desta. */
const slugChangesText = (left: number): string =>
  left > 0
    ? `Depois desta troca, ${left === 1 ? 'resta 1' : `restam ${left}`} em 90 dias.`
    : `Esta é a última das ${MAX_SLUG_CHANGES} trocas que cabem em 90 dias.`;

/** Por que o nome no link não pode mudar agora, com a data em que libera. */
export const slugLimitText = (
  nextAt: string | null,
  timeZone: string,
): string =>
  `O nome já mudou ${MAX_SLUG_CHANGES} vezes em 90 dias.` +
  (nextAt
    ? ` A próxima troca fica livre em ${formatDate(clockTime(nextAt, timeZone))}.`
    : '');

export const isSlugFormat = (slug: string): boolean =>
  slug.length >= 3 &&
  slug.length <= 40 &&
  /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug);

export type PendingItem = 'logo' | 'document' | 'phone' | 'address';

/** O que ainda falta, do que está salvo. */
export function pendingItems(profile: ClinicProfile): PendingItem[] {
  return [
    ...(profile.logo ? [] : ['logo' as const]),
    ...(profile.document ? [] : ['document' as const]),
    ...(profile.phone ? [] : ['phone' as const]),
    ...(profile.street && profile.city && profile.state
      ? []
      : ['address' as const]),
  ];
}
