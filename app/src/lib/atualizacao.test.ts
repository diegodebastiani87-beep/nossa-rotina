import { describe, expect, it } from 'vitest';
import { buscarVersao, PAUSA, podeTrocar, type Registro } from './atualizacao';

const base = { visivel: true, emUso: false, digitou: false, parado: null };

describe('podeTrocar', () => {
  it('acabou de abrir ou voltar ao app, sem tocar: troca na hora', () => expect(podeTrocar(base)).toBe(true));
  it('em segundo plano: troca', () => expect(podeTrocar({ ...base, visivel: false, parado: 10 })).toBe(true));
  it('mexendo no app: espera a pausa', () => {
    expect(podeTrocar({ ...base, parado: PAUSA - 1 })).toBe(false);
    expect(podeTrocar({ ...base, parado: PAUSA })).toBe(true);
  });
  it('lançamento ou janela aberta: nunca, nem em segundo plano', () => {
    expect(podeTrocar({ ...base, emUso: true })).toBe(false);
    expect(podeTrocar({ ...base, emUso: true, visivel: false })).toBe(false);
    expect(podeTrocar({ ...base, emUso: true, parado: 999_999 })).toBe(false);
  });
  it('digitou algo na tela: não troca com o app aberto', () => expect(podeTrocar({ ...base, digitou: true, parado: 999_999 })).toBe(false));
});

describe('buscarVersao (puxar para atualizar)', () => {
  const reg = (x: Partial<Registro> = {}): Registro => ({ update: async () => undefined, installing: null, waiting: null, ...x });
  it('sem versão nova', async () => expect(await buscarVersao(reg())).toBe('igual'));
  it('já havia uma versão esperando', async () => expect(await buscarVersao(reg({ waiting: {} }))).toBe('nova'));
  it('espera a versão nova terminar de baixar', async () => {
    const n = { state: 'installing', addEventListener: (_: string, f: () => void) => { setTimeout(() => { n.state = 'installed'; r.waiting = {}; f(); }, 20); } };
    const r = reg({ installing: n });
    expect(await buscarVersao(r)).toBe('nova');
  });
  it('sem conexão ou sem resposta', async () => {
    expect(await buscarVersao(reg({ update: () => Promise.reject(new Error('rede')) }))).toBe('falhou');
    expect(await buscarVersao(reg({ update: () => new Promise(() => {}) }), 10)).toBe('falhou');
  });
});
