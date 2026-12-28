import type { Pessoa } from '../types';

export type Sessao = { uid: string; email: string; photoURL: string | null; displayName: string | null; pessoa: Pessoa };
type Conta = { uid: string; email: string | null };

export type Estado<U> =
  | { fase: 'carregando' }
  | { fase: 'fora' }
  | { fase: 'escolher'; user: U; livres: Pessoa[] }
  | { fase: 'negado'; user: U }
  /** reentrar: o Firebase perdeu a conta neste aparelho sem a pessoa ter pedido para sair; o app segue aberto e só avisa */
  | { fase: 'dentro'; user: U; pessoa: Pessoa; reentrar?: boolean };

export const normal = (e?: string | null) => (e ?? '').trim().toLowerCase();

/**
 * Decide a tela a partir do login.
 * user: undefined = o Firebase ainda não respondeu; null = respondeu "sem conta".
 * membros: undefined = ainda não carregou; null = não existe ou deu erro.
 * sessao: última conta que entrou neste aparelho; é apagada quando a pessoa toca em Sair.
 */
export function decidirEstado<U extends Conta>(user: U | null | undefined, membros: Record<string, Pessoa> | null | undefined, sessao: Sessao | null): Estado<U> {
  // enquanto o Firebase confirma: usa a sessão lembrada (mesma conta)
  if (sessao && (user === undefined || (user && membros === undefined && user.uid === sessao.uid)))
    return { fase: 'dentro', user: user ?? (sessao as unknown as U), pessoa: sessao.pessoa };
  if (user === undefined) return { fase: 'carregando' };
  if (user === null) {
    // "sem conta", mas ninguém pediu para sair: costuma ser falha passageira. Continua dentro, a não ser que a conta tenha perdido o acesso.
    const perdeuAcesso = !!sessao && !!membros && Object.keys(membros).length > 0 && !membros[normal(sessao.email)];
    return sessao && !perdeuAcesso ? { fase: 'dentro', user: sessao as unknown as U, pessoa: sessao.pessoa, reentrar: true } : { fase: 'fora' };
  }
  if (membros === undefined) return { fase: 'carregando' };
  const m = membros ?? {};
  const pessoa = m[normal(user.email)];
  if (pessoa) return { fase: 'dentro', user, pessoa };
  const usadas = new Set(Object.values(m));
  const livres = (['Diego', 'Eliane'] as Pessoa[]).filter(p => !usadas.has(p));
  return livres.length ? { fase: 'escolher', user, livres } : { fase: 'negado', user };
}

// ===== lançamento aberto pela notificação (ou widget) e ainda não salvo =====
// Fica guardado até salvar ou sair da tela: se o app recomeçar no meio (login, recarga), o Novo gasto volta preenchido.
const CHAVE_PENDENTE = 'lar-em-dia:lancar-pendente';
const VALIDADE = 30 * 60_000;

export function guardarPendente(hash: string, agora = Date.now()) {
  try { sessionStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ hash, em: agora })); } catch { /* sem armazenamento */ }
}
export function lerPendente(agora = Date.now()): string | null {
  try {
    const p = JSON.parse(sessionStorage.getItem(CHAVE_PENDENTE) ?? 'null') as { hash: string; em: number } | null;
    return p && agora - p.em < VALIDADE ? p.hash : null;
  } catch { return null; }
}
export function esquecerPendente() { try { sessionStorage.removeItem(CHAVE_PENDENTE); } catch { /* sem armazenamento */ } }
