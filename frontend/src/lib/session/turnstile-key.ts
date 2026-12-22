/** A chave pública do captcha. Vazia, ele está desligado neste front. */
export const turnstileSiteKey = (): string =>
  import.meta.env.VITE_TURNSTILE_SITE_KEY?.trim() ?? '';
