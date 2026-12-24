import type { TeamPerson } from './people';

export type PersonActionId =
  | 'edit-me'
  | 'edit'
  | 'role'
  | 'permissions'
  | 'deactivate'
  | 'two-factor'
  | 'temp-password'
  | 'resend'
  | 'cancel-invite'
  | 'new-invite'
  | 'discard-invite'
  | 'reactivate';

export interface PersonAction {
  id: PersonActionId;
  label: string;
  tone?: 'primary' | 'danger';
  disabled?: boolean;
  /** Fechada no acesso de suporte: mexe em senha ou em 2FA. */
  touchesSecrets?: boolean;
  /** A tela dela ainda não existe. */
  soon?: boolean;
}

/** Quem está vendo a tela. */
export interface TeamViewer {
  isHolder: boolean;
  holderName: string | null;
}

/** Só quem é titular mexe em outros donos. */
const canManage = ({ role }: TeamPerson, { isHolder }: TeamViewer) =>
  role !== 'OWNER' || isHolder;

/** O que dá para fazer com a pessoa, na ordem dos botões. */
export function actionsOf(
  person: TeamPerson,
  viewer: TeamViewer,
): PersonAction[] {
  const { situation, role, isHolder, member } = person;
  const disabled = !canManage(person, viewer);
  const isMe = member?.isMe ?? false;
  const actions: PersonAction[] = [
    isMe
      ? { id: 'edit-me', label: 'Editar meus dados' }
      : { id: 'edit', label: 'Editar dados', disabled },
  ];
  if (situation === 'pending') {
    actions.push(
      { id: 'resend', label: 'Reenviar convite', disabled },
      {
        id: 'cancel-invite',
        label: 'Cancelar convite',
        tone: 'danger',
        disabled,
      },
    );
  }
  if (situation === 'expired') {
    actions.push(
      {
        id: 'new-invite',
        label: 'Enviar convite novo',
        tone: 'primary',
        disabled,
      },
      { id: 'discard-invite', label: 'Descartar', disabled },
    );
  }
  if (situation === 'disabled') {
    actions.push({
      id: 'reactivate',
      label: 'Reativar',
      tone: 'primary',
      disabled,
    });
  }
  if (situation === 'active') {
    actions.push({
      id: 'role',
      label: 'Mudar papel',
      disabled: disabled || isHolder,
    });
    if (role !== 'OWNER') {
      actions.push({
        id: 'permissions',
        label: 'Permissões',
        disabled: true,
        soon: true,
      });
    }
    actions.push({
      id: 'deactivate',
      label: 'Desativar',
      tone: 'danger',
      disabled: disabled || isHolder || isMe,
    });
    if (member?.tempPassword && !disabled) {
      actions.push({
        id: 'temp-password',
        label: 'Definir outra senha',
        touchesSecrets: true,
      });
    }
    if (member?.canResetTwoFactor) {
      actions.push({
        id: 'two-factor',
        label: 'Desligar o 2FA',
        touchesSecrets: true,
      });
    }
  }
  return actions;
}

const holderText = ({ holderName }: TeamViewer) =>
  holderName ? `Só quem é titular, ${holderName},` : 'Só quem é titular';

/** Por que há botões desligados. A curta é a da tabela. */
export function lockOf(
  { situation, role, isHolder, member }: TeamPerson,
  viewer: TeamViewer,
): { full: string; short: string } | null {
  const full: string[] = [];
  const short: string[] = [];
  const isOwner = role === 'OWNER';
  if (isHolder) {
    full.push(
      'Quem é titular só muda de papel ou sai depois de transferir a titularidade.',
    );
    if (!viewer.isHolder) full.push('Os dados, só a própria pessoa edita.');
    short.push('Titular: transfira antes');
  } else if (isOwner && !viewer.isHolder) {
    full.push(
      member?.isMe
        ? `${holderText(viewer)} promove, rebaixa ou desativa donos.`
        : `${holderText(viewer)} edita os dados, promove, rebaixa ou desativa donos.`,
    );
    short.push('Só titular mexe');
  }
  if (
    situation === 'active' &&
    member?.twoFactorEnabled &&
    !member.canResetTwoFactor
  ) {
    full.push(
      `O 2FA ${isOwner ? 'de um dono' : 'desta pessoa'} só o suporte desliga, depois de confirmar a identidade.`,
    );
    short.push('2FA só pelo suporte');
  }
  return full.length > 0
    ? { full: full.join(' '), short: short.join(' · ') }
    : null;
}
