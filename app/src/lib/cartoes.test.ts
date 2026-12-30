import { describe, expect, it } from 'vitest';
import type { Cartao } from '../types';
import { alternarFavorito, cartaoInicial, ehFavorito, ordenarCartoes } from './cartoes';

const c = (nome: string, favorito?: boolean): Cartao => ({ nome, fechamento: 5, vencimento: 12, ...(favorito === undefined ? {} : { favorito }) });
const casa = [c('Nubank Diego'), c('Nubank Eliane'), c('Inter'), c('Inter Eliane'), c('C6')];
const nomes = (l: Cartao[]) => l.map(x => x.nome);

describe('cartões favoritos', () => {
  it('sem escolha gravada: Inter do Diego e Nubank da Eliane na frente, sem sumir nenhum', () =>
    expect(nomes(ordenarCartoes(casa))).toEqual(['Nubank Eliane', 'Inter', 'Nubank Diego', 'Inter Eliane', 'C6']));
  it('já vem o favorito de quem está usando', () => {
    expect(cartaoInicial(casa, 'Diego')?.nome).toBe('Inter');
    expect(cartaoInicial(casa, 'Eliane')?.nome).toBe('Nubank Eliane');
    expect(cartaoInicial([c('C6'), c('XP')], 'Diego')?.nome).toBe('C6');
    expect(cartaoInicial([], 'Diego')).toBeUndefined();
  });
  it('a estrela mantém os outros favoritos e o resto do cadastro', () => {
    const l = alternarFavorito(casa, 'C6');
    expect(l.filter(x => ehFavorito(x, l)).map(x => x.nome)).toEqual(['Nubank Eliane', 'Inter', 'C6']);
    expect(l[4]).toEqual({ nome: 'C6', fechamento: 5, vencimento: 12, favorito: true });
  });
  it('dá para ficar sem nenhum favorito', () => {
    const l = alternarFavorito(alternarFavorito(casa, 'Inter'), 'Nubank Eliane');
    expect(nomes(ordenarCartoes(l))).toEqual(nomes(casa));
    expect(cartaoInicial(l, 'Eliane')?.nome).toBe('Nubank Diego');
  });
});
