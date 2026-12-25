import type { OwnershipView } from '@/lib/ownership/ownership-api';

/** A titularidade da Clínica Modelo, vista por quem é titular. */
export const ownershipView = (
  changes: Partial<OwnershipView> = {},
): OwnershipView => ({
  holder: {
    name: 'Ana Lima',
    photo: null,
    isMe: true,
    alsoAttends: true,
    since: null,
  },
  owners: [
    {
      id: 'paulo',
      name: 'Paulo Andrade',
      photo: null,
      email: 'paulo@exemplo.com',
      alsoAttends: false,
      twoFactorEnabled: false,
    },
    {
      id: 'rita',
      name: 'Rita Nunes',
      photo: null,
      email: 'rita@exemplo.com',
      alsoAttends: true,
      twoFactorEnabled: true,
    },
  ],
  request: null,
  passedTo: null,
  plan: { monthlyCents: 25900, cycle: 'MONTHLY' },
  ...changes,
});

export const sentRequest = (): OwnershipView =>
  ownershipView({
    request: {
      id: 'pedido',
      direction: 'sent',
      name: 'Paulo Andrade',
      email: 'paulo@exemplo.com',
      createdAt: new Date().toISOString(),
    },
  });

/** O mesmo pedido, visto por quem o recebeu. */
export const receivedRequest = (): OwnershipView => ({
  ...ownershipView(),
  holder: {
    name: 'Ana Lima',
    photo: null,
    isMe: false,
    alsoAttends: true,
    since: null,
  },
  owners: [],
  request: {
    id: 'pedido',
    direction: 'received',
    name: 'Ana Lima',
    email: 'ana@exemplo.com',
    createdAt: new Date().toISOString(),
  },
});
