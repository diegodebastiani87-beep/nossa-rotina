export interface Situacao {
  /** o app está na tela (não em segundo plano) */
  visivel: boolean;
  /** lançamento ou janela aberta, campo em edição ou login em andamento */
  emUso: boolean;
  /** algo foi digitado nesta tela e pode não estar salvo */
  digitou: boolean;
  /** ms desde o último toque; null = ainda não tocou desde que abriu ou voltou ao app */
  parado: number | null;
}

/** O que a busca de versão usa do service worker (o resto não interessa, e assim dá para testar). */
export interface Registro { update(): Promise<unknown>; installing: { state: string; addEventListener(t: 'statechange', f: () => void): void } | null; waiting: unknown }
const ate = <T,>(p: Promise<T>, ms: number, senao: T) => Promise.race([p, new Promise<T>(r => setTimeout(() => r(senao), ms))]);

/** Procura versão nova e espera baixar. 'falhou' = não conseguiu falar com o site. */
export async function buscarVersao(r: Registro, prazoBusca = 8000, prazoBaixar = 20_000): Promise<'nova' | 'igual' | 'falhou'> {
  const achou = await ate(r.update().then(() => true, () => false), prazoBusca, false);
  const n = r.installing;
  if (n) await ate(new Promise<void>(ok => { const v = () => { if (n.state !== 'installing') ok(); }; n.addEventListener('statechange', v); v(); }), prazoBaixar, undefined);
  return r.waiting ? 'nova' : achou ? 'igual' : 'falhou';
}

export const PAUSA = 20_000;

/** A versão nova pode entrar agora sem atrapalhar? Na abertura e em segundo plano, na hora; em uso, só numa pausa. */
export function podeTrocar(s: Situacao): boolean {
  if (s.emUso) return false;
  if (!s.visivel) return true;
  return !s.digitou && (s.parado === null || s.parado >= PAUSA);
}
