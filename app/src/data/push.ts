// Liga os avisos da agenda neste aparelho: pede permissão, pega o "endereço" do aparelho no Firebase Cloud Messaging
// e guarda em casas/{casa}/dispositivos para o robô (avisos/enviar.mjs) saber para quem mandar.
import { deleteToken, getMessaging, getToken, isSupported } from 'firebase/messaging';
import { doc, setDoc } from 'firebase/firestore';
import { app, CASA_ID, db } from './firebase';

/** Chave pública "Web Push" do projeto (Firebase → Configurações → Cloud Messaging). Pública por natureza. */
export const VAPID = 'BO9282YAqqvV7MJqibN0fBsXiF1LE0oBMICC2BA16NIRubL_GaQqwhMvH70tuv6CdAdL6FP49sU0-HigvHy4Sik';

export type EstadoAvisos = 'sem-suporte' | 'nao-configurado' | 'bloqueado' | 'desligado' | 'ligado';

export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported().catch(() => false))) return 'sem-suporte';
  if (!VAPID) return 'nao-configurado';
  if (Notification.permission === 'denied') return 'bloqueado';
  return Notification.permission === 'granted' && localStorage.getItem('lar-em-dia:avisos') ? 'ligado' : 'desligado';
}

async function idDe(token: string) {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Registra (ou renova) este aparelho para a pessoa. */
export async function ligarAvisos(pessoa: string): Promise<void> {
  if (!VAPID) throw new Error('avisos ainda não configurados');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('permissão de notificação negada');
  const reg = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app), { vapidKey: VAPID, serviceWorkerRegistration: reg });
  if (!token) throw new Error('não foi possível registrar o aparelho');
  await setDoc(doc(db, 'casas', CASA_ID, 'dispositivos', await idDe(token)), {
    token, pessoa, aparelho: navigator.userAgent.slice(0, 160), atualizadoEm: new Date().toISOString()
  });
  try { localStorage.setItem('lar-em-dia:avisos', '1'); } catch { /* sem armazenamento */ }
}

/** Cancela o endereço deste aparelho no Firebase; o robô tira o registro da lista no envio seguinte (avisos/enviar.mjs). */
export async function desligarAvisos(): Promise<void> {
  const m = getMessaging(app);
  await getToken(m, { vapidKey: VAPID, serviceWorkerRegistration: await navigator.serviceWorker.ready }); // diz ao Firebase qual registro cancelar
  await deleteToken(m);
  localStorage.removeItem('lar-em-dia:avisos');
}

/** Ao abrir o app: se os avisos já estão ligados, renova o registro (o endereço do aparelho muda de tempos em tempos). */
export async function renovarAvisos(pessoa: string) {
  try { if ((await estadoAvisos()) === 'ligado') await ligarAvisos(pessoa); } catch { /* tenta de novo na próxima vez */ }
}
