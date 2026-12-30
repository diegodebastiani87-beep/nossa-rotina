import { useState } from 'react';

const CHAVE = 'lar-inicio-abertos';
const ler = (): string[] => { try { const l: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l.filter((x): x is string => typeof x === 'string') : []; } catch { return []; } };

/** Parte do Início que abre e fecha; começa fechada e o aparelho lembra a escolha. */
export function useDobra(id: string): [boolean, () => void] {
  const [aberta, setAberta] = useState(() => ler().includes(id));
  return [aberta, () => {
    const n = !aberta; setAberta(n);
    try { localStorage.setItem(CHAVE, JSON.stringify([...ler().filter(x => x !== id), ...(n ? [id] : [])])); } catch { /* vale só enquanto o app está aberto */ }
  }];
}
