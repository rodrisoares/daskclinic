import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      include: ['src/**/*.{test,spec}.{ts,tsx}'],
      css: true,
      // `npm run test:coverage`. Ficam de fora os testes, a entrada da página
      // e os auxiliares de teste.
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          'src/**/*.{test,spec}.{ts,tsx}',
          'src/main.tsx',
          'src/test/**',
          '**/*.d.ts',
        ],
        reporter: ['text-summary', 'html'],
      },
    },
  }),
);
