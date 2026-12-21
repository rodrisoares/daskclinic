import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // `@/` aponta para `src/`, como no tsconfig e no components.json do shadcn.
    alias: { '@': path.resolve(import.meta.dirname, './src') },
  },
  server: {
    // Porta do autor. Para testar em outra porta: `npm run dev -- --port 5183`.
    // Com `strictPort`, a subida falha se a porta estiver ocupada, em vez de
    // abrir em outra sem avisar.
    port: 5173,
    strictPort: true,
  },
});
