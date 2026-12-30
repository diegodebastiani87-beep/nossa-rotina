import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { deleteField, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, writeBatch, type WriteBatch } from 'firebase/firestore';
import { db, refCasa, refGastos, semEsperar } from './firebase';
import { CARTOES_PADRAO, CATEGORIAS_PADRAO, cartoesDe, categoriasDe } from './padroes';
import type { Cartao, Categoria, Gasto, NovoGasto } from '../types';
import { montarEstabelecimentos, type Estabelecimento } from '../lib/consultas';
import { mesFaturaPadrao } from '../lib/fatura';
import { lerMercado, type ItemMercado, type Usos } from '../lib/mercado';

export interface Apelido { nome: string; original: string }
export type Status = 'conectando' | 'online' | 'offline' | 'erro';

interface Casa {
  carregado: boolean;
  status: Status;
  erro?: string;
  categorias: Categoria[];
  cartoes: Cartao[];
  gastos: Gasto[];
  estabelecimentos: Map<string, Estabelecimento>;
  /** Nome que chega no aviso do banco (chaveApelido) → nome que a família usa. Ex.: zpsantos → Santos Sistemas de Segurança. */
  apelidos: Record<string, Apelido>;
  /** Lista de mercado, em ordem, e o que a casa já comprou (sugestões). */
  mercado: ItemMercado[];
  mercadoUsos: Usos;
  hoje: Date;
  /** Fatura "da vez" (índice de mês), regra do app original. */
  faturaAtual: number;
}

const Ctx = createContext<Casa | null>(null);
export const useCasa = () => { const c = useContext(Ctx); if (!c) throw new Error('useCasa fora do provider'); return c; };

export function CasaProvider({ children }: { children: ReactNode }) {
  const [categorias, setCategorias] = useState<Categoria[]>([]);
  const [cartoes, setCartoes] = useState<Cartao[]>([]);
  const [gastos, setGastos] = useState<Gasto[]>([]);
  const [apelidos, setApelidos] = useState<Record<string, Apelido>>({});
  const [mercado, setMercado] = useState<ItemMercado[]>([]);
  const [mercadoUsos, setMercadoUsos] = useState<Usos>({});
  const [status, setStatus] = useState<Status>('conectando');
  const [erro, setErro] = useState<string>();
  const [carregado, setCarregado] = useState(false);
  const [hoje, setHoje] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setHoje(new Date()), 60_000);
    const on = () => setStatus(s => (s === 'offline' ? 'online' : s));
    const off = () => setStatus('offline');
    window.addEventListener('online', on); window.addEventListener('offline', off);
    return () => { clearInterval(t); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);

  useEffect(() => {
    const u1 = onSnapshot(refCasa(), async snap => {
      const d = snap.data();
      setApelidos((d?.apelidos as Record<string, Apelido> | undefined) ?? {});
      setMercado(lerMercado(d?.mercado));
      setMercadoUsos((d?.mercadoUsos as Usos | undefined) ?? {});
      if (!snap.exists() || !d?.categorias || !d?.cartoes) {
        // mesmo comportamento do app original: cria os padrões só se faltarem
        if (!snap.metadata.fromCache) await setDoc(refCasa(), { ...(d?.categorias ? {} : { categorias: CATEGORIAS_PADRAO }), ...(d?.cartoes ? {} : { cartoes: CARTOES_PADRAO }) }, { merge: true });
        return;
      }
      setCategorias(categoriasDe(d.categorias));
      setCartoes(cartoesDe(d.cartoes));
    }, e => { setStatus('erro'); setErro(e.message); });

    const u2 = onSnapshot(query(refGastos(), orderBy('data', 'desc')), { includeMetadataChanges: true }, snap => {
      setGastos(snap.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Gasto, 'id'>) })));
      setCarregado(true);
      setStatus(navigator.onLine === false ? 'offline' : snap.metadata.fromCache ? 'conectando' : 'online');
    }, e => { setStatus('erro'); setErro(e.message); });
    return () => { u1(); u2(); };
  }, []);

  const valor = useMemo<Casa>(() => ({
    carregado, status, erro, categorias, cartoes, gastos, hoje, apelidos, mercado, mercadoUsos,
    estabelecimentos: montarEstabelecimentos(gastos),
    faturaAtual: mesFaturaPadrao(hoje, cartoes)
  }), [carregado, status, erro, categorias, cartoes, gastos, hoje, apelidos, mercado, mercadoUsos]);

  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}

// ===== gravações (mesmo formato do app original) =====
type SemId = Omit<Gasto, 'id'>;
const semId = (g: Gasto): SemId => { const { id: _id, ...resto } = g; return resto; };

/** O que entra no mesmo lote da despesa (ex.: o registro do cuidado): ou grava tudo, ou nada. */
export interface Junto { faz: (b: WriteBatch) => void; desfaz: (b: WriteBatch) => void }

/** Cria lançamentos num único lote. Devolve uma função que desfaz. */
export async function adicionarGastos(novos: NovoGasto[], junto?: Junto) {
  const b = writeBatch(db);
  junto?.faz(b);
  const refs = novos.map(n => { const r = doc(refGastos()); b.set(r, { ...n, criadoEm: serverTimestamp() }); return r; });
  await semEsperar(b.commit());
  return async () => { const d = writeBatch(db); refs.forEach(r => d.delete(r)); junto?.desfaz(d); await semEsperar(d.commit()); };
}

/** Exclui lançamentos. Devolve uma função que os recria com os mesmos ids (desfazer). */
export async function excluirGastos(lista: Gasto[]) {
  const b = writeBatch(db);
  lista.forEach(g => b.delete(doc(refGastos(), g.id)));
  await semEsperar(b.commit());
  return async () => { const d = writeBatch(db); lista.forEach(g => d.set(doc(refGastos(), g.id), semId(g))); await semEsperar(d.commit()); };
}

/** Troca um conjunto de lançamentos por outro (edição que recalcula parcelas). */
export async function substituirGastos(antigos: Gasto[], novos: NovoGasto[], criadoEm?: unknown) {
  const b = writeBatch(db);
  antigos.forEach(g => b.delete(doc(refGastos(), g.id)));
  novos.forEach(n => b.set(doc(refGastos()), { ...n, criadoEm: criadoEm ?? serverTimestamp(), atualizadoEm: serverTimestamp() }));
  await semEsperar(b.commit());
}

export async function atualizarGastos(lista: Gasto[], campos: Partial<SemId>) {
  const b = writeBatch(db);
  lista.forEach(g => b.update(doc(refGastos(), g.id), { ...campos, atualizadoEm: serverTimestamp() }));
  await semEsperar(b.commit());
}

export async function trocarFatura(g: Gasto, para: string, motivo: string) {
  await semEsperar(updateDoc(doc(refGastos(), g.id), {
    mesFatura: para,
    ajusteFatura: { de: g.mesFatura || '', para, motivo, quando: new Date().toISOString() },
    atualizadoEm: serverTimestamp()
  }));
}

export const salvarCategorias = (categorias: Categoria[]) => semEsperar(setDoc(refCasa(), { categorias }, { merge: true }));
export const salvarCartoes = (cartoes: Cartao[]) => semEsperar(setDoc(refCasa(), { cartoes }, { merge: true }));
/** Lembra (ou esquece, com nome vazio) o nome escolhido para um nome que chega no aviso do banco. */
export const salvarApelido = (chave: string, a: Apelido | null) =>
  semEsperar(updateDoc(refCasa(), { ['apelidos.' + chave]: a ?? deleteField() }));
