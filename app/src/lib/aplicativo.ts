import type { Pessoa } from '../types';

// Versão do aplicativo Android (APK). O conteúdo do app se atualiza sozinho; só mudança em android/ exige instalar de novo.
// Para pedir a instalação na abertura do app:
//   1. o aplicativo abre em …/v2/?apk=N, com o número da versão dele (Site.java)
//   2. depois que o APK novo estiver publicado, APK_NECESSARIO passa a ser esse N. 0 = nada a pedir.
// É por pessoa: quem testa primeiro recebe o pedido antes.
export const APK_NECESSARIO: Record<Pessoa, number> = { Diego: 8, Eliane: 8 };
export const LINK_APK = 'https://diegodebastiani87-beep.github.io/nossa-rotina/apk/lar-em-dia.apk';
const APP = 'lar-em-dia:no-app', VERSAO = 'lar-em-dia:versao-apk';

/** Só pede a quem está dentro do aplicativo instalado; aplicativo que não informa a versão é anterior a este controle. */
export const precisaInstalar = (necessario: number, noApp: boolean, versao: number | null) => necessario > 0 && noApp && (versao ?? 0) < necessario;

/** Chamado uma vez, antes de desenhar a tela: anota se abriu pelo aplicativo e a versão, e limpa o endereço. */
export function lerVersaoApk() {
  try {
    const q = new URLSearchParams(location.search), v = q.get('apk');
    if (document.referrer.startsWith('android-app://br.laremdia.app')) sessionStorage.setItem(APP, '1');
    if (v && /^\d{1,6}$/.test(v)) {
      sessionStorage.setItem(APP, '1'); localStorage.setItem(VERSAO, v);
      q.delete('apk'); const r = q.toString();
      history.replaceState(null, '', location.pathname + (r ? '?' + r : '') + location.hash);
    }
  } catch { /* sem armazenamento */ }
}
export function apkAntigo(quem: Pessoa) {
  try { const v = localStorage.getItem(VERSAO); return precisaInstalar(APK_NECESSARIO[quem], sessionStorage.getItem(APP) === '1', v === null ? null : Number(v)); } catch { return false; }
}
