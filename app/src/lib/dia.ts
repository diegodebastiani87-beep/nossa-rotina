// Regras do "Meu dia": tarefas, cuidados que se reagendam sozinhos e histórico (sem React, para testar).
import type { Gasto } from '../types';
import { fmtData } from './datas';
import { somaDias, type Compromisso } from './agenda';

/** casa = os dois veem; eu = só a própria pessoa (fica em casas/{casa}/pessoas/{uid}, que as regras do banco fecham para o outro). */
export type Visibilidade = 'casa' | 'eu';
export type Repete = '' | 's' | 'm' | 'a';
export type Unidade = 'd' | 'm' | 'a';

export interface Tarefa {
  id: string;
  vis: Visibilidade;    // vem do lugar onde está guardada, não é gravado
  titulo: string;
  data: string;         // AAAA-MM-DD, ou '' = sem data: aparece todo dia até ser feita
  hora: string;         // HH:MM ou ''
  repete: Repete;
  ancora?: string;      // data original da série: dia 31 volta a ser 31 depois de um mês mais curto
  feito: boolean;
  feitoEm?: string;     // dia em que foi marcada
  seguinte?: string;    // id da próxima, criada ao marcar como feita
  criadoPor: string;
  criadoEm: string;
}

export interface Cuidado {
  id: string;
  vis: Visibilidade;
  nome: string;         // o que se faz: "Limpeza da calha"
  lembrete: string;     // o que lembrar depois: "Revisar as calhas"
  revisao: boolean;     // o lembrete é uma revisão (pode estar tudo certo, sem refazer)
  cada: number;
  un: Unidade;
  categoria: string;
  subcategoria: string;
  ultima: string;       // última vez que foi feito ('' = ainda não foi: aparece todo dia até ser feito)
  base: string;         // última vez que foi feito ou revisado: de onde se conta o próximo
  proxima: string;
  criadoPor: string;
  criadoEm: string;
}

export interface Registro { id: string; vis: Visibilidade; cuidado: string; data: string; revisao: boolean; por: string; criadoEm: string }

export const REPETE: [Repete, string][] = [['', 'Não repete'], ['s', 'Toda semana'], ['m', 'Todo mês'], ['a', 'Todo ano']];
export const UNIDADES: [Unidade, string, string][] = [['d', 'dia', 'dias'], ['m', 'mês', 'meses'], ['a', 'ano', 'anos']];

/** Soma dias, meses ou anos. No fim do mês, fica no último dia que existir (31/01 + 1 mês = 28/02). */
export function somaPeriodo(iso: string, n: number, un: Unidade): string {
  if (un === 'd') return somaDias(iso, n);
  const [a, m, d] = iso.split('-').map(Number);
  const i = a * 12 + (m - 1) + (un === 'a' ? n * 12 : n);
  const ano = Math.floor(i / 12), mes = i % 12;
  const dia = Math.min(d, new Date(ano, mes + 1, 0).getDate());
  return `${ano}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Próxima data da série, sempre depois de hoje e da data atual. */
export function proximaRepeticao(t: Pick<Tarefa, 'data' | 'ancora' | 'repete'>, hoje: string): string {
  const ini = t.ancora || t.data, min = t.data > hoje ? t.data : hoje;
  for (let n = 1; n < 5000; n++) {
    const d = t.repete === 's' ? somaDias(ini, 7 * n) : somaPeriodo(ini, n, t.repete === 'a' ? 'a' : 'm');
    if (d > min) return d;
  }
  return min;
}
/** Id da próxima da série: igual nos dois celulares, para não criar duas se os dois marcarem ao mesmo tempo. */
export const idSeguinte = (id: string, data: string) => `${id.split('_')[0]}_${data}`;

type Datas = Pick<Cuidado, 'cada' | 'un' | 'ultima' | 'base' | 'proxima'>;
/** Datas do cuidado depois de registrar. Um registro mais antigo que o último entra só no histórico (null = nada muda). */
export function aoRegistrar(c: Datas, data: string, cada = c.cada, un = c.un): Datas | null {
  if (data < c.ultima || data < c.base) return null;
  return { cada, un, ultima: data, base: data, proxima: somaPeriodo(data, cada, un) };
}
/** Refaz as datas a partir do histórico que sobrou (ao excluir um registro). */
export function recalcular(c: Datas, regs: Pick<Registro, 'data' | 'revisao'>[]): Datas {
  const max = (l: { data: string }[]) => l.reduce((m, r) => (r.data > m ? r.data : m), '');
  const base = max(regs);
  if (!base) return { ...c, ultima: '', base: '', proxima: '' };
  return { ...c, ultima: max(regs.filter(r => !r.revisao)) || c.ultima, base, proxima: somaPeriodo(base, c.cada, c.un) };
}

export const txtIntervalo = (c: Pick<Cuidado, 'cada' | 'un'>) => { const u = UNIDADES.find(x => x[0] === c.un)!; return `${c.cada} ${c.cada === 1 ? u[1] : u[2]}`; };

const dias = (iso: string) => { const [a, m, d] = iso.split('-').map(Number); return Date.UTC(a, m - 1, d) / 864e5; };
/** "hoje", "amanhã", "ontem", "há 3 dias" ou "em 5 dias (03/01/2027)". */
export function txtQuando(iso: string, hoje: string): string {
  const n = dias(iso) - dias(hoje);
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n < 0 ? `há ${-n} dias` : `em ${n} dias (${fmtData(iso)})`;
}

// ===== custos =====
/** Despesas de um registro, com a compra parcelada numa linha só, pelo total. Estorno entra negativo. */
export function custosDe(gastos: Gasto[], registro: string): { g: Gasto; v: number }[] {
  const grupos = new Map<string, { g: Gasto; v: number }>();
  const ordem = (x: Gasto) => { const c = x.criadoEm as { seconds?: number } | undefined; return c?.seconds ?? Infinity; };
  for (const g of gastos) {
    if (g.registro !== registro) continue;
    const k = g.grupoId || g.id, v = g.tipoLancamento === 'reembolso' ? -g.valor : g.valor, j = grupos.get(k);
    grupos.set(k, j ? { g: (g.parcelaAtual ?? 1) < (j.g.parcelaAtual ?? 1) ? g : j.g, v: j.v + v } : { g, v });
  }
  return [...grupos.values()].map(x => ({ ...x, v: Math.round(x.v * 100) / 100 })).sort((a, b) => ordem(a.g) - ordem(b.g));
}
export const somaCustos = (l: { v: number }[]) => Math.round(l.reduce((s, x) => s + x.v, 0) * 100) / 100;

export interface DiaHistorico { data: string; regs: Registro[]; soRevisao: boolean; custos: { g: Gasto; v: number }[]; total: number }
/** Histórico do cuidado agrupado por data, do mais novo para o mais antigo. */
export function historicoPorData(regs: Registro[], gastos: Gasto[]): DiaHistorico[] {
  const m = new Map<string, Registro[]>();
  for (const r of regs) m.set(r.data, [...(m.get(r.data) ?? []), r]);
  return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([data, rs]) => {
    const custos = rs.flatMap(r => custosDe(gastos, r.id));
    return { data, regs: rs, soRevisao: rs.every(r => r.revisao), custos, total: somaCustos(custos) };
  });
}

// ===== reconhecer o cuidado pelo local da despesa =====
export const semAcento = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const COMUNS = new Set(['corte', 'cortar', 'limpeza', 'limpar', 'troca', 'trocar', 'revisao', 'revisar', 'manutencao', 'lavagem', 'lavar', 'conserto', 'casa', 'carro', 'para', 'como', 'novo', 'nova', 'filtro', 'agua']);
const PARENTES: Record<string, string[]> = { cabelo: ['barbearia', 'barbeiro', 'barba', 'cabeleireiro', 'cabeleireira'], grama: ['jardineiro', 'jardinagem', 'rocada'], calha: ['calhas'], calhas: ['calha'] };
/** Cuidado a que uma despesa parece pertencer, pelas palavras do nome (ex.: "Barbearia Central" → Corte de cabelo). */
export function acharCuidado(cuidados: Cuidado[], texto: string): Cuidado | undefined {
  const palavras = new Set(semAcento(texto).split(/[^a-z0-9]+/));
  return cuidados.find(c => {
    const nome = semAcento(c.nome).trim();
    if (nome && semAcento(texto).trim() === nome) return true;
    return nome.split(/[^a-z0-9]+/).filter(p => p.length >= 4 && !COMUNS.has(p)).some(p => palavras.has(p) || PARENTES[p]?.some(x => palavras.has(x)));
  });
}

// ===== a lista do dia =====
export type LinhaDia =
  | { k: 'tarefa'; id: string; d: string; h: string; t: Tarefa }
  | { k: 'cuidado'; id: string; d: string; h: string; c: Cuidado }
  | { k: 'compromisso'; id: string; d: string; h: string; a: Compromisso }
  | { k: 'registro'; id: string; d: string; h: string; c: Cuidado; regs: Registro[] };
export interface ListaDoDia { atrasado: LinhaDia[]; hoje: LinhaDia[]; semData: LinhaDia[]; feitos: LinhaDia[]; proximos: LinhaDia[] }

/**
 * Junta tarefas, cuidados e compromissos: atrasado, hoje, sem data (todo dia, até fazer), feitos hoje e próximos 7 dias.
 * Compromisso que passou não vira "atrasado": ele fica em Agenda → Passados, como sempre foi.
 */
export function montarDia(x: { tarefas: Tarefa[]; cuidados: Cuidado[]; registros: Registro[]; compromissos: Compromisso[] }, hoje: string): ListaDoDia {
  const ord = (a: LinhaDia, b: LinhaDia) => (a.d + (a.h || '99')).localeCompare(b.d + (b.h || '99'));
  const fim = somaDias(hoje, 7);
  const abertos: LinhaDia[] = [
    ...x.tarefas.filter(t => !t.feito).map<LinhaDia>(t => ({ k: 'tarefa', id: 't' + t.id, d: t.data, h: t.hora, t })),
    ...x.cuidados.map<LinhaDia>(c => ({ k: 'cuidado', id: 'c' + c.id, d: c.proxima, h: '', c })),
    ...x.compromissos.filter(a => a.status === 'ativo' && a.data >= hoje).map<LinhaDia>(a => ({ k: 'compromisso', id: 'a' + a.id, d: a.data, h: a.hora, a }))
  ].sort(ord);
  const feitos: LinhaDia[] = [
    ...x.tarefas.filter(t => t.feito && t.feitoEm === hoje).map<LinhaDia>(t => ({ k: 'tarefa', id: 't' + t.id, d: hoje, h: t.hora, t })),
    ...x.compromissos.filter(a => a.status === 'feito' && a.data === hoje).map<LinhaDia>(a => ({ k: 'compromisso', id: 'a' + a.id, d: hoje, h: a.hora, a })),
    ...x.cuidados.flatMap<LinhaDia>(c => { const regs = x.registros.filter(r => r.cuidado === c.id && r.vis === c.vis && r.data === hoje); return regs.length ? [{ k: 'registro', id: 'r' + c.id, d: hoje, h: '', c, regs }] : []; })
  ].sort(ord);
  const criado = (l: LinhaDia) => (l.k === 'tarefa' ? l.t.criadoEm : l.k === 'cuidado' ? l.c.criadoEm : '') ?? '';
  return {
    atrasado: abertos.filter(l => l.d && l.d < hoje), semData: abertos.filter(l => !l.d).sort((a, b) => criado(a).localeCompare(criado(b))),
    hoje: abertos.filter(l => l.d === hoje), feitos, proximos: abertos.filter(l => l.d > hoje && l.d <= fim)
  };
}
