import { apiUrl } from '@/lib/api/api-url';

/** A foto de uma conta. A versão muda a cada troca. */
export interface PersonPhoto {
  userId: string;
  version: string;
}

/** O endereço da foto, ou `null` para quem não tem. */
export const photoUrl = (photo: PersonPhoto | null | undefined) =>
  photo
    ? apiUrl(
        `/people/${encodeURIComponent(photo.userId)}/photo?v=${encodeURIComponent(photo.version)}`,
      )
    : null;
