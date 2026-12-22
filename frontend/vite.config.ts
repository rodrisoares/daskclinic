import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import {
  apiOrigin,
  DEV_NONCE,
  securityHeaders,
} from './config/security-headers.ts';

export default defineConfig(({ command, mode, isPreview }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_');
  const dev = command === 'serve' && !isPreview;
  const api = apiOrigin(env.VITE_API_URL);
  const captcha = Boolean(env.VITE_TURNSTILE_SITE_KEY?.trim());
  const headers = securityHeaders({ api, dev, captcha });

  return {
    plugins: [react(), tailwindcss()],
    // O código recebe o endereço já conferido, o mesmo da CSP.
    define: { 'import.meta.env.VITE_API_URL': JSON.stringify(api) },
    resolve: {
      // `@/` aponta para `src/`, como no tsconfig e no components.json do shadcn.
      alias: { '@': path.resolve(import.meta.dirname, './src') },
    },
    // O Vite marca com o nonce os scripts e estilos que ele embute na página.
    html: dev ? { cspNonce: DEV_NONCE } : undefined,
    server: {
      // Porta do autor. Para testar em outra porta: `npm run dev -- --port 5183`.
      // Com `strictPort`, a subida falha se a porta estiver ocupada, em vez de
      // abrir em outra sem avisar.
      port: 5173,
      strictPort: true,
      headers,
    },
    // A mesma porta: a API só aceita chamadas do endereço do front.
    preview: { port: 5173, strictPort: true, headers },
  };
});
