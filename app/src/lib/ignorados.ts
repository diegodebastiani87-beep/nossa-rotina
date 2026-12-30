// Pedidos da abertura que a pessoa dispensou ou desligou nos Ajustes: o app não insiste neles neste aparelho.
const CHAVE = 'lar-em-dia:abertura';
export const lerIgnorados = (): string[] => { try { const l: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export const ignorar = (id: string) => { try { localStorage.setItem(CHAVE, JSON.stringify([...new Set([...lerIgnorados(), id])])); } catch { /* sem armazenamento */ } };
