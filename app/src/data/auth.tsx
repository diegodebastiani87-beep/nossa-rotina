import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut, type User } from 'firebase/auth';
import { getDoc, getDocFromServer, onSnapshot, setDoc } from 'firebase/firestore';
import { app, refCasa } from './firebase';
import type { Pessoa } from '../types';
import { decidirEstado, normal, type Estado as EstadoLogin, type Sessao } from '../lib/sessao';

/**
 * Login com Google.
 * Quem pode usar fica no documento da casa, no campo "membros" ({ email: 'Diego' | 'Eliane' }), e não no código
 * (o código é público no GitHub). No primeiro acesso cada um diz quem é; depois que os dois entraram,
 * qualquer outra conta Google vê "conta não autorizada". As regras do Firestore passam a exigir isso na troca final.
 */
export const auth = getAuth(app);
auth.languageCode = 'pt';

type Estado = EstadoLogin<User>;

interface Auth { estado: Estado; entrar: () => Promise<void>; sair: () => Promise<void>; sou: (p: Pessoa) => Promise<void>; erro?: string }
const Ctx = createContext<Auth | null>(null);
export const useAuth = () => { const c = useContext(Ctx); if (!c) throw new Error('useAuth fora do provider'); return c; };
/** Pessoa da conta logada (só dentro do app). */
export const usePessoaLogada = () => { const { estado } = useAuth(); return estado.fase === 'dentro' ? estado.pessoa : null; };

// Sessão lembrada no aparelho: abre o app direto (sem esperar o login e a lista de membros);
// a confirmação acontece por trás. Se o Firebase disser "sem conta" sem ninguém ter tocado em Sair, o app continua
// aberto e só mostra um aviso para entrar de novo (ver decidirEstado em lib/sessao.ts).
const CHAVE_SESSAO = 'lar-em-dia:sessao';
function lerSessao(): Sessao | null { try { return JSON.parse(localStorage.getItem(CHAVE_SESSAO) ?? 'null'); } catch { return null; } }
function gravarSessao(s: Sessao | null) { try { if (s) localStorage.setItem(CHAVE_SESSAO, JSON.stringify(s)); else localStorage.removeItem(CHAVE_SESSAO); } catch { /* sem armazenamento */ } }

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [membros, setMembros] = useState<Record<string, Pessoa> | null | undefined>(undefined);
  const [erro, setErro] = useState<string>();
  const [recusada, setRecusada] = useState(false); // o banco não deixou esta conta ler a casa (regras fechadas)
  const [tentativa, setTentativa] = useState(0);
  const [sessao, setSessao] = useState(lerSessao);

  useEffect(() => onAuthStateChanged(auth, u => { setUser(u); setRecusada(false); if (!u) { setMembros(undefined); setSessao(lerSessao()); } }), []);
  useEffect(() => {
    if (!user && !(user === null && sessao)) return;
    return onSnapshot(refCasa(), s => setMembros((s.data()?.membros as Record<string, Pessoa> | undefined) ?? null),
      e => {
        // sem conta e o banco recusou a leitura (regras fechadas): aí só entrando de novo
        if (!user) { setSessao(null); return; }
        if (e.code === 'permission-denied') setRecusada(true); else setErro(e.message);
        setMembros(null);
      });
  }, [user, sessao, tentativa]);
  // acesso recusado pode ser passageiro (regras em troca): tenta de novo sozinho, sem precisar reabrir o app
  useEffect(() => {
    if (!recusada) return;
    const t = setInterval(() => { getDocFromServer(refCasa()).then(() => { setRecusada(false); setTentativa(n => n + 1); }, () => { /* continua sem acesso */ }); }, 15_000);
    return () => clearInterval(t);
  }, [recusada]);

  // (só no computador de desenvolvimento: ver as telas sem login, para conferir o layout; não existe no app publicado)
  const devSemLogin = import.meta.env.DEV && !!sessao && localStorage.getItem('lar-em-dia:dev-sem-login') === '1';
  const estado: Estado = devSemLogin ? { fase: 'dentro', user: user ?? (sessao as unknown as User), pessoa: sessao!.pessoa } : user && recusada ? { fase: 'negado', user } : decidirEstado(user, membros, sessao);

  const dentro = estado.fase === 'dentro' && user ? { uid: user.uid, email: user.email ?? '', photoURL: user.photoURL, displayName: user.displayName, pessoa: estado.pessoa } : null;
  const chaveSessao = dentro ? JSON.stringify(dentro) : estado.fase === 'fora' ? 'fora' : '';
  useEffect(() => {
    if (devSemLogin) return;
    if (chaveSessao === 'fora') gravarSessao(null);
    else if (chaveSessao) gravarSessao(JSON.parse(chaveSessao) as Sessao);
    else if (user && membros !== undefined) gravarSessao(null); // conta sem acesso
  }, [chaveSessao, user, membros, devSemLogin]);

  const entrar = async () => {
    setErro(undefined);
    const prov = new GoogleAuthProvider();
    prov.setCustomParameters({ prompt: 'select_account' });
    try { await signInWithPopup(auth, prov); }
    catch (e) {
      const code = (e as { code?: string }).code;
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, prov);
      else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setErro(traduzir(code, (e as Error).message));
    }
  };
  const sair = async () => { gravarSessao(null); setSessao(null); await signOut(auth); };
  const sou = async (p: Pessoa) => {
    if (!user?.email) return;
    // confere de novo no servidor para os dois não escolherem a mesma pessoa ao mesmo tempo
    const atual = ((await getDoc(refCasa())).data()?.membros ?? {}) as Record<string, Pessoa>;
    if (Object.values(atual).includes(p)) { setErro(`${p} já está ligado a outra conta.`); return; }
    await setDoc(refCasa(), { membros: { [normal(user.email)]: p } }, { merge: true });
  };

  return <Ctx.Provider value={{ estado, entrar, sair, sou, erro }}>{children}</Ctx.Provider>;
}

function traduzir(code: string | undefined, msg: string) {
  switch (code) {
    case 'auth/operation-not-allowed': return 'O login com Google ainda não está ativado no Firebase (Authentication → Método de login → Google).';
    case 'auth/unauthorized-domain': return 'Este endereço ainda não está autorizado no Firebase (Authentication → Configurações → Domínios autorizados).';
    case 'auth/network-request-failed': return 'Sem conexão com a internet. Tente de novo.';
    default: return 'Não foi possível entrar: ' + msg;
  }
}
