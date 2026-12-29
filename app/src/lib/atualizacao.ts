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

export const PAUSA = 20_000;

/** A versão nova pode entrar agora sem atrapalhar? Na abertura e em segundo plano, na hora; em uso, só numa pausa. */
export function podeTrocar(s: Situacao): boolean {
  if (s.emUso) return false;
  if (!s.visivel) return true;
  return !s.digitou && (s.parado === null || s.parado >= PAUSA);
}
