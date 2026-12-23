import { applyDecorators, SetMetadata } from '@nestjs/common';
import type {
  PermissionKey,
  PermissionLevel,
} from '../../modules/permissions/permission-catalog';
import type { StaffRole } from '../context/request-context';

/** O que falta a pessoa fazer, depois do login, antes de usar o sistema. */
export type PendingStep =
  | 'CHANGE_PASSWORD'
  | 'SETUP_TWO_FACTOR'
  | 'CHOOSE_CLINIC'
  | 'CLINIC_BLOCKED'
  | 'ACCEPT_LEGAL';

export type RouteAccess =
  | { kind: 'public'; identify: boolean; anyOrigin: boolean }
  | { kind: 'session'; allow: readonly PendingStep[] }
  | { kind: 'permission'; key: PermissionKey; minimum: PermissionLevel }
  | { kind: 'platform'; roles: readonly StaffRole[] };

export const ROUTE_ACCESS = 'route-access';

/**
 * Quem entra em cada rota. Toda rota (ou o controller dela) tem um destes
 * decoradores; sem nenhum, ela responde erro, e não abre por esquecimento.
 */
const access = (value: RouteAccess) =>
  applyDecorators(SetMetadata(ROUTE_ACCESS, value));

/**
 * Sem login.
 * - `identify`: se houver uma sessão, grava quem é, sem exigir;
 * - `anyOrigin`: aceita uma gravação que não veio do nosso front (o navegador,
 *   nos avisos de CSP, e outros servidores).
 */
export const Public = ({ identify = false, anyOrigin = false } = {}) =>
  access({ kind: 'public', identify, anyOrigin });

/**
 * Qualquer pessoa logada, com ou sem clínica escolhida. `allow` diz quais
 * pendências não barram a rota.
 */
export const LoggedIn = (...allow: PendingStep[]) =>
  access({ kind: 'session', allow: [...allow, 'CHOOSE_CLINIC'] });

/**
 * Quem tem a permissão na clínica ativa. O mínimo padrão é `OWN` (pode agir,
 * ao menos no que é seu): "só consulta" e "pede ao dono" não passam, a não ser
 * que a rota diga. O alcance exato vem em `auth.permissions[chave]`, e é a
 * rota que o aplica.
 */
export const RequirePermission = (
  key: PermissionKey,
  minimum: PermissionLevel = 'OWN',
) => access({ kind: 'permission', key, minimum });

export const WORKS_READ_ONLY = 'works-read-only';

/**
 * Uma gravação que continua funcionando com a clínica em somente leitura. Sem
 * este decorador, toda gravação que pede uma permissão da clínica é recusada.
 * As da conta da pessoa (`@LoggedIn`) não dependem da clínica.
 */
export const WorksInReadOnly = () => SetMetadata(WORKS_READ_ONLY, true);

/** A equipe da plataforma. */
export const PlatformOnly = (...roles: StaffRole[]) =>
  access({ kind: 'platform', roles });
