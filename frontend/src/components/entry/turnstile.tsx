import { useEffect, useRef, useState } from 'react';
import { FieldError, FieldHint } from '@/components/form/field';
import { turnstileSiteKey } from '@/lib/session/turnstile-key';
import { useTheme } from '@/lib/theme/theme-context';

const SCRIPT_URL =
  'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render: (
    container: HTMLElement,
    options: {
      sitekey: string;
      theme: 'light' | 'dark';
      language: string;
      size: 'flexible';
      callback: (token: string) => void;
      'expired-callback': () => void;
      'error-callback': () => void;
    },
  ) => string;
  remove: (widgetId: string) => void;
}

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let loading: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  loading ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      if (window.turnstile) resolve(window.turnstile);
      else reject(new Error('O Turnstile não carregou.'));
    };
    script.onerror = () => {
      script.remove();
      reject(new Error('O Turnstile não carregou.'));
    };
    document.head.append(script);
  }).catch((error: unknown) => {
    // A próxima abertura tenta de novo.
    loading = null;
    throw error;
  });
  return loading;
}

interface TurnstileProps {
  /** Recebe a prova, ou `null` quando ela vence. */
  onToken: (token: string | null) => void;
  error?: string;
  /** Por que ela apareceu, embaixo. Sem ele, vale o texto do login, em cima. */
  hint?: string;
}

/**
 * A verificação do Turnstile, da Cloudflare. A prova vale para um pedido só:
 * depois de um erro, trocar a `key` monta outra.
 */
export function Turnstile({ onToken, error, hint }: TurnstileProps) {
  const { theme } = useTheme();
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const latest = useRef(onToken);
  useEffect(() => {
    latest.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let closed = false;
    let remove = () => {};
    loadTurnstile()
      .then((turnstile) => {
        if (closed || !container.current) return;
        const id = turnstile.render(container.current, {
          sitekey: turnstileSiteKey(),
          theme,
          language: 'pt-br',
          size: 'flexible',
          callback: (token) => latest.current(token),
          'expired-callback': () => latest.current(null),
          'error-callback': () => setFailed(true),
        });
        remove = () => turnstile.remove(id);
      })
      .catch(() => {
        if (!closed) setFailed(true);
      });
    return () => {
      closed = true;
      remove();
    };
  }, [theme]);

  return (
    <div className="flex flex-col gap-2">
      {!hint && (
        <span className="text-[13px] text-label">
          A partir da 3ª tentativa errada seguida, pedimos esta verificação.
        </span>
      )}
      <div className="flex flex-col gap-1.5">
        <div ref={container} className="min-h-16 max-w-[360px]" />
        {hint && <FieldHint id="turnstile-hint">{hint}</FieldHint>}
        <FieldError
          id="turnstile-error"
          message={
            failed
              ? 'A verificação não carregou. Confira a sua internet e recarregue a página.'
              : error
          }
        />
      </div>
    </div>
  );
}
