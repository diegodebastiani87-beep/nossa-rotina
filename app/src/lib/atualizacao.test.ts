import { describe, expect, it } from 'vitest';
import { PAUSA, podeTrocar } from './atualizacao';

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
