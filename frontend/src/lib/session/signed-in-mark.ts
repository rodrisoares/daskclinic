import { readStorage, writeStorage } from '@/lib/storage';

/**
 * A marca de que há alguém conectado neste navegador. Só diz "sim": quem decide
 * o acesso é a API. Serve para a abertura da página, enquanto a API não
 * responde: sem a marca, o login; com ela, espera ou mostra o erro.
 *
 * É um cookie para acabar junto com a sessão: ao fechar o navegador ou, com
 * "Manter conectado", depois de 7 dias sem uso.
 */
const MARK = 'dc_signed_in';
const KEEP_KEY = 'daskclinic:keep-signed-in';
const KEEP_SECONDS = 7 * 24 * 60 * 60;

export const hasSignedInMark = (): boolean =>
  document.cookie.split('; ').includes(`${MARK}=1`);

/** O "Manter conectado" do login, que diz quanto a marca dura. */
export const rememberKeepSignedIn = (keep: boolean) =>
  writeStorage(KEEP_KEY, keep ? '1' : null);

export function setSignedInMark(isSignedIn: boolean) {
  const life = !isSignedIn
    ? '; Max-Age=0'
    : readStorage(KEEP_KEY)
      ? `; Max-Age=${KEEP_SECONDS}`
      : '';
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${MARK}=1; Path=/; SameSite=Strict${secure}${life}`;
}
