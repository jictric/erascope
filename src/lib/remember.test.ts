import { describe, expect, it } from 'vitest';
import { remember } from './remember';

describe('remember', () => {
  it('fragt dieselbe Sache nur einmal', async () => {
    const cache = new Map<string, Promise<number>>();
    let calls = 0;
    const ask = () => remember(cache, 'a', async () => ++calls);
    expect(await ask()).toBe(1);
    expect(await ask()).toBe(1);
    expect(calls).toBe(1);
  });

  it('vergisst einen Fehlschlag, damit der nächste Versuch neu fragt', async () => {
    const cache = new Map<string, Promise<number>>();
    let calls = 0;
    const ask = () =>
      remember(cache, 'a', async () => {
        calls++;
        if (calls === 1) throw new Error('offline');
        return calls;
      });
    await expect(ask()).rejects.toThrow('offline');
    expect(cache.has('a')).toBe(false);
    expect(await ask()).toBe(2);
  });
});
