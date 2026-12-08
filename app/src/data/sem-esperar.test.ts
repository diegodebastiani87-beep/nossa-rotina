import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => ({ initializeApp: () => ({}) }));
vi.mock('firebase/firestore', () => ({ initializeFirestore: () => ({}), persistentLocalCache: () => ({}), persistentMultipleTabManager: () => ({}), doc: () => ({}), collection: () => ({}) }));
const { semEsperar } = await import('./firebase');

const nunca = () => new Promise<void>(() => { /* sem internet: o servidor nunca confirma */ });
const rede = (on: boolean) => vi.stubGlobal('navigator', { onLine: on });
afterEach(() => vi.unstubAllGlobals());

describe('semEsperar (gravação sem internet)', () => {
  it('sem internet, libera na hora mesmo sem confirmação do servidor', async () => {
    rede(false);
    const t = Date.now();
    await semEsperar(nunca());
    expect(Date.now() - t).toBeLessThan(100);
  });
  it('com internet lenta, não trava mais que 2,5 s', async () => {
    rede(true); vi.useFakeTimers();
    let pronto = false;
    void semEsperar(nunca()).then(() => { pronto = true; });
    await vi.advanceTimersByTimeAsync(2600);
    expect(pronto).toBe(true);
    vi.useRealTimers();
  });
  it('com internet, ainda mostra erro do servidor', async () => {
    rede(true);
    await expect(semEsperar(Promise.reject(new Error('sem permissão')))).rejects.toThrow('sem permissão');
  });
});
