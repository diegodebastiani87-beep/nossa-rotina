import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc, writeBatch } from 'firebase/firestore';
import { useAuth } from './auth';
import { CASA_ID, db, refCasa, semEsperar } from './firebase';
import type { Visibilidade } from '../lib/dia';
import { FAMILIA_PADRAO, quando, tipoRemarcacao, type Compromisso, type Remarcacao } from '../lib/agenda';

// Os da casa ficam em casas/{casa}/compromissos; os "Só eu", em casas/{casa}/pessoas/{uid}/compromissos,
// que as regras do banco só abrem para a própria pessoa.
const col = (uid: string, vis: Visibilidade = 'casa') => (vis === 'casa' ? collection(db, 'casas', CASA_ID, 'compromissos') : collection(db, 'casas', CASA_ID, 'pessoas', uid, 'compromissos'));
const ref = (uid: string, c: Pick<Compromisso, 'id' | 'vis'>) => doc(col(uid, c.vis), c.id);
const semId = (c: Compromisso) => { const { id: _i, vis: _v, ...r } = c; return r; };
export const refLeitura = (chave: string) => doc(db, 'casas', CASA_ID, 'leituras', chave);

interface Agenda { compromissos: Compromisso[]; familia: string[]; carregada: boolean }
export const AgendaCtx = createContext<Agenda>({ compromissos: [], familia: FAMILIA_PADRAO, carregada: false });
export const useAgenda = () => useContext(AgendaCtx);

export function AgendaProvider({ children }: { children: ReactNode }) {
  const { estado } = useAuth();
  const uid = estado.fase === 'dentro' ? estado.user.uid : '', fora = estado.fase === 'dentro' && !!estado.reentrar;
  const [daCasa, setDaCasa] = useState<Compromisso[] | null>(null);
  const [meus, setMeus] = useState<Compromisso[] | null>(null);
  const [familia, setFamilia] = useState<string[]>(FAMILIA_PADRAO);
  useEffect(() => {
    const u1 = onSnapshot(col(''), s => setDaCasa(s.docs.map(d => ({ ...(d.data() as Omit<Compromisso, 'id'>), id: d.id, vis: 'casa' }))));
    const u2 = onSnapshot(refCasa(), s => { const f = s.data()?.familia; if (Array.isArray(f) && f.length) setFamilia(f); });
    return () => { u1(); u2(); };
  }, []);
  useEffect(() => {
    if (!uid) return;
    const fim = onSnapshot(col(uid, 'eu'), s => setMeus(s.docs.map(d => ({ ...(d.data() as Omit<Compromisso, 'id'>), id: d.id, vis: 'eu' }))),
      e => { console.error('Agenda:', e.message); setMeus(m => m ?? []); });
    return () => { fim(); setMeus(null); };
  }, [uid, fora]); // ao entrar de novo, a escuta recomeça
  const compromissos = useMemo(() => [...(daCasa ?? []), ...(meus ?? [])], [daCasa, meus]);
  const carregada = !!daCasa && !!meus;
  return <AgendaCtx.Provider value={{ compromissos, familia, carregada }}>{children}</AgendaCtx.Provider>;
}

export type DadosComp = Pick<Compromisso, 'titulo' | 'data' | 'hora' | 'interessado' | 'interessados' | 'acompanha' | 'local' | 'obs'> & { vis: Visibilidade };

export async function criarCompromisso(uid: string, { vis, ...d }: DadosComp, por: string) {
  const agora = new Date().toISOString();
  const r = doc(col(uid, vis)); // id criado no aparelho: funciona sem internet
  await semEsperar(setDoc(r, { ...d, status: 'ativo', criadoPor: por, criadoEm: agora, atualizadoEm: agora, historico: [] }));
  return r;
}

/** Mudou a data/hora: registra como remarcação. Mudou quem vê: o compromisso troca de lugar no banco, com o mesmo id. */
export async function editarCompromisso(uid: string, c: Compromisso, { vis, ...d }: DadosComp, por: string) {
  const campos = { ...d, atualizadoEm: new Date().toISOString(), ...(quando(c) !== quando(d) ? { historico: [...(c.historico ?? []), remarcacao(c, d.data, d.hora, '', por)] } : {}) };
  if (vis === (c.vis ?? 'casa')) return semEsperar(updateDoc(ref(uid, c), campos));
  const b = writeBatch(db);
  b.delete(ref(uid, c));
  b.set(ref(uid, { id: c.id, vis }), { ...semId(c), ...campos });
  return semEsperar(b.commit());
}

function remarcacao(c: Compromisso, data: string, hora: string, motivo: string, por: string): Remarcacao {
  const de = quando(c), para = quando({ data, hora });
  return { de, para, tipo: tipoRemarcacao(de, para), por, em: new Date().toISOString(), ...(motivo.trim() ? { motivo: motivo.trim() } : {}) };
}

/** Muda a data/hora guardando de onde veio (adiantado ou remarcado). */
export async function remarcarCompromisso(uid: string, c: Compromisso, data: string, hora: string, motivo: string, por: string) {
  const r = remarcacao(c, data, hora, motivo, por);
  await semEsperar(updateDoc(ref(uid, c), { data, hora, historico: [...(c.historico ?? []), r], atualizadoEm: r.em }));
  return r;
}

export const mudarStatus = (uid: string, c: Compromisso, status: Compromisso['status']) => semEsperar(updateDoc(ref(uid, c), { status, atualizadoEm: new Date().toISOString() }));
export const excluirCompromisso = (uid: string, c: Compromisso) => semEsperar(deleteDoc(ref(uid, c)));
/** Recria com o mesmo id (desfazer a exclusão). */
export const restaurarCompromisso = (uid: string, c: Compromisso) => semEsperar(setDoc(ref(uid, c), semId(c)));

export const salvarFamilia = (familia: string[]) => semEsperar(setDoc(refCasa(), { familia }, { merge: true }));

/** Confirma a leitura do resumo (semana ou dia). */
export const confirmarLeitura = (chave: string, pessoa: string) => semEsperar(setDoc(refLeitura(chave), { [pessoa]: new Date().toISOString() }, { merge: true }));
