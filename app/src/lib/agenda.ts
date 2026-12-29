// Regras da agenda de compromissos (sem React, para testar e para o robô de avisos seguir a mesma lógica).
import mensagens from '../data/bom-dia.json';

import type { Visibilidade } from './dia';

export type Acompanha = 'Diego' | 'Eliane' | 'Ambos';
export type StatusComp = 'ativo' | 'feito' | 'cancelado';

export interface Remarcacao {
  de: string;    // "2026-12-02 14:00" (ou só a data, se era o dia todo)
  para: string;
  tipo: 'adiantado' | 'remarcado';
  motivo?: string;
  por: string;
  em: string;    // ISO
}

export interface Compromisso {
  id: string;
  titulo: string;
  data: string;        // AAAA-MM-DD
  hora: string;        // HH:MM ou '' (dia todo)
  interessado: string; // para quem é, em texto (ex.: "Maria Fernanda e João Guilherme"), usado nas listas e nos avisos
  interessados?: string[]; // as mesmas pessoas separadas (pode ser mais de uma)
  acompanha: Acompanha;
  local?: string;
  obs?: string;
  status: StatusComp;
  criadoPor: string;
  criadoEm: string;    // ISO
  atualizadoEm?: string;
  historico?: Remarcacao[];
  vis?: Visibilidade;  // vem do lugar onde está guardado, não é gravado ('eu' = só quem criou vê e recebe avisos)
  lembrete?: string;   // "data hora" para a qual o lembrete de 30 min já foi enviado (robô)
}

/** Família padrão para "Para quem é" (dá para incluir outras pessoas no formulário). */
export const FAMILIA_PADRAO = ['Diego', 'Eliane', 'Maria Fernanda', 'João Guilherme'];
/** "A", "A e B", "A, B e C" */
export const juntarNomes = (l: string[]) => (l.length <= 1 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l[l.length - 1]);
/** Pessoas do compromisso (compromissos antigos só têm o texto). */
export const paraQuem = (c: Pick<Compromisso, 'interessado' | 'interessados'>) => (c.interessados?.length ? c.interessados : c.interessado ? [c.interessado] : []);

export const quando = (c: Pick<Compromisso, 'data' | 'hora'>) => (c.hora ? `${c.data} ${c.hora}` : c.data);
export const ordenar = (a: Compromisso, b: Compromisso) => (a.data + (a.hora || '00:00')).localeCompare(b.data + (b.hora || '00:00'));

/** Antes da data original = adiantado; depois = remarcado (adiado). */
export function tipoRemarcacao(de: string, para: string): Remarcacao['tipo'] {
  return para < de ? 'adiantado' : 'remarcado';
}

export type Selo = { tipo: 'novo' | 'remarcado' | 'adiantado'; de?: string } | null;
/** Etiqueta da lista: remarcado/adiantado (com a data antiga) ou novo (criado há menos de 3 dias). */
export function selo(c: Compromisso, agora = Date.now()): Selo {
  const h = c.historico ?? [];
  if (h.length) { const u = h[h.length - 1]; return { tipo: u.tipo, de: h[0].de }; }
  const t = Date.parse(c.criadoEm);
  return !isNaN(t) && agora - t < 3 * 864e5 ? { tipo: 'novo' } : null;
}

/** Datas no fuso do celular. */
export const isoDia = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function somaDias(iso: string, n: number) { const d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return isoDia(d); }
/** Segunda-feira da semana do dia (semana de seg a dom). */
export function inicioSemana(iso: string) { const d = new Date(iso + 'T12:00:00'); const dow = (d.getDay() + 6) % 7; return somaDias(iso, -dow); }

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
/** "Hoje", "Amanhã", "Ontem" ou "quinta, 4 dez". */
export function rotuloDia(iso: string, hoje: string) {
  if (iso === hoje) return 'Hoje';
  if (iso === somaDias(hoje, 1)) return 'Amanhã';
  if (iso === somaDias(hoje, -1)) return 'Ontem';
  const d = new Date(iso + 'T12:00:00');
  const dia = DIAS[d.getDay()];
  return `${dia[0].toUpperCase() + dia.slice(1)}, ${d.getDate()} ${MESES[d.getMonth()]}${d.getFullYear() !== new Date(hoje + 'T12:00:00').getFullYear() ? ' ' + d.getFullYear() : ''}`;
}
export const fmtQuando = (s: string) => { const [d, h] = s.split(' '); const [, m, dd] = d.split('-'); return `${dd}/${m}${h ? ' ' + h : ''}`; };

export function agruparPorDia(lista: Compromisso[]) {
  const m = new Map<string, Compromisso[]>();
  [...lista].sort(ordenar).forEach(c => m.set(c.data, [...(m.get(c.data) ?? []), c]));
  return [...m.entries()];
}

/** Mensagem de bom dia do dia (a mesma para os dois e para o aviso). */
export function mensagemDoDia(iso: string): string {
  const d = new Date(iso + 'T12:00:00');
  const ano = new Date(d.getFullYear(), 0, 1);
  const diaDoAno = Math.floor((d.getTime() - ano.getTime()) / 864e5);
  return (mensagens as string[])[(diaDoAno + d.getFullYear()) % (mensagens as string[]).length];
}

/** Quem deve receber o lembrete de 30 minutos. */
export const recebeLembrete = (c: Pick<Compromisso, 'acompanha'>, pessoa: string) => c.acompanha === 'Ambos' || c.acompanha === pessoa;
