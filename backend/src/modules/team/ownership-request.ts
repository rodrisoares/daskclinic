import type { OwnershipTransferStatus, Prisma } from '@prisma/client';

/** Fecha um pedido, se ainda estiver aberto. */
export async function closeOwnershipRequest(
  tx: Prisma.TransactionClient,
  { id, clinicId }: { id: string; clinicId: string },
  status: Exclude<OwnershipTransferStatus, 'PENDING'>,
): Promise<boolean> {
  const { count } = await tx.ownershipTransfer.updateMany({
    where: { id, clinicId, status: 'PENDING' },
    data: { status, respondedAt: new Date() },
  });
  return count > 0;
}

/** Cancela o pedido aberto para a pessoa, se houver, e diz qual era. */
export async function cancelOwnershipRequest(
  tx: Prisma.TransactionClient,
  { clinicId, toUserId }: { clinicId: string; toUserId: string },
): Promise<string | null> {
  const open = await tx.ownershipTransfer.findFirst({
    where: { clinicId, toUserId, status: 'PENDING' },
    select: { id: true },
  });
  if (!open) return null;
  const closed = await closeOwnershipRequest(
    tx,
    { id: open.id, clinicId },
    'CANCELED',
  );
  return closed ? open.id : null;
}
