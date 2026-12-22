import { FixedWindowCounter } from './fixed-window';

describe('FixedWindowCounter', () => {
  it('conta na janela, que não se renova a cada pedido', () => {
    const counter = new FixedWindowCounter();

    expect(counter.hit('a', 1000, 0)).toEqual({ count: 1, resetAt: 1000 });
    expect(counter.hit('a', 1000, 900)).toEqual({ count: 2, resetAt: 1000 });
    expect(counter.hit('a', 1000, 1000)).toEqual({ count: 1, resetAt: 2000 });
  });

  it('cada chave tem a sua janela, e o reset zera só uma', () => {
    const counter = new FixedWindowCounter();
    counter.hit('a', 1000, 0);
    counter.hit('b', 1000, 0);

    counter.reset('a');

    expect(counter.hit('a', 1000, 1).count).toBe(1);
    expect(counter.hit('b', 1000, 1).count).toBe(2);
  });

  it('o peek não conta, e o resetPrefix solta um grupo', () => {
    const counter = new FixedWindowCounter();
    counter.hit('ana 1', 1000, 0);
    counter.hit('ana 2', 1000, 0);
    counter.hit('bia 1', 1000, 0);

    expect(counter.peek('ana 1', 999)?.count).toBe(1);
    expect(counter.peek('ana 1', 1000)).toBeUndefined();
    counter.resetPrefix('ana ');
    expect(counter.peek('ana 1', 0)).toBeUndefined();
    expect(counter.size).toBe(1);
  });

  it('o prune tira só as vencidas', () => {
    const counter = new FixedWindowCounter();
    counter.hit('curta', 10, 0);
    counter.hit('longa', 1000, 0);

    counter.prune(10);

    expect(counter.size).toBe(1);
    expect(counter.hit('longa', 1000, 20).count).toBe(2);
  });

  it('cheio, tira primeiro as vencidas e depois as mais antigas', () => {
    const counter = new FixedWindowCounter(10);
    counter.hit('vencida', 1, 0);
    for (let i = 0; i < 9; i += 1) counter.hit(`k${i}`, 1000, 0);

    counter.hit('nova', 1000, 5);
    expect(counter.size).toBe(10);
    expect(counter.hit('k0', 1000, 5).count).toBe(2);

    counter.hit('outra', 1000, 5);
    expect(counter.size).toBe(10);
    // A k0 era a mais antiga.
    expect(counter.hit('k1', 1000, 5).count).toBe(2);
    expect(counter.hit('k0', 1000, 5).count).toBe(1);
  });
});
