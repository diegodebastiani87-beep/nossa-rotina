import { describe, expect, it } from 'vitest';
import type { Gasto } from '../types';
import { buscarTexto, itensDoMes } from './consultas';

const g = (id: string, m: Partial<Gasto>) => ({ id, usuario: 'Diego', data: '2026-12-20', mesFatura: '2026-12', descricao: '', categoria: 'Outros', subcategoria: '', observacao: '', formaPagamento: 'Dinheiro/PIX', cartao: null, valor: 10, parcelaAtual: null, parcelaTotal: null, valorTotalCompra: null, grupoId: null, tipoLancamento: 'gasto', ...m }) as Gasto;
describe('busca por texto', () => {
  const l = [g('1', { descricao: 'Barbearia Central', categoria: 'Contas Pessoais' }), g('2', { descricao: 'Posto Tigrão', categoria: 'Transporte', observacao: 'Óleo 2T', data: '2025-03-01', registro: 'r1' }),
    ...[1, 2, 3].map(n => g('p' + n, { descricao: 'Loja Tigre', grupoId: 'k', parcelaTotal: 3, parcelaAtual: n }))];
  const busca = (t: string) => buscarTexto(itensDoMes(l, null, 'compra'), t, x => (x.registro === 'r1' ? 'Corte de grama' : '')).map(x => x.id);
  it('acha em qualquer mês, sem acento e por partes', () => {
    expect(busca('tigrao')).toEqual(['2']);
    expect(busca('BARBEARIA')).toEqual(['1']);
    expect(busca('oleo posto')).toEqual(['2']);
    expect(busca('grama')).toEqual(['2']);
    expect(busca('xyz')).toEqual([]);
  });
  it('compra parcelada aparece uma vez, pelo total', () => expect(buscarTexto(itensDoMes(l, null, 'compra'), 'loja').map(x => x.v)).toEqual([30]));
});
