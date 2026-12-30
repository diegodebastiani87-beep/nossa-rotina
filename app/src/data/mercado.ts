import { collection, deleteField, doc, increment, updateDoc, type DocumentData, type UpdateData, type WriteBatch } from 'firebase/firestore';
import { db, refCasa, semEsperar } from './firebase';
import type { Junto } from './store';
import { campoUso, type ItemMercado, type Usos } from '../lib/mercado';

// Cada gravação mexe só no campo do item: os dois podem marcar ao mesmo tempo sem um apagar o que o outro fez.
type Campos = UpdateData<DocumentData>;
const gravar = (c: Campos) => semEsperar(updateDoc(refCasa(), c));
const semId = ({ id: _id, ...i }: ItemMercado) => i;

export function novoItem(i: Omit<ItemMercado, 'id' | 'ok' | 'ord'>, itens: ItemMercado[]) {
  const id = doc(collection(db, '_')).id; // só o sorteio do id; nada é gravado nessa coleção
  return { id, gravado: gravar({ ['mercado.' + id]: { ...i, ok: false, ord: Math.max(0, ...itens.map(x => x.ord)) + 1 } }) };
}
export const mudarItem = (id: string, c: Partial<Omit<ItemMercado, 'id'>>) => gravar(Object.fromEntries(Object.entries(c).map(([k, v]) => [`mercado.${id}.${k}`, v])));
export async function tirarItem(i: ItemMercado) {
  await gravar({ ['mercado.' + i.id]: deleteField() });
  return () => gravar({ ['mercado.' + i.id]: semId(i) });
}
/** ids na ordem nova; grava só quem mudou de lugar. */
export function ordenarItens(ids: string[], itens: ItemMercado[]) {
  const c: Campos = {};
  ids.forEach((id, k) => { const i = itens.find(x => x.id === id); if (i && i.ord !== k + 1) c[`mercado.${id}.ord`] = k + 1; });
  // quem está no carrinho fica depois, para uma volta à lista não furar a ordem
  itens.filter(i => !ids.includes(i.id)).forEach((i, k) => { const o = ids.length + k + 1; if (i.ord !== o) c[`mercado.${i.id}.ord`] = o; });
  return Object.keys(c).length ? gravar(c) : Promise.resolve();
}
/** Conclui a compra: tira os pegos e conta cada um como comprado. Entra sozinho ou no mesmo lote da despesa. */
export function prepararConclusao(itens: ItemMercado[], usos: Usos): Junto {
  const pegos = itens.filter(i => i.ok), f: Campos = {}, d: Campos = {};
  for (const i of pegos) {
    const u = 'mercadoUsos.' + campoUso(i.n), antes = usos[campoUso(i.n)];
    f['mercado.' + i.id] = deleteField(); d['mercado.' + i.id] = semId(i);
    f[u + '.n'] = i.n; f[u + '.c'] = increment(1);
    if (antes) d[u + '.c'] = increment(-1); else d[u] = deleteField();
  }
  const por = (c: Campos) => (b: WriteBatch) => { if (pegos.length) b.update(refCasa(), c); };
  return { faz: por(f), desfaz: por(d) };
}
