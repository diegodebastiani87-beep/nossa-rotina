// "Para lançar": compras avisadas pelo banco, ou da lista de mercado pagas sem cartão, ainda não lançadas. Ficam só neste celular (localStorage), nunca no banco de dados.
// O aplicativo Android entrega a lista no endereço, ao abrir: #para-lancar?p=<dados>&p=<dados> (Fila.java). Ele pode repetir
// compras já entregues; por isso as resolvidas (lançadas ou ignoradas) ficam lembradas pelo id.
import { useSyncExternalStore } from 'react';
import { ehParcelado, ehReembolso, type Gasto } from '../types';
import { lerDadosBanco, type DadosBanco } from './aviso-banco';

export interface Guardadas { itens: DadosBanco[]; resolvidas: Record<string, number> }
const DIA = 864e5, GUARDA = 30 * DIA; // depois de 30 dias a sugestão sai sozinha
const VAZIO: Guardadas = { itens: [], resolvidas: {} };

/** Junta as compras que chegaram às guardadas: atualiza as repetidas, ignora as já resolvidas e solta as antigas. */
export function juntar(g: Guardadas, novas: DadosBanco[], agora: number): Guardadas {
  const resolvidas = Object.fromEntries(Object.entries(g.resolvidas).filter(([, em]) => agora - em < GUARDA));
  const m = new Map(g.itens.map(i => [i.id, i]));
  for (const n of novas) if (!resolvidas[n.id]) m.set(n.id, n);
  const limite = new Date(agora - GUARDA).toISOString().slice(0, 10);
  return { resolvidas, itens: [...m.values()].filter(i => i.data >= limite).sort((a, b) => b.data.localeCompare(a.data)) };
}

/** Compras do endereço de entrega; null se não é um. */
export function lerEntrega(hash: string): DadosBanco[] | null {
  if (!hash.startsWith('#para-lancar')) return null;
  return new URLSearchParams(hash.split('?')[1] ?? '').getAll('p').map(p => lerDadosBanco('#lancar?' + p)).filter((x): x is DadosBanco => !!x && !!x.data);
}

/** Um gasto de mesmo valor, no máximo 1 dia antes ou depois: a compra pode já ter sido lançada à mão. */
export function jaLancada(gastos: Gasto[], d: Pick<DadosBanco, 'data' | 'valor'>): Gasto | undefined {
  const t = Date.parse(d.data);
  return gastos.find(g => !ehReembolso(g) && Math.abs(((ehParcelado(g) ? g.valorTotalCompra : g.valor) ?? g.valor) - d.valor) < 0.01 && Math.abs(Date.parse(g.data) - t) <= DIA);
}

// ===== guardadas neste celular =====
const CHAVE = 'lar-em-dia:para-lancar';
const ouvintes = new Set<() => void>();
let atual: Guardadas | null = null;
function ler(): Guardadas {
  if (!atual) {
    atual = VAZIO;
    try { const g = JSON.parse(localStorage.getItem(CHAVE) ?? 'null') as Guardadas | null; if (g && Array.isArray(g.itens)) atual = juntar({ itens: g.itens, resolvidas: g.resolvidas ?? {} }, [], Date.now()); } catch { /* sem armazenamento */ }
  }
  return atual;
}
function gravar(g: Guardadas) {
  atual = g;
  try { localStorage.setItem(CHAVE, JSON.stringify(g)); } catch { /* vale só enquanto o app está aberto */ }
  ouvintes.forEach(f => f());
}
export const receber = (novas: DadosBanco[]) => { if (novas.length) gravar(juntar(ler(), novas, Date.now())); };
/** Tira da lista (lançada ou ignorada). Devolve como desfazer; se já não estava na lista, não há o que desfazer. */
export function resolver(d: DadosBanco): (() => void) | undefined {
  const g = ler(), guardada = g.itens.find(i => i.id === d.id); // a guardada pode ter o que foi digitado depois
  if (!guardada) return undefined;
  gravar({ itens: g.itens.filter(i => i.id !== d.id), resolvidas: { ...g.resolvidas, [d.id]: Date.now() } });
  return () => { const { [d.id]: _, ...resolvidas } = ler().resolvidas; gravar(juntar({ ...ler(), resolvidas }, [guardada], Date.now())); };
}
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const useParaLancar = () => useSyncExternalStore(assinar, ler).itens;

// ===== lista concluída no cartão: o aviso do banco que chegar logo depois costuma ser desta compra =====
const CHAVE_CARTAO = 'lar-em-dia:mercado-cartao', ESPERA = 6 * 3600e3;
export function marcarPagoNoCartao(sim: boolean) { try { if (sim) localStorage.setItem(CHAVE_CARTAO, String(Date.now())); else localStorage.removeItem(CHAVE_CARTAO); } catch { /* sem armazenamento */ } }
export function pagouNoCartao(agora = Date.now()): boolean { try { return agora - Number(localStorage.getItem(CHAVE_CARTAO) ?? 0) < ESPERA; } catch { return false; } }
