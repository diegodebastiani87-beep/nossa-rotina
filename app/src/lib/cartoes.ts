import type { Cartao, Pessoa } from '../types';

/** Enquanto ninguém marcou a estrela em Ajustes, os mais usados da casa: o Inter do Diego e o Nubank da Eliane. */
const deInicio = (nome: string) => { const n = nome.toLowerCase(); return n.includes('eliane') ? n.includes('nubank') : /\binter\b/.test(n); };
export const ehFavorito = (c: Cartao, todos: Cartao[]) => (todos.some(x => x.favorito !== undefined) ? !!c.favorito : deInicio(c.nome));

/** Favoritos na frente; dentro de cada grupo, a ordem do cadastro. */
export const ordenarCartoes = (todos: Cartao[]) => [...todos.filter(c => ehFavorito(c, todos)), ...todos.filter(c => !ehFavorito(c, todos))];

/** Liga ou desliga a estrela. Grava a escolha em todos, para os favoritos de início pararem de valer. */
export const alternarFavorito = (todos: Cartao[], nome: string): Cartao[] =>
  todos.map(c => ({ ...c, favorito: c.nome === nome ? !ehFavorito(c, todos) : ehFavorito(c, todos) }));

/** Cartão que já vem escolhido: o favorito de quem está usando; um favorito sem nome de ninguém vale para os dois. */
export function cartaoInicial(todos: Cartao[], quem: Pessoa): Cartao | undefined {
  const fav = todos.filter(c => ehFavorito(c, todos)), outro = quem === 'Diego' ? 'eliane' : 'diego';
  return fav.find(c => c.nome.toLowerCase().includes(quem.toLowerCase())) ?? fav.find(c => !c.nome.toLowerCase().includes(outro)) ?? todos[0];
}
