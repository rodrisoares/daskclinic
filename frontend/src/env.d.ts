interface ImportMetaEnv {
  /** A origem da API. O `vite.config.ts` confere o valor e põe o padrão. */
  readonly VITE_API_URL: string;
  /** A chave pública do captcha do login. Sem ela, ele fica desligado. */
  readonly VITE_TURNSTILE_SITE_KEY?: string;
}
