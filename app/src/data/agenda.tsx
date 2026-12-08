import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { CASA_ID, db, refCasa, semEsperar } from './firebase';
import { FAMILIA_PADRAO, quando, tipoRemarcacao, type Compromisso, type Remarcacao } from '../lib/agenda';

export const refCompromissos = () => collection(db, 'casas', CASA_ID, 'compromissos');
export const refLeitura = (chave: string) => doc(db, 'casas', CASA_ID, 'leituras', chave);

interface Agenda { compromissos: Compromisso[]; familia: string[]; carregada: boolean }
export const AgendaCtx = createContext<Agenda>({ compromissos: [], familia: FAMILIA_PADRAO, carregada: false });
export const useAgenda = () => useContext(AgendaCtx);

export function AgendaProvider({ children }: { children: ReactNode }) {
  const [compromissos, setCompromissos] = useState<Compromisso[]>([]);
  const [familia, setFamilia] = useState<string[]>(FAMILIA_PADRAO);
  const [carregada, setCarregada] = useState(false);
  useEffect(() => {
    const u1 = onSnapshot(refCompromissos(), s => { setCompromissos(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Compromisso, 'id'>) }))); setCarregada(true); });
    const u2 = onSnapshot(refCasa(), s => { const f = s.data()?.familia; if (Array.isArray(f) && f.length) setFamilia(f); });
    return () => { u1(); u2(); };
  }, []);
  return <AgendaCtx.Provider value={{ compromissos, familia, carregada }}>{children}</AgendaCtx.Provider>;
}

export type DadosComp = Pick<Compromisso, 'titulo' | 'data' | 'hora' | 'interessado' | 'interessados' | 'acompanha' | 'local' | 'obs'>;

export async function criarCompromisso(d: DadosComp, por: string) {
  const agora = new Date().toISOString();
  const ref = doc(refCompromissos()); // id criado no aparelho: funciona sem internet
  await semEsperar(setDoc(ref, { ...d, status: 'ativo', criadoPor: por, criadoEm: agora, atualizadoEm: agora, historico: [] }));
  return ref;
}

export const editarCompromisso = (id: string, d: Partial<DadosComp>) =>
  semEsperar(updateDoc(doc(refCompromissos(), id), { ...d, atualizadoEm: new Date().toISOString() }));

/** Muda a data/hora guardando de onde veio (adiantado ou remarcado). */
export async function remarcarCompromisso(c: Compromisso, data: string, hora: string, motivo: string, por: string) {
  const de = quando(c), para = quando({ data, hora });
  const r: Remarcacao = { de, para, tipo: tipoRemarcacao(de, para), por, em: new Date().toISOString(), ...(motivo.trim() ? { motivo: motivo.trim() } : {}) };
  await semEsperar(updateDoc(doc(refCompromissos(), c.id), { data, hora, historico: [...(c.historico ?? []), r], atualizadoEm: r.em }));
  return r;
}

export const mudarStatus = (id: string, status: Compromisso['status']) => semEsperar(updateDoc(doc(refCompromissos(), id), { status, atualizadoEm: new Date().toISOString() }));
export const excluirCompromisso = (id: string) => semEsperar(deleteDoc(doc(refCompromissos(), id)));
/** Recria com o mesmo id (desfazer a exclusão). */
export const restaurarCompromisso = (c: Compromisso) => { const { id, ...resto } = c; return semEsperar(setDoc(doc(refCompromissos(), id), resto)); };

export const salvarFamilia = (familia: string[]) => semEsperar(setDoc(refCasa(), { familia }, { merge: true }));

/** Confirma a leitura do resumo (semana ou dia). */
export const confirmarLeitura = (chave: string, pessoa: string) => semEsperar(setDoc(refLeitura(chave), { [pessoa]: new Date().toISOString() }, { merge: true }));
