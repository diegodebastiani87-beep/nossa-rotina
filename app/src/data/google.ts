// Ligação com o Google Agenda. O app só pede a autorização; quem envia é o robô (avisos/google.mjs), a cada 5 minutos.
import { useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { CASA_ID, db, semEsperar } from './firebase';
import { useAuth } from './auth';

/** ID do cliente OAuth do projeto (público por natureza; o segredo fica só no robô). Vazio: a opção não aparece. */
export const CLIENTE_GOOGLE: string = '358498398037-1dlonpictarmse281s5v651coa06589m.apps.googleusercontent.com';
const ENDERECO = 'https://accounts.google.com/o/oauth2/v2/auth';
/** Só eventos, e só das agendas da própria pessoa. */
const PERMISSAO = 'https://www.googleapis.com/auth/calendar.events.owned';
const CHAVE = 'lar-em-dia:google';

export interface Conexao { estado: 'aguardando' | 'ligado' | 'erro' | 'desligando'; motivo?: 'codigo' | 'permissao' | 'caiu'; em?: string }
const ref = (uid: string) => doc(db, 'casas', CASA_ID, 'pessoas', uid, 'google', 'conexao');
const retorno = () => location.origin + location.pathname.replace(/index\.html$/, '');

/** undefined = carregando; null = nunca ligou. */
export function useConexaoGoogle() {
  const { estado } = useAuth();
  const uid = estado.fase === 'dentro' ? estado.user.uid : '';
  const [c, setC] = useState<Conexao | null>();
  useEffect(() => { if (uid && CLIENTE_GOOGLE) return onSnapshot(ref(uid), s => setC((s.data() as Conexao | undefined) ?? null), () => setC(null)); }, [uid]);
  return { uid, conexao: c };
}

export function conectarGoogle(email: string) {
  const state = crypto.randomUUID();
  localStorage.setItem(CHAVE, state);
  location.href = ENDERECO + '?' + new URLSearchParams({
    client_id: CLIENTE_GOOGLE, redirect_uri: retorno(), response_type: 'code', scope: PERMISSAO,
    access_type: 'offline', prompt: 'consent', state, ...(email ? { login_hint: email } : {})
  });
}
export const desligarGoogle = (uid: string) => semEsperar(setDoc(ref(uid), { estado: 'desligando', em: new Date().toISOString() }));

// Volta da tela do Google: tira o código do endereço antes de o app abrir e o entrega ao robô depois do login.
let volta: { codigo: string; erro: boolean } | null = null;
export function lerVoltaGoogle() {
  const q = new URLSearchParams(location.search);
  if (!q.has('state') || !(q.has('code') || q.has('error'))) return;
  const nosso = q.get('state') === localStorage.getItem(CHAVE);
  localStorage.removeItem(CHAVE);
  if (nosso) volta = { codigo: q.get('code') ?? '', erro: !q.get('code') };
  history.replaceState(null, '', location.pathname + (nosso ? '#ajustes?conta' : ''));
}
export function useVoltaGoogle(avisar: (msg: string) => void) {
  const { estado } = useAuth();
  const uid = estado.fase === 'dentro' ? estado.user.uid : '';
  useEffect(() => {
    if (!uid || !volta) return;
    const { codigo, erro } = volta; volta = null;
    if (erro) { avisar('O Google Agenda não foi ligado: faltou permitir o acesso.'); return; }
    void semEsperar(setDoc(ref(uid), { estado: 'aguardando', codigo, retorno: retorno(), em: new Date().toISOString() }));
  }, [uid, avisar]);
}
