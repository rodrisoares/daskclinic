/** A foto de alguém numa lista. O id é o da conta, que o endereço dela usa. */
export interface PersonPhoto {
  userId: string;
  version: string;
}

export const personPhoto = ({
  id,
  photoVersion,
}: {
  id: string;
  photoVersion: string | null;
}): PersonPhoto | null =>
  photoVersion ? { userId: id, version: photoVersion } : null;
