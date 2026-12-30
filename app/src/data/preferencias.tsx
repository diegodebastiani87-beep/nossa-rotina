import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Pessoa } from '../types';
import { usePessoaLogada } from './auth';

// Preferências deste aparelho (não vão para o Firestore). "quem" é sempre a pessoa da conta Google logada.
/** Valores começam ocultos a cada abertura; voltar ao app depois deste tempo conta como abrir de novo. */
const REOCULTAR = 5 * 60_000;

interface Prefs { quem: Pessoa; oculto: boolean; vez: number; alternarOculto: () => void }
const Ctx = createContext<Prefs | null>(null);
export const usePrefs = () => { const c = useContext(Ctx); if (!c) throw new Error('usePrefs fora do provider'); return c; };

export function PrefsProvider({ children }: { children: ReactNode }) {
  const quem = usePessoaLogada() ?? 'Diego';
  const [oculto, setOculto] = useState(true);
  const [vez, setVez] = useState(0); // muda quando tudo volta a se esconder, até o que foi aberto um a um
  useEffect(() => {
    let saiu = 0;
    const f = () => { if (document.visibilityState !== 'visible') saiu = Date.now(); else if (saiu && Date.now() - saiu > REOCULTAR) { setOculto(true); setVez(n => n + 1); } };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  const alternarOculto = () => setOculto(o => !o);
  return <Ctx.Provider value={{ quem, oculto, vez, alternarOculto }}>{children}</Ctx.Provider>;
}

export function saudacao(d: Date) {
  const h = d.getHours();
  return h < 5 ? 'Boa noite' : h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
}
