import { describe, expect, it } from 'vitest';
import type { Gasto } from '../types';
import { lerDadosBanco, type DadosBanco } from './aviso-banco';
import { jaLancada, juntar, lerEntrega } from './para-lancar';

const agora = Date.parse('2026-12-30T12:00:00Z');
const d = (id: string, data = '2026-12-29', valor = 45) => ({ id, data, valor, local: 'BARBEARIA', banco: 'inter', dica: '', final: '', debito: false }) as DadosBanco;

describe('para lançar', () => {
  it('lê a entrega do aplicativo', () => {
    const q = encodeURIComponent('v=45.00&l=BARBEARIA+TIGR%C3%83O&b=inter&f=4159&t=credito&d=2026-12-29&i=4500-1');
    const l = lerEntrega(`#para-lancar?p=${q}&p=${encodeURIComponent('v=0&d=2026-12-29')}`);
    expect(l).toHaveLength(1);
    expect(l![0]).toMatchObject({ id: '4500-1', valor: 45, local: 'BARBEARIA TIGRÃO', banco: 'inter', final: '4159', data: '2026-12-29' });
    expect(lerEntrega('#inicio')).toBeNull();
  });
  it('aviso sem id (aplicativo antigo) ganha um a partir da compra', () => expect(lerDadosBanco('#lancar?v=10&l=X&d=2026-12-29')!.id).toBe('10-2026-12-29-X'));
  it('não repete, não traz de volta a resolvida e solta a antiga', () => {
    let g = juntar({ itens: [], resolvidas: { b: agora - 1000 } }, [d('a'), d('b'), d('velha', '2026-11-20')], agora);
    expect(g.itens.map(i => i.id)).toEqual(['a']);
    g = juntar(g, [{ ...d('a'), local: 'BARBEARIA TIGRAO' }], agora);
    expect(g.itens).toHaveLength(1); expect(g.itens[0].local).toBe('BARBEARIA TIGRAO');
  });
  it('compra do mercado sem valor fica guardada e recebe o que foi digitado', () => {
    const m = { ...d('mercado-1', '2026-12-30', 0), pag: 'Dinheiro/PIX' as const };
    let g = juntar({ itens: [], resolvidas: {} }, [m], agora);
    g = juntar(g, [{ ...m, valor: 88, local: 'Super' }], agora);
    expect(g.itens).toEqual([{ ...m, valor: 88, local: 'Super' }]);
    expect(juntar({ itens: [], resolvidas: { 'mercado-1': agora } }, [m], agora).itens).toEqual([]);
  });
  it('reconhece a compra já lançada à mão', () => {
    const g = (o: Partial<Gasto>) => ({ data: '2026-12-29', valor: 45, tipoLancamento: 'gasto', parcelaTotal: null, valorTotalCompra: null, ...o }) as Gasto;
    expect(jaLancada([g({ data: '2026-12-30' })], d('a'))).toBeTruthy();
    expect(jaLancada([g({ data: '2026-12-27' }), g({ valor: 45.5 }), g({ tipoLancamento: 'reembolso' })], d('a'))).toBeUndefined();
    expect(jaLancada([g({ valor: 15, parcelaTotal: 3, valorTotalCompra: 45, grupoId: 'x' })], d('a'))).toBeTruthy();
  });
});
