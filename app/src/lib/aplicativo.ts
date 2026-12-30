import type { Pessoa } from '../types';

// Versão do aplicativo Android (APK). O conteúdo do app se atualiza sozinho; só mudança em android/ exige instalar de novo.
// Para pedir a instalação na abertura do app:
//   1. o aplicativo abre em …/v2/?apk=N, com o número da versão dele (Site.java)
//   2. depois que o APK novo estiver publicado, APK_NECESSARIO passa a ser esse N. 0 = nada a pedir.
// É por pessoa: quem testa primeiro recebe o pedido antes.
export const APK_NECESSARIO: Record<Pessoa, number> = { Diego: 11, Eliane: 10 };
export const LINK_APK = 'https://diegodebastiani87-beep.github.io/nossa-rotina/apk/lar-em-dia.apk';
/** Primeira versão do aplicativo com o widget "Mercado e dia" (conferir o número quando o APK for publicado). */
export const APK_WIDGET = 9;
const LIGAR = 'lar-em-dia:ligar-widget';
const APP = 'lar-em-dia:no-app', VERSAO = 'lar-em-dia:versao-apk';

/** Só pede a quem está dentro do aplicativo instalado; aplicativo que não informa a versão é anterior a este controle. */
export const precisaInstalar = (necessario: number, noApp: boolean, versao: number | null) => necessario > 0 && noApp && (versao ?? 0) < necessario;

/** Chamado uma vez, antes de desenhar a tela: anota se abriu pelo aplicativo e a versão, e limpa o endereço. */
export function lerVersaoApk() {
  try {
    const q = new URLSearchParams(location.search), v = q.get('apk');
    if (document.referrer.startsWith('android-app://br.laremdia.app')) sessionStorage.setItem(APP, '1');
    if (q.get('w') === '1') { // o widget está na tela e ainda sem login (Site.java)
      sessionStorage.setItem(LIGAR, '1');
      q.delete('w'); const r = q.toString();
      history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash);
    }
    if (v && /^\d{1,6}$/.test(v)) {
      sessionStorage.setItem(APP, '1'); localStorage.setItem(VERSAO, v);
      q.delete('apk'); const r = q.toString();
      history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash);
    }
  } catch { /* sem armazenamento */ }
}
/** Versão das telas (vite.config.ts) e, dentro do aplicativo instalado, o número do APK. */
export const VERSAO_APP: string = import.meta.env.VITE_VERSAO ?? 'teste';
export function versaoApk() { try { return sessionStorage.getItem(APP) === '1' ? localStorage.getItem(VERSAO) : null; } catch { return null; } }
export function temWidget() { try { return sessionStorage.getItem(APP) === '1' && Number(localStorage.getItem(VERSAO)) >= APK_WIDGET; } catch { return false; } }
/** Entrega o login ao aplicativo, e só a ele (package fixo), para o widget ler a lista (LigarWidget.java). */
export const enderecoWidget = (token: string, quem: Pessoa) => `intent://widget#Intent;scheme=laremdia;package=br.laremdia.app;S.t=${encodeURIComponent(token)};S.q=${quem};end`;
/** Liga o widget sozinho no primeiro toque da pessoa (o Chrome só abre o aplicativo a partir de um toque). Devolve como parar. */
export function ligarWidgetSozinho(login: () => string | undefined, quem: Pessoa, abrir = (u: string) => { location.href = u; }) {
  try { if (sessionStorage.getItem(LIGAR) !== '1') return () => { /* nada a ligar */ }; } catch { return () => { /* sem armazenamento */ }; }
  const f = () => { const t = login(); if (!t) return; parar(); sessionStorage.removeItem(LIGAR); abrir(enderecoWidget(t, quem)); };
  const parar = () => window.removeEventListener('click', f, { capture: true });
  window.addEventListener('click', f, { capture: true });
  return parar;
}
export function apkAntigo(quem: Pessoa) {
  try { const v = localStorage.getItem(VERSAO); return precisaInstalar(APK_NECESSARIO[quem], sessionStorage.getItem(APP) === '1', v === null ? null : Number(v)); } catch { return false; }
}
