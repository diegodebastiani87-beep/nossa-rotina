import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, doc, onSnapshot, writeBatch, type DocumentReference, type WriteBatch } from 'firebase/firestore';
import { CASA_ID, db, semEsperar } from './firebase';
import { useAuth } from './auth';
import type { Junto } from './store';
import { aoRegistrar, idSeguinte, proximaRepeticao, recalcular, somaPeriodo, type Cuidado, type Registro, type Tarefa, type Unidade, type Visibilidade } from '../lib/dia';
import { hojeISO } from '../lib/datas';

// Itens da casa ficam em casas/{casa}/tarefas|cuidados|registros; os particulares, em casas/{casa}/pessoas/{uid}/...,
// que as regras do banco (regras/firestore.rules) só abrem para a própria pessoa.
type Colecao = 'tarefas' | 'cuidados' | 'registros';
const VIS: Visibilidade[] = ['casa', 'eu'];
const col = (uid: string, vis: Visibilidade, c: Colecao) => (vis === 'casa' ? collection(db, 'casas', CASA_ID, c) : collection(db, 'casas', CASA_ID, 'pessoas', uid, c));
const ref = (uid: string, vis: Visibilidade, c: Colecao, id: string) => doc(col(uid, vis, c), id);
const semId = <T extends { id: string; vis: Visibilidade }>(x: T): Omit<T, 'id' | 'vis'> => { const { id: _i, vis: _v, ...r } = x; return r; };

interface Dia { uid: string; tarefas: Tarefa[]; cuidados: Cuidado[]; registros: Registro[]; carregado: boolean }
const Ctx = createContext<Dia>({ uid: '', tarefas: [], cuidados: [], registros: [], carregado: false });
export const useDia = () => useContext(Ctx);

type Partes = Record<string, { id: string; vis: Visibilidade }[]>;
export function DiaProvider({ children }: { children: ReactNode }) {
  const { estado } = useAuth();
  const uid = estado.fase === 'dentro' ? estado.user.uid : '', fora = estado.fase === 'dentro' && !!estado.reentrar;
  const [p, setP] = useState<Partes>({});
  useEffect(() => {
    setP({});
    if (!uid) return;
    const fim = VIS.flatMap(vis => (['tarefas', 'cuidados', 'registros'] as Colecao[]).map(c => onSnapshot(col(uid, vis, c),
      s => setP(o => ({ ...o, [vis + c]: s.docs.map(d => ({ ...d.data(), id: d.id, vis })) })),
      e => { console.error('Meu dia:', e.message); setP(o => ({ ...o, [vis + c]: o[vis + c] ?? [] })); })));
    return () => fim.forEach(f => f());
  }, [uid, fora]); // ao entrar de novo, a escuta recomeça
  const valor = useMemo<Dia>(() => {
    const junta = <T,>(c: Colecao) => [...(p['casa' + c] ?? []), ...(p['eu' + c] ?? [])] as unknown as T[];
    return { uid, tarefas: junta<Tarefa>('tarefas'), cuidados: junta<Cuidado>('cuidados'), registros: junta<Registro>('registros'), carregado: Object.keys(p).length === 6 };
  }, [p, uid]);
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

/** Grava tudo num lote só (ou entra tudo, ou nada) e devolve o desfazer. */
async function lote(faz: (b: WriteBatch) => void, desfaz?: (b: WriteBatch) => void) {
  const rodar = async (f: (b: WriteBatch) => void) => { const b = writeBatch(db); f(b); await semEsperar(b.commit()); };
  await rodar(faz);
  return async () => { if (desfaz) await rodar(desfaz); };
}
const agora = () => new Date().toISOString();

// ===== tarefas =====
export type DadosTarefa = Pick<Tarefa, 'titulo' | 'data' | 'hora' | 'repete' | 'vis'>;
export function criarTarefa(uid: string, d: DadosTarefa, por: string) {
  const { vis, ...x } = d, r = doc(col(uid, vis, 'tarefas'));
  return lote(b => b.set(r, { ...x, ancora: d.data, feito: false, criadoPor: por, criadoEm: agora() }), b => b.delete(r));
}
export function editarTarefa(uid: string, t: Tarefa, d: DadosTarefa) {
  const de = ref(uid, t.vis, 'tarefas', t.id), para = ref(uid, d.vis, 'tarefas', t.id);
  const { vis: _v, ...x } = d;
  const nova = { ...semId(t), ...x, ancora: d.data !== t.data ? d.data : t.ancora ?? t.data };
  return lote(b => { if (de.path !== para.path) b.delete(de); b.set(para, nova); }, b => { if (de.path !== para.path) b.delete(para); b.set(de, semId(t)); });
}
export function excluirTarefa(uid: string, t: Tarefa) {
  const r = ref(uid, t.vis, 'tarefas', t.id);
  return lote(b => b.delete(r), b => b.set(r, semId(t)));
}
/** Marca como feita; se repete, já cria a próxima. Devolve a data da próxima ('' se não repete). */
export async function concluirTarefa(uid: string, t: Tarefa) {
  const r = ref(uid, t.vis, 'tarefas', t.id), hoje = hojeISO();
  const data = t.repete ? proximaRepeticao(t, hoje) : '';
  const prox = data ? ref(uid, t.vis, 'tarefas', idSeguinte(t.id, data)) : null;
  const desfazer = await lote(b => {
    b.set(r, { ...semId(t), feito: true, feitoEm: hoje, ...(prox ? { seguinte: prox.id } : {}) });
    if (prox) b.set(prox, { ...semId(t), data, ancora: t.ancora ?? t.data, feito: false });
  }, b => { b.set(r, semId(t)); if (prox) b.delete(prox); });
  return { data, desfazer };
}
/** Volta para a lista. Se a próxima já tinha sido criada e ainda está aberta, ela sai. */
export function reabrirTarefa(uid: string, t: Tarefa, tarefas: Tarefa[]) {
  const r = ref(uid, t.vis, 'tarefas', t.id), prox = tarefas.find(x => x.id === t.seguinte && x.vis === t.vis && !x.feito);
  const { feitoEm: _f, seguinte: _s, ...x } = semId(t);
  // se a próxima já foi feita, esta deixa de repetir, para a série não se dividir em duas
  const aberta = { ...x, feito: false, repete: t.seguinte && !prox ? '' as const : t.repete };
  return lote(b => { b.set(r, aberta); if (prox) b.delete(ref(uid, prox.vis, 'tarefas', prox.id)); },
    b => { b.set(r, semId(t)); if (prox) b.set(ref(uid, prox.vis, 'tarefas', prox.id), semId(prox)); });
}

// ===== cuidados =====
export type DadosCuidado = Pick<Cuidado, 'nome' | 'lembrete' | 'revisao' | 'cada' | 'un' | 'categoria' | 'subcategoria' | 'vis'>;
export function criarCuidado(uid: string, d: DadosCuidado, ultima: string, por: string) {
  const { vis, ...x } = d, r = doc(col(uid, vis, 'cuidados')), g = doc(col(uid, vis, 'registros'));
  return lote(b => {
    b.set(r, { ...x, ultima, base: ultima, proxima: ultima ? somaPeriodo(ultima, d.cada, d.un) : '', criadoPor: por, criadoEm: agora() });
    if (ultima) b.set(g, { cuidado: r.id, data: ultima, revisao: false, por, criadoEm: agora() });
  }, b => { b.delete(r); if (ultima) b.delete(g); });
}
export function editarCuidado(uid: string, c: Cuidado, d: DadosCuidado, registros: Registro[]) {
  const { vis, ...x } = d, mudou = d.cada !== c.cada || d.un !== c.un;
  const novo = { ...semId(c), ...x, proxima: mudou && c.base ? somaPeriodo(c.base, d.cada, d.un) : c.proxima };
  const regs = vis === c.vis ? [] : registros.filter(r => r.cuidado === c.id && r.vis === c.vis);
  const mover = (b: WriteBatch, de: Visibilidade, para: Visibilidade, dados: object) => {
    if (de !== para) { b.delete(ref(uid, de, 'cuidados', c.id)); regs.forEach(r => { b.delete(ref(uid, de, 'registros', r.id)); b.set(ref(uid, para, 'registros', r.id), semId(r)); }); }
    b.set(ref(uid, para, 'cuidados', c.id), dados);
  };
  return lote(b => mover(b, c.vis, vis, novo), b => mover(b, vis, c.vis, semId(c)));
}
export function excluirCuidado(uid: string, c: Cuidado, registros: Registro[]) {
  const l: [DocumentReference, object][] = [[ref(uid, c.vis, 'cuidados', c.id), semId(c)], ...registros.filter(r => r.cuidado === c.id && r.vis === c.vis).map<[DocumentReference, object]>(r => [ref(uid, r.vis, 'registros', r.id), semId(r)])];
  return lote(b => l.forEach(([r]) => b.delete(r)), b => l.forEach(([r, d]) => b.set(r, d)));
}
export function adiarCuidado(uid: string, c: Cuidado, para: string) {
  const r = ref(uid, c.vis, 'cuidados', c.id);
  return lote(b => b.update(r, { proxima: para }), b => b.update(r, { proxima: c.proxima }));
}
/** A revisão não achou nada: guarda no histórico e conta o prazo de novo a partir de hoje. */
export function revisadoTudoCerto(uid: string, c: Cuidado, por: string) {
  const r = ref(uid, c.vis, 'cuidados', c.id), g = doc(col(uid, c.vis, 'registros')), hoje = hojeISO();
  return lote(b => { b.update(r, { base: hoje, proxima: somaPeriodo(hoje, c.cada, c.un) }); b.set(g, { cuidado: c.id, data: hoje, revisao: true, por, criadoEm: agora() }); },
    b => { b.update(r, { base: c.base, proxima: c.proxima }); b.delete(g); });
}

export interface Registrar { data: string; cada: number; un: Unidade }
/**
 * Prepara o registro para gravar sozinho ou no mesmo lote da despesa.
 * No mesmo dia, aproveita o registro que já existe (os custos ficam juntos no histórico).
 */
export function prepararRegistro(uid: string, c: Cuidado, r: Registrar, registros: Registro[], por: string): Junto & { registro: string; proxima: string | null } {
  const ja = registros.find(x => x.cuidado === c.id && x.vis === c.vis && x.data === r.data && !x.revisao);
  const g = ja ? ref(uid, c.vis, 'registros', ja.id) : doc(col(uid, c.vis, 'registros')), cr = ref(uid, c.vis, 'cuidados', c.id);
  // outro custo num registro que já existe não mexe no próximo (nem num "Amanhã" que a pessoa tenha escolhido)
  const datas = ja && r.cada === c.cada && r.un === c.un ? null : aoRegistrar(c, r.data, r.cada, r.un);
  return {
    registro: g.id, proxima: datas?.proxima ?? null,
    faz: b => { if (!ja) b.set(g, { cuidado: c.id, data: r.data, revisao: false, por, criadoEm: agora() }); if (datas) b.update(cr, { ...datas }); },
    desfaz: b => { if (!ja) b.delete(g); if (datas) b.update(cr, { cada: c.cada, un: c.un, ultima: c.ultima, base: c.base, proxima: c.proxima }); }
  };
}
export const gravarRegistro = (j: Junto) => lote(j.faz, j.desfaz);

export function excluirRegistros(uid: string, c: Cuidado, sai: Registro[], registros: Registro[]) {
  const cr = ref(uid, c.vis, 'cuidados', c.id), ids = new Set(sai.map(r => r.id));
  const n = recalcular(c, registros.filter(r => r.cuidado === c.id && r.vis === c.vis && !ids.has(r.id)));
  return lote(b => { sai.forEach(r => b.delete(ref(uid, r.vis, 'registros', r.id))); b.update(cr, { ultima: n.ultima, base: n.base, proxima: n.proxima }); },
    b => { sai.forEach(r => b.set(ref(uid, r.vis, 'registros', r.id), semId(r))); b.update(cr, { ultima: c.ultima, base: c.base, proxima: c.proxima }); });
}
