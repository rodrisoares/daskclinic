// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { config } from 'zod';
import mainSource from '@/main.tsx?raw';
import './zod-setup';

describe('zod-setup', () => {
  it('desliga o eval do zod', () => {
    expect(config().jitless).toBe(true);
  });

  it('roda antes de qualquer schema: é o primeiro import do main.tsx', () => {
    expect(/^import .*$/m.exec(mainSource)?.[0]).toBe(
      "import './lib/forms/zod-setup';",
    );
  });
});
