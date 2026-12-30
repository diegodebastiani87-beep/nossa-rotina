import { registerSW } from 'virtual:pwa-register';
import { buscarVersao, podeTrocar } from './lib/atualizacao';

/** Recarregar agora atrapalharia? (lançamento aberto, janela aberta, campo em edição ou login em andamento) */
export function emUso() {
  const a = document.activeElement;
  return location.hash.startsWith('#lancar')
    || !!document.querySelector('[role=dialog]:not([data-livre]), .entrar button:disabled, .reentrar button:disabled')
    || (!!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}

const PROCURAR = 60_000;
const RECARREGOU = 'lar-em-dia:recarregou';

/** Recarrega para entrar na versão nova; no máximo uma vez por minuto, para nunca ficar recarregando sem parar. */
function recarregar() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RECARREGOU) ?? 0) < 60_000) return false;
    sessionStorage.setItem(RECARREGOU, String(Date.now()));
  } catch { return false; }
  location.reload();
  return true;
}

let agora: () => Promise<boolean> = async () => { location.reload(); return true; };
/** Pedido da pessoa (puxar a tela): busca a versão nova e recarrega. false = não deu, e nada mudou na tela. */
export const atualizarAgora = () => agora();

/**
 * PWA: guarda o app para abrir sem internet e se atualiza sozinho, sem ninguém precisar fechar ou reinstalar.
 * Procura versão nova ao abrir, ao voltar para o app, quando a internet volta e a cada minuto com o app na tela.
 * A troca é na hora se a pessoa ainda não tocou em nada ou saiu do app; se está usando, espera uma pausa (lib/atualizacao.ts),
 * para nunca apagar um lançamento no meio.
 */
export function manterAtualizado() {
  let pronta = false, trocando = false, digitou = false, toque: number | null = null;
  let registro: ServiceWorkerRegistration | undefined;
  const visivel = () => document.visibilityState === 'visible';

  const tentar = () => {
    if (!pronta || trocando || !podeTrocar({ visivel: visivel(), emUso: emUso(), digitou, parado: toque === null ? null : Date.now() - toque })) return;
    trocando = true;
    void atualizar();
    // A página aberta pela primeira vez neste navegador (ou recarregada com Ctrl+F5) não é avisada da troca: recarrega por conta própria.
    setTimeout(() => { if (emUso() || !recarregar()) trocando = false; }, 4000);
  };
  const procurar = () => { if (navigator.onLine !== false) registro?.update().catch(() => { /* sem conexão: tenta na próxima */ }); };

  const atualizar = registerSW({
    immediate: true,
    onNeedRefresh: () => { pronta = true; tentar(); },
    onRegisteredSW: (_url, r) => {
      registro = r;
      // com duas abas abertas ou depois de um Ctrl+F5, a versão nova pode entrar direto, sem passar por onNeedRefresh
      r?.addEventListener('updatefound', () => {
        const n = r.installing;
        if (!r.active || !n) return; // primeira instalação: esta página já é a atual
        n.addEventListener('statechange', () => { if (n.state === 'installed' || n.state === 'activated') { pronta = true; tentar(); } });
      });
    }
  });

  agora = async () => {
    if (navigator.onLine === false) return false;
    trocando = true; // a troca automática não entra no meio
    const r = registro ? await buscarVersao(registro) : 'igual';
    if (r === 'falhou') { trocando = false; return false; }
    if (r === 'nova') { void atualizar(); setTimeout(() => location.reload(), 4000); } // a troca já recarrega; o prazo é só garantia
    else location.reload();
    return true;
  };

  for (const e of ['pointerdown', 'keydown', 'wheel', 'touchmove']) window.addEventListener(e, () => { toque = Date.now(); }, { passive: true, capture: true });
  window.addEventListener('input', () => { digitou = true; }, true);
  window.addEventListener('hashchange', () => { digitou = false; });
  window.addEventListener('online', procurar);
  document.addEventListener('visibilitychange', () => {
    if (visivel()) { toque = null; procurar(); }
    tentar();
  });
  setInterval(() => { if (visivel()) procurar(); }, PROCURAR);
  setInterval(tentar, 1000);
}
