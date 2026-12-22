import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default defineConfig((env) =>
  mergeConfig(
    viteConfig(env),
    defineConfig({
      // A origem da página no jsdom, que aplica o CORS nos pedidos. Assim também
      // o `.env` da máquina não muda os testes.
      define: {
        'import.meta.env.VITE_API_URL': JSON.stringify('http://localhost:3000'),
      },
      test: {
        environment: 'jsdom',
        // O captcha desligado, mesmo com a chave no `.env` da máquina.
        env: { VITE_TURNSTILE_SITE_KEY: '' },
        setupFiles: ['./src/test/setup.ts'],
        include: ['{src,config}/**/*.{test,spec}.{ts,tsx}'],
        css: true,
        // `npm run test:coverage`. Ficam de fora os testes, a entrada da página
        // e os auxiliares de teste.
        coverage: {
          provider: 'v8',
          include: ['{src,config}/**/*.{ts,tsx}'],
          exclude: [
            '**/*.{test,spec}.{ts,tsx}',
            'src/main.tsx',
            'src/test/**',
            '**/*.d.ts',
          ],
          reporter: ['text-summary', 'html'],
        },
      },
    }),
  ),
);
