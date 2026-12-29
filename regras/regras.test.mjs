// Testa firestore.rules em um banco simulado (projeto "demo-", nunca fala com o banco real). Como rodar: LEIA-ME.md
import { after, before, beforeEach, test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// MODULOS = pasta node_modules que tem firebase e @firebase/rules-unit-testing
const req = process.env.MODULOS ? createRequire(pathToFileURL(process.env.MODULOS + '/x.js')) : createRequire(import.meta.url);
const { initializeTestEnvironment, assertFails: nega, assertSucceeds: deixa } = req('@firebase/rules-unit-testing');
const { doc, collection, collectionGroup, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, query, orderBy, where, serverTimestamp, deleteField } = req('firebase/firestore');

const CASA = 'casas/casa-teste';
const google = (email, mais = {}) => ({ email, email_verified: true, firebase: { sign_in_provider: 'google.com' }, ...mais });
let env, diego, eliane, estranho, semLogin;

before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-lar-em-dia', firestore: { host: '127.0.0.1', port: 8085, rules: readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8') } });
  diego = env.authenticatedContext('uid-d', google('D.Teste@exemplo.com')).firestore(); // maiúsculas de propósito
  eliane = env.authenticatedContext('uid-e', google('e.teste@exemplo.com')).firestore();
  estranho = env.authenticatedContext('uid-x', google('x@exemplo.com')).firestore();
  semLogin = env.unauthenticatedContext().firestore();
});
after(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, CASA), { membros: { 'd.teste@exemplo.com': 'Diego', 'e.teste@exemplo.com': 'Eliane' }, categorias: [], cartoes: [], familia: ['A'] });
    await setDoc(doc(db, CASA, 'gastos/g1'), { usuario: 'Diego', data: '2026-12-01', valor: 10, descricao: 'x' });
    await setDoc(doc(db, CASA, 'compromissos/c1'), { titulo: 'x', data: '2026-12-30', status: 'ativo' });
    await setDoc(doc(db, CASA, 'envios/e1'), { em: 'x' });
    await setDoc(doc(db, CASA, 'dispositivos/a1'), { token: 't', pessoa: 'Diego' });
    await setDoc(doc(db, CASA, 'pessoas/uid-d/tarefas/t1'), { titulo: 'consulta' });
    await setDoc(doc(db, 'casas/outra'), { membros: { 'x@exemplo.com': 'Diego' } });
    await setDoc(doc(db, 'casas/sem-membros'), { categorias: [] });
  });
});

test('sem login (como o app antigo): não lê nem grava nada', async () => {
  for (const c of ['', '/gastos/g1', '/compromissos/c1', '/pessoas/uid-d/tarefas/t1', '/dispositivos/a1']) await nega(getDoc(doc(semLogin, CASA + c)));
  await nega(getDocs(collection(semLogin, CASA, 'gastos')));
  await nega(setDoc(doc(semLogin, CASA, 'gastos/novo'), { valor: 1 }));
  await nega(deleteDoc(doc(semLogin, CASA, 'gastos/g1')));
});

test('outra conta Google: não lê, não grava e não consegue entrar na casa', async () => {
  await nega(getDoc(doc(estranho, CASA)));
  await nega(getDocs(collection(estranho, CASA, 'gastos')));
  await nega(setDoc(doc(estranho, CASA, 'gastos/novo'), { valor: 1 }));
  await nega(setDoc(doc(estranho, CASA), { membros: { 'x@exemplo.com': 'Eliane' } }, { merge: true }));
  await nega(setDoc(doc(estranho, CASA, 'pessoas/uid-x/tarefas/t'), { titulo: 'x' }));
  await nega(getDocs(collection(estranho, 'casas')));
  await nega(setDoc(doc(estranho, 'casas/nova'), { membros: { 'x@exemplo.com': 'Diego' } }));
});

test('mesmo e-mail sem ser pelo Google ou sem verificação: negado', async () => {
  const senha = env.authenticatedContext('uid-1', google('d.teste@exemplo.com', { firebase: { sign_in_provider: 'password' } })).firestore();
  const naoVerif = env.authenticatedContext('uid-2', google('d.teste@exemplo.com', { email_verified: false })).firestore();
  for (const db of [senha, naoVerif]) { await nega(getDoc(doc(db, CASA))); await nega(getDocs(collection(db, CASA, 'gastos'))); }
});

test('casa sem lista de membros fica fechada', async () => {
  await nega(getDoc(doc(diego, 'casas/sem-membros')));
  await nega(getDocs(collection(diego, 'casas/sem-membros/gastos')));
});

test('os dois membros usam tudo o que o app faz hoje', async () => {
  for (const [db, nome] of [[diego, 'Diego'], [eliane, 'Eliane']]) {
    await deixa(getDoc(doc(db, CASA)));
    await deixa(setDoc(doc(db, CASA), { categorias: [{ nome: 'A' }] }, { merge: true }));
    await deixa(setDoc(doc(db, CASA), { familia: ['A', 'B'] }, { merge: true }));
    await deixa(updateDoc(doc(db, CASA), { 'apelidos.zp': { nome: 'S', original: 'ZP' } }));
    await deixa(updateDoc(doc(db, CASA), { 'apelidos.zp': deleteField() }));
    await deixa(getDocs(query(collection(db, CASA, 'gastos'), orderBy('data', 'desc'))));
    const b = writeBatch(db); // compra parcelada: 24 lançamentos num lote
    for (let i = 0; i < 24; i++) b.set(doc(db, CASA, `gastos/${nome}-${i}`), { usuario: nome, valor: 5, data: '2026-12-29', criadoEm: serverTimestamp() });
    await deixa(b.commit());
    await deixa(updateDoc(doc(db, CASA, `gastos/${nome}-0`), { mesFatura: '2027-01', atualizadoEm: serverTimestamp() }));
    await deixa(deleteDoc(doc(db, CASA, `gastos/${nome}-0`)));
    await deixa(getDocs(collection(db, CASA, 'compromissos')));
    await deixa(setDoc(doc(db, CASA, `compromissos/${nome}`), { titulo: 'x', status: 'ativo' }));
    await deixa(updateDoc(doc(db, CASA, `compromissos/${nome}`), { status: 'feito' }));
    await deixa(deleteDoc(doc(db, CASA, `compromissos/${nome}`)));
    await deixa(getDoc(doc(db, CASA, 'leituras/dia-2026-12-29')));
    await deixa(setDoc(doc(db, CASA, 'leituras/dia-2026-12-29'), { [nome]: 'agora' }, { merge: true }));
    await deixa(setDoc(doc(db, CASA, `dispositivos/${nome}`), { token: 't', pessoa: nome, aparelho: 'x', atualizadoEm: 'x' }));
    await deixa(setDoc(doc(db, CASA, `dispositivos/${nome}`), { token: 't2', pessoa: nome, aparelho: 'x', atualizadoEm: 'y' }));
  }
});

test('telas novas da casa: tarefas, cuidados e registros', async () => {
  for (const c of ['tarefas', 'cuidados', 'registros']) {
    await deixa(setDoc(doc(diego, CASA, c, 'n1'), { nome: 'x' }));
    await deixa(getDocs(collection(eliane, CASA, c)));
    await nega(getDocs(collection(estranho, CASA, c)));
  }
});

test('particular: só a própria pessoa, nos dois sentidos', async () => {
  for (const c of ['tarefas', 'compromissos', 'cuidados', 'registros', 'gastos', 'detalhes']) {
    await deixa(setDoc(doc(diego, CASA, 'pessoas/uid-d', c, 'p'), { x: 1 }));
    await deixa(getDocs(collection(diego, CASA, 'pessoas/uid-d', c)));
    await nega(getDoc(doc(eliane, CASA, 'pessoas/uid-d', c, 'p')));
    await nega(getDocs(collection(eliane, CASA, 'pessoas/uid-d', c)));
    await nega(setDoc(doc(eliane, CASA, 'pessoas/uid-d', c, 'p'), { x: 2 }));
    await nega(deleteDoc(doc(eliane, CASA, 'pessoas/uid-d', c, 'p')));
    await deixa(setDoc(doc(eliane, CASA, 'pessoas/uid-e', c, 'p'), { x: 1 }));
    await nega(getDoc(doc(diego, CASA, 'pessoas/uid-e', c, 'p')));
    // busca geral por nome de coleção também não pode vazar
    await nega(getDocs(collectionGroup(eliane, c)));
  }
  await nega(getDocs(collection(eliane, CASA, 'pessoas')));
});

test('um lote com algo particular do outro é recusado inteiro', async () => {
  const b = writeBatch(eliane);
  b.set(doc(eliane, CASA, 'gastos/lote'), { valor: 1 });
  b.set(doc(eliane, CASA, 'pessoas/uid-d/detalhes/lote'), { x: 1 });
  await nega(b.commit());
  const s = await getDoc(doc(eliane, CASA, 'gastos/lote'));
  if (s.exists()) throw new Error('gravou parte do lote');
});

test('ninguém muda a lista de membros nem apaga a casa pelo app', async () => {
  await nega(updateDoc(doc(diego, CASA), { membros: { 'd.teste@exemplo.com': 'Diego' } }));
  await nega(setDoc(doc(eliane, CASA), { membros: { 'x@exemplo.com': 'Diego' } }, { merge: true }));
  await nega(updateDoc(doc(diego, CASA), { membros: deleteField() }));
  await nega(setDoc(doc(diego, CASA), { categorias: [] }));
  await nega(deleteDoc(doc(diego, CASA)));
});

test('avisos: registra só no próprio nome, não lê aparelhos nem os registros do robô', async () => {
  await nega(setDoc(doc(eliane, CASA, 'dispositivos/falso'), { token: 't', pessoa: 'Diego' }));
  await nega(getDocs(collection(diego, CASA, 'dispositivos')));
  await nega(getDoc(doc(diego, CASA, 'envios/e1')));
  await nega(setDoc(doc(diego, CASA, 'envios/e2'), { em: 'x' }));
});

test('casa de outra família e caminhos desconhecidos ficam fechados', async () => {
  await nega(getDoc(doc(diego, 'casas/outra')));
  await nega(getDocs(collection(diego, 'casas/outra/gastos')));
  await nega(setDoc(doc(diego, CASA, 'qualquer/x'), { a: 1 }));
  await nega(setDoc(doc(diego, 'solto/x'), { a: 1 }));
});
