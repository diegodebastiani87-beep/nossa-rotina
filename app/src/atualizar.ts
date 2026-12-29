import { registerSW } from 'virtual:pwa-register';

/** Recarregar agora atrapalharia? (lançamento aberto, janela aberta, campo em edição ou login em andamento) */
function emUso() {
  const a = document.activeElement;
  return location.hash.startsWith('#lancar')
    || !!document.querySelector('[role=dialog], .entrar button:disabled, .reentrar button:disabled')
    || (!!a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}

/**
 * PWA: guarda o app para abrir sem internet e se atualiza sozinho.
 * A versão nova baixa por trás e só entra quando a pessoa sai do app (tela em segundo plano) ou o fecha.
 * Antes o app recarregava na hora, no meio do uso, e apagava o lançamento que estava na tela.
 */
export function manterAtualizado() {
  let pronta = false;
  const tentar = () => { if (pronta && document.visibilityState === 'hidden' && !emUso()) void atualizar(); };
  const atualizar = registerSW({ immediate: true, onNeedRefresh: () => { pronta = true; tentar(); } });
  document.addEventListener('visibilitychange', tentar);
}
