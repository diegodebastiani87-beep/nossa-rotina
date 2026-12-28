import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Pessoa } from '../types';
import { decidirEstado, esquecerPendente, guardarPendente, lerPendente, type Sessao } from './sessao';

const sessao: Sessao = { uid: 'u1', email: 'a@exemplo.com', photoURL: null, displayName: null, pessoa: 'Diego' };
const user = { uid: 'u1', email: 'A@exemplo.com' };
const membros: Record<string, Pessoa> = { 'a@exemplo.com': 'Diego', 'b@exemplo.com': 'Eliane' };

describe('decidirEstado', () => {
  it('Firebase diz "sem conta" sem a pessoa ter saído: continua dentro e avisa', () => {
    expect(decidirEstado(null, undefined, sessao)).toMatchObject({ fase: 'dentro', pessoa: 'Diego', reentrar: true });
    expect(decidirEstado(null, membros, sessao)).toMatchObject({ fase: 'dentro', reentrar: true });
    expect(decidirEstado(null, null, sessao)).toMatchObject({ fase: 'dentro', reentrar: true });
  });
  it('abrir → "sem conta" → entrar de novo nunca sai do app', () => {
    const passos = [decidirEstado(undefined, undefined, sessao), decidirEstado(null, undefined, sessao), decidirEstado(user, undefined, sessao), decidirEstado(user, membros, sessao)];
    expect(passos.map(p => p.fase)).toEqual(['dentro', 'dentro', 'dentro', 'dentro']);
    expect(passos[3]).not.toHaveProperty('reentrar');
  });
  it('depois de Sair (sessão apagada) pede login', () => expect(decidirEstado(null, undefined, null)).toEqual({ fase: 'fora' }));
  it('conta que perdeu o acesso não fica dentro', () => expect(decidirEstado(null, { 'b@exemplo.com': 'Eliane' }, sessao)).toEqual({ fase: 'fora' }));
  it('primeiro acesso, conta estranha e carregando', () => {
    expect(decidirEstado(undefined, undefined, null).fase).toBe('carregando');
    expect(decidirEstado({ uid: 'x', email: 'x@exemplo.com' }, membros, sessao).fase).toBe('negado');
    expect(decidirEstado(user, {}, null)).toMatchObject({ fase: 'escolher', livres: ['Diego', 'Eliane'] });
  });
});

describe('lançamento pendente', () => {
  beforeEach(() => {
    const m = new Map<string, string>();
    vi.stubGlobal('sessionStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => m.set(k, v), removeItem: (k: string) => m.delete(k) });
  });
  afterEach(() => vi.unstubAllGlobals());
  it('volta até salvar, e vence em 30 minutos', () => {
    guardarPendente('#lancar?v=10&l=X', 1000);
    expect(lerPendente(2000)).toBe('#lancar?v=10&l=X');
    expect(lerPendente(1000 + 31 * 60_000)).toBeNull();
    esquecerPendente();
    expect(lerPendente(2000)).toBeNull();
  });
});
