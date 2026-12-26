import { Injectable } from '@nestjs/common';
import type { Prisma, PromotionsRequest } from '@prisma/client';
import { DomainException } from '../../common/errors/domain.exception';
import { ErrorCode, messageFromStatus } from '../../common/errors/error-codes';
import { fieldError } from '../../common/errors/field-error';
import { PrismaService } from '../../prisma/prisma.service';
import type { AuditAction } from '../audit/audit-actions';
import { AuditService } from '../audit/audit.service';
import { supportClosed } from '../auth/auth-messages';
import type { AuthSession, ClientInfo } from '../auth/auth-types';
import {
  authorOf,
  readInClinic,
  type Saving,
  saveInClinic,
} from '../clinic-settings/clinic-saving';
import { reaches } from '../permissions/permissions';
import { followGuardian, nextGuardian, saveGuardian } from './guardians';
import { ageOf, isMinorOn, monthOf } from './patient-dates';
import {
  auditedChanges,
  changedFields,
  columnsOf,
  fieldsOf,
  filledFields,
  HEALTH_FIELDS,
  nextFields,
  type PatientFields,
} from './patient-fields';
import { MAX_PHONE_OWNERS, PAGE_SIZE } from './patient-options';
import {
  countPatients,
  findPage,
  findSuggestions,
  summarizeDuplicates,
} from './patient-queries';
import { clinicTags, saveTags } from './patient-tags';
import {
  type PatientsList,
  type PatientSuggestion,
  patientRows,
  type PatientView,
  patientView,
  scopeOf,
  type Tag,
  WHOLE_PATIENT,
} from './patient-view';
import {
  type CheckPatientDto,
  type CreatePatientDto,
  type ListPatientsDto,
  type PatientFieldsDto,
  PHONE_MESSAGE,
  type SuggestPatientsDto,
  type UpdatePatientDto,
} from './patients.dto';

interface Owner {
  id: string;
  name: string;
  isActive: boolean;
}
export interface PatientCheck {
  /** Até 5. O mesmo celular em dois cadastros é só um aviso. */
  phoneOwners: Owner[];
  cpfOwner: Owner | null;
}

type Changes = Record<string, Prisma.InputJsonValue | null>;

/** Os pacientes da clínica. */
@Injectable()
export class PatientsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  list(auth: AuthSession, query: ListPatientsDto): Promise<PatientsList> {
    const scope = scopeOf(auth);
    const joins = canDo(auth, 'patients.merge');
    return readInClinic(this.prisma, scope.clinicId, async (tx) => {
      const { ids, page, total } = await findPage(tx, scope, query);
      return {
        summary: {
          ...(await countPatients(tx, scope)),
          duplicates: joins ? await summarizeDuplicates(tx, scope) : null,
        },
        month: monthOf(scope.today),
        tags: await clinicTags(tx, scope.clinicId),
        ...{ page, pageSize: PAGE_SIZE, total },
        patients: await patientRows(tx, auth, ids),
      };
    });
  }

  clinicTags(auth: AuthSession): Promise<Tag[]> {
    const { clinicId } = scopeOf(auth);
    return readInClinic(this.prisma, clinicId, (tx) =>
      clinicTags(tx, clinicId),
    );
  }

  suggest(
    auth: AuthSession,
    query: SuggestPatientsDto,
  ): Promise<PatientSuggestion[]> {
    const scope = scopeOf(auth);
    return readInClinic(this.prisma, scope.clinicId, async (tx) =>
      (await findSuggestions(tx, scope, query)).map(
        ({ birthDate, ...patient }) => ({
          ...{ id: patient.id, name: patient.name, cpf: patient.cpf },
          ...{ contactPhone: patient.contactPhone, isActive: patient.isActive },
          age: ageOf(birthDate, scope.today),
        }),
      ),
    );
  }

  /** Quem já usa o celular ou o CPF, antes de gravar. */
  check(
    auth: AuthSession,
    { phone, cpf, exceptId }: CheckPatientDto,
  ): Promise<PatientCheck> {
    const { clinicId } = scopeOf(auth);
    const others = { clinicId, ...(exceptId && { id: { not: exceptId } }) };
    const select = { id: true, name: true, isActive: true } as const;
    const owner = ({ id, name, isActive }: Owner): Owner => ({
      ...{ id, name, isActive },
    });
    return readInClinic(this.prisma, clinicId, async (tx) => {
      const phoneOwners = phone
        ? await tx.patient.findMany({
            where: { ...others, phone },
            orderBy: [{ isActive: 'desc' }, { searchName: 'asc' }],
            take: MAX_PHONE_OWNERS,
            select,
          })
        : [];
      const cpfOwner = cpf
        ? await tx.patient.findFirst({ where: { ...others, cpf }, select })
        : null;
      return {
        phoneOwners: phoneOwners.map(owner),
        cpfOwner: cpfOwner && owner(cpfOwner),
      };
    });
  }

  async view(auth: AuthSession, id: string): Promise<PatientView> {
    const { clinicId } = scopeOf(auth);
    const view = await readInClinic(this.prisma, clinicId, (tx) =>
      patientView(tx, auth, id),
    );
    if (!view) throw notFound();
    return view;
  }

  async create(
    auth: AuthSession,
    { mode, tagIds, noPromotions = false, guardian, ...body }: CreatePatientDto,
    client: ClientInfo,
  ): Promise<PatientView> {
    assertHealthClosed(auth, body);
    if (noPromotions) assertCanOptOut(auth);
    const { today } = scopeOf(auth);
    const id = await saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const next = nextFields(body, null, today);
      const isMinor = isMinorOn(next.birthDate, today);
      await assertCpfFree(saving, next.cpf);
      await assertReferrer(saving, next);
      const legal = await nextGuardian(
        saving,
        {
          ...{ id: null, current: null, cpf: next.cpf, isMinor, today },
          birthDateChanged: true,
        },
        guardian,
      );
      assertPhone(next, legal !== null);
      // A clínica está presa até o fim da transação: o número não se repete.
      const last = await tx.patient.findFirst({
        where: { clinicId },
        orderBy: { number: 'desc' },
        select: { number: true },
      });
      const created = await tx.patient.create({
        data: {
          ...{ ...columnsOf(next), name: next.name, clinicId },
          number: (last?.number ?? 0) + 1,
          ...promotionColumns(noPromotions, auth),
          ...{ createdVia: mode, createdById: authorOf(auth) },
        },
        select: { id: true },
      });
      const filled = auditedChanges(filledFields(next), null, next);
      const tags = await saveTags(saving, created.id, [], tagIds);
      const person = await saveGuardian(saving, created.id, null, legal);
      await this.record(saving, 'patient.created', created.id, {
        changes: {
          ...filled.changes,
          ...(tags && { tags }),
          ...(noPromotions && { noPromotions: { from: null, to: true } }),
        },
        personalChanges: {
          ...filled.personalChanges,
          ...(person && { guardian: person }),
        },
      });
      return created.id;
    });
    return this.view(auth, id);
  }

  async update(
    auth: AuthSession,
    id: string,
    body: UpdatePatientDto,
    client: ClientInfo,
  ): Promise<PatientView> {
    const { tagIds, noPromotions, confirmedPromotions, guardian } = body;
    const { promotionsVia = null } = body;
    assertHealthClosed(auth, body);
    const { today } = scopeOf(auth);
    await saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const row = await tx.patient.findFirst({
        where: { id, clinicId },
        select: WHOLE_PATIENT,
      });
      if (!row) throw notFound();
      const turnsPromotions =
        noPromotions !== undefined && noPromotions !== row.noPromotions;
      if (turnsPromotions) {
        assertCanOptOut(auth);
        if (!noPromotions && !confirmedPromotions) {
          throw fieldError(
            'confirmedPromotions',
            'Confirme que a pessoa pediu para voltar a receber promoções.',
          );
        }
      }
      const before = fieldsOf(row);
      const next = nextFields(body, before, today);
      const changed = changedFields(before, next);
      const isMinor = isMinorOn(next.birthDate, today);
      if (changed.includes('cpf')) await assertCpfFree(saving, next.cpf, id);
      if (changed.includes('referredByPatientId')) {
        await assertReferrer(saving, next, id);
      }
      const current = row.guardians.at(0) ?? null;
      const legal = await nextGuardian(
        saving,
        {
          ...{ id, current, cpf: next.cpf, isMinor, today },
          birthDateChanged: changed.includes('birthDate'),
        },
        guardian,
      );
      assertPhone(next, isMinor && legal !== null);

      if (changed.length > 0 || turnsPromotions) {
        await tx.patient.updateMany({
          where: { id, clinicId },
          data: {
            ...columnsOf(next, changed),
            ...(turnsPromotions &&
              promotionColumns(noPromotions, auth, promotionsVia)),
            ...(changed.includes('notes') && {
              ...{ notesEditedAt: new Date(), notesEditedById: authorOf(auth) },
            }),
          },
        });
      }
      const { changes, personalChanges } = auditedChanges(
        ...([changed, before, next] as const),
      );
      const tags = await saveTags(
        ...([saving, id, row.tags.map(({ tag }) => tag), tagIds] as const),
      );
      const person = await saveGuardian(saving, id, current, legal);
      if (changed.length > 0 || tags || person) {
        await this.record(saving, 'patient.changed', id, {
          changes: { ...changes, ...(tags && { tags }) },
          personalChanges: {
            ...personalChanges,
            ...(person && { guardian: person }),
          },
        });
      }
      if (turnsPromotions) {
        await this.record(
          saving,
          noPromotions
            ? 'patient.promotions_opted_out'
            : 'patient.promotions_opted_in',
          id,
          {
            changes: {
              noPromotions: { from: row.noPromotions, to: noPromotions },
            },
            ...(noPromotions &&
              promotionsVia && { details: { via: promotionsVia } }),
          },
        );
      }
      if (changed.some((name) => ['name', 'phone', 'cpf'].includes(name))) {
        const wards = await followGuardian(saving, id, next);
        for (const { patientId, guardian: followed } of wards) {
          await this.record(saving, 'patient.changed', patientId, {
            personalChanges: { guardian: followed },
            // Ninguém mexeu neste cadastro: quem mudou foi o do responsável.
            details: { because: 'guardian_changed' },
          });
        }
      }
    });
    return this.view(auth, id);
  }

  /** Repetir não é erro, e não vira outro registro. */
  async setActive(
    auth: AuthSession,
    id: string,
    isActive: boolean,
    client: ClientInfo,
  ): Promise<PatientView> {
    await saveInClinic(this.prisma, auth, client, async (saving) => {
      const { tx, clinicId } = saving;
      const row = await tx.patient.findFirst({
        where: { id, clinicId },
        select: { isActive: true },
      });
      if (!row) throw notFound();
      if (row.isActive === isActive) return;
      await tx.patient.updateMany({
        where: { id, clinicId },
        data: { isActive, deactivatedAt: isActive ? null : new Date() },
      });
      await this.record(
        saving,
        isActive ? 'patient.reactivated' : 'patient.deactivated',
        id,
        { changes: { isActive: { from: !isActive, to: isActive } } },
      );
    });
    return this.view(auth, id);
  }

  private record(
    { tx, clinicId, auth, client }: Saving,
    action: AuditAction,
    patientId: string,
    {
      changes = {},
      personalChanges = {},
      details,
    }: {
      changes?: Changes;
      personalChanges?: Changes;
      details?: Prisma.InputJsonObject;
    },
  ): Promise<void> {
    const filled = (values: Changes) =>
      Object.keys(values).length > 0 ? values : undefined;
    return this.audit.record(
      tx,
      { clinicIds: [clinicId], platform: false },
      {
        ...{ action, actorId: auth.user.id, client, details },
        ...{ entity: { type: 'Patient', id: patientId }, patientId },
        changes: filled(changes),
        personalChanges: filled(personalChanges),
      },
    );
  }
}

const canDo = (
  { permissions }: AuthSession,
  key: 'patients.merge' | 'patients.promotions-opt-out',
): boolean => permissions !== null && reaches(permissions[key], 'ALL');

export function assertCanOptOut(auth: AuthSession): void {
  if (canDo(auth, 'patients.promotions-opt-out')) return;
  throw new DomainException({
    code: ErrorCode.FORBIDDEN,
    message: messageFromStatus(403),
  });
}

/** O suporte não vê os dados de saúde, e por isso também não os grava. */
function assertHealthClosed(auth: AuthSession, body: PatientFieldsDto): void {
  if (auth.support && HEALTH_FIELDS.some((name) => body[name] !== undefined)) {
    throw supportClosed();
  }
}

/** Sem celular próprio, só o menor com responsável. */
function assertPhone({ phone }: PatientFields, hasGuardian: boolean): void {
  if (phone === null && !hasGuardian) throw fieldError('phone', PHONE_MESSAGE);
}

const promotionColumns = (
  noPromotions: boolean,
  auth: AuthSession,
  via: PromotionsRequest | null = null,
) => ({
  noPromotions,
  noPromotionsAt: noPromotions ? new Date() : null,
  noPromotionsById: noPromotions ? authorOf(auth) : null,
  noPromotionsVia: noPromotions ? via : null,
});

const notFound = () =>
  new DomainException({
    code: ErrorCode.NOT_FOUND,
    message: 'Este paciente não foi encontrado.',
  });

/** Os inativos também ocupam o CPF. */
async function assertCpfFree(
  { tx, clinicId }: Saving,
  cpf: string | null,
  ownId?: string,
): Promise<void> {
  if (cpf === null) return;
  const owner = await tx.patient.findFirst({
    where: { clinicId, cpf },
    select: { id: true },
  });
  if (!owner || owner.id === ownId) return;
  throw fieldError('cpf', 'CPF já cadastrado.', ErrorCode.CONFLICT);
}

/** Quem indicou é outro paciente desta clínica. */
async function assertReferrer(
  { tx, clinicId }: Saving,
  { referredByPatientId: id }: PatientFields,
  ownId?: string,
): Promise<void> {
  if (id === null) return;
  const found =
    id !== ownId &&
    (await tx.patient.findFirst({
      where: { id, clinicId },
      select: { id: true },
    }));
  if (!found) {
    throw fieldError('referredByPatientId', 'Escolha outro paciente da lista.');
  }
}
