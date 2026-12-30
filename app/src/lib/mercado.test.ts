import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Gasto } from '../types';
import { CATALOGO, acharItem, campoUso, categoriaMercado, comprasMercado, costumam, lerMercado, lerTexto, nomeProduto, somarQtd, sugerir, txtQtd, quemMexeu, txtQuem } from './mercado';

describe('lista de mercado', () => {
  it('separa a quantidade do nome', () => {
    expect(lerTexto('2 leite')).toEqual({ n: 'leite', q: 2, un: '' });
    expect(lerTexto('leite 2')).toEqual({ n: 'leite', q: 2, un: '' });
    expect(lerTexto('arroz 5kg')).toEqual({ n: 'arroz', q: 5, un: 'kg' });
    expect(lerTexto('1,5 kg de carne')).toEqual({ n: 'carne', q: 1.5, un: 'kg' });
    expect(lerTexto('2 laranja')).toEqual({ n: 'laranja', q: 2, un: '' });
    expect(lerTexto('2 caixas de leite')).toEqual({ n: 'leite', q: 2, un: 'cx' });
    expect(lerTexto('Pão francês')).toEqual({ n: 'Pão francês', q: null, un: '' });
    expect(lerTexto('7')).toEqual({ n: '7', q: null, un: '' });
  });
  it('sugere sem depender de acento nem plural, com o que a casa compra na frente', () => {
    expect(sugerir('ovo', {})[0]).toBe('Ovos');
    expect(sugerir('limoes', {})).toEqual(['Limão']);
    expect(sugerir('oleo', {})).toEqual(['Óleo']);
    expect(sugerir('lei', {})[0]).toBe('Leite');
    expect(sugerir('lei', { leite_ninho: { n: 'Leite Ninho', c: 9 } })[0]).toBe('Leite Ninho');
    expect(sugerir('', {})).toEqual([]);
  });
  it('o mesmo produto não entra duas vezes', () => {
    const l = lerMercado({ a: { n: 'Ovos', ord: 2 }, b: { n: 'Banana', ord: 1, q: 3 }, c: { ok: true } });
    expect(l.map(i => i.n)).toEqual(['Banana', 'Ovos']);
    expect(acharItem(l, 'ovo')?.id).toBe('a');
    expect(nomeProduto('bananas', {})).toBe('Banana');
    expect(nomeProduto('xampu roxo', {})).toBe('Xampu roxo');
    expect(campoUso('Pão de alho')).toBe('pao_de_alho');
  });
  it('quantidade é opcional', () => {
    expect(txtQtd({ q: null, un: '' })).toBe('');
    expect(somarQtd({ q: null, un: '' }, 1)).toEqual({ q: 2, un: '' });
    expect(somarQtd({ q: 2, un: '' }, -1)).toEqual({ q: null, un: '' });
    expect(somarQtd({ q: 300, un: 'g' }, 1)).toEqual({ q: 350, un: 'g' });
  });
  const doWidget = '../android/app/src/main/res/values/catalogo.xml';
  it.skipIf(!existsSync(doWidget))('o widget do Android usa o mesmo catálogo', () => {
    const xml = readFileSync(doWidget, 'utf8');
    expect([...xml.matchAll(/<item>(.*?)<\/item>/g)].map(m => m[1])).toEqual(CATALOGO);
  });
  it('atalhos só dizem "costumam" com histórico da casa', () => {
    expect(costumam({}, []).daCasa).toBe(false);
    const usos = Object.fromEntries(['A', 'B', 'C', 'D', 'E'].map((n, i) => [n, { n, c: i }]));
    expect(costumam(usos, lerMercado({ x: { n: 'E' } }))).toEqual({ daCasa: true, nomes: ['D', 'C', 'B', 'A'] });
  });
});

it('compras de mercado: usa a subcategoria Supermercado, sem estorno, a mais nova primeiro', () => {
  const cat = categoriaMercado([{ nome: 'Lazer', cor: '', subs: [] }, { nome: 'Alimentação', cor: '', subs: ['Padaria', 'Supermercado'] }]);
  expect(cat).toEqual({ nome: 'Alimentação', sub: 'Supermercado' });
  expect(categoriaMercado([{ nome: 'Alimentação', cor: '', subs: [] }])).toEqual({ nome: 'Alimentação', sub: '' });
  const g = (descricao: string, data: string, x = {}) => ({ descricao, data, categoria: 'Alimentação', subcategoria: 'Supermercado', tipoLancamento: 'gasto', ...x }) as Gasto;
  expect(comprasMercado([g('A', '2026-12-01'), g('Padaria', '2026-12-29', { subcategoria: 'Padaria' }), g('B', '2026-12-20'), g('Est', '2026-12-28', { tipoLancamento: 'reembolso' })], cat).map(x => x.descricao)).toEqual(['B', 'A']);
  expect(comprasMercado([g('A', '2026-12-01')])).toEqual([]);
});

it('quem mexeu: vale quem editou por último; sem edição, quem adicionou', () => {
  const [a, b, c] = lerMercado({ a: { n: 'Leite', por: 'Diego', ord: 1 }, b: { n: 'Pão', por: 'Eliane', ed: 'Diego', ord: 2 }, c: { n: 'Ovos', por: 'Eliane', ed: 'Eliane', ord: 3 } });
  expect('ed' in a).toBe(false); // o banco não aceita campo indefinido no Desfazer
  expect([a, b, c].map(quemMexeu)).toEqual(['Diego', 'Diego', 'Eliane']);
  expect([a, b, c].map(txtQuem)).toEqual(['Diego adicionou', 'Eliane adicionou · Diego editou', 'Eliane adicionou e editou']);
});
