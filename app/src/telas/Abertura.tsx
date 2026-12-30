import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { conectarGoogle, useConexaoGoogle, useVoltaGoogle } from '../data/google';
import type { EstadoAvisos } from '../data/push';
import { useAuth } from '../data/auth';
import { usePrefs } from '../data/preferencias';
import { APK_NECESSARIO, LINK_APK, apkAntigo } from '../lib/aplicativo';
import { Sheet, useToast } from '../ui/base';
import { Rot } from '../ui/icones';

// Pedidos na abertura do app. Tudo o que depende de um toque da pessoa (liberação, atualização do aplicativo…) entra aqui,
// com o botão que já resolve, para ninguém precisar procurar em Ajustes. Abre toda vez que o app inicia,
// até a pessoa aceitar ou confirmar que quer ignorar.
interface Pedido { id: string; titulo: string; corpo: ReactNode; ic: string; botao: string; perde: string; volta?: string; fazer: () => void | Promise<void> }

const CHAVE = 'lar-em-dia:abertura';
const lerIgnorados = (): string[] => { try { const l: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
const ignorar = (id: string) => { try { localStorage.setItem(CHAVE, JSON.stringify([...new Set([...lerIgnorados(), id])])); } catch { /* sem armazenamento */ } };
/** App que ficou aberto por trás: voltar depois deste tempo conta como abrir de novo. */
const NOVA_ABERTURA = 30 * 60_000;
// carregado à parte, para não pesar na abertura do app
const push = () => import('../data/push');

/** podeMostrar: só no Início e sem outra janela aberta, para não atrapalhar quem abriu o app por um aviso ou para lançar. */
export function Abertura({ podeMostrar }: { podeMostrar: boolean }) {
  const { quem } = usePrefs();
  const { estado } = useAuth();
  const { conexao } = useConexaoGoogle();
  const toast = useToast();
  const [avisos, setAvisos] = useState<EstadoAvisos | null>(null);
  const [vistos, setVistos] = useState<string[]>([]); // fechados nesta abertura
  const [certeza, setCerteza] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { void push().then(m => m.estadoAvisos()).then(setAvisos, () => { /* sem avisos neste aparelho */ }); }, []);
  useEffect(() => {
    let saiu = 0;
    const f = () => { if (document.visibilityState !== 'visible') saiu = Date.now(); else if (saiu && Date.now() - saiu > NOVA_ABERTURA) setVistos([]); };
    document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f);
  }, []);
  useVoltaGoogle(useCallback((ok: boolean) => {
    setVistos(l => [...l, 'google', 'google-caiu']);
    if (ok) setPronto(true); else { toast('O Google Agenda não foi ligado: faltou permitir o acesso.'); }
  }, [toast]));

  const outra = quem === 'Diego' ? 'Eliane' : 'Diego';
  const email = estado.fase === 'dentro' ? estado.user.email ?? '' : '', semConta = estado.fase === 'dentro' && !!estado.reentrar;
  const nome = quem === 'Eliane' ? 'Eli' : quem;
  const pedidos: Pedido[] = [];
  if (apkAntigo(quem)) pedidos.push({
    id: 'apk-' + APK_NECESSARIO[quem], ic: 'baixar', botao: 'Atualizar agora', fazer: () => { location.href = LINK_APK; },
    titulo: quem === 'Diego' ? 'Diego, tem versão nova do app' : `${nome}, coloquei novas funções no app`,
    perde: 'as novas funções não vão funcionar neste celular', volta: 'Quando sair outra versão, o app pede de novo.',
    corpo: <p>{quem === 'Diego' ? 'Atualize' : 'Preciso que atualize'} a versão. Toque no botão, abra o arquivo que baixar e confirme em <b>Atualizar</b>. Nada do que está lançado se perde.</p>
  });
  if (conexao === null || conexao?.estado === 'erro') pedidos.push({
    id: conexao ? 'google-caiu' : 'google', ic: 'calendario', botao: 'Liberar agora', fazer: () => conectarGoogle(email, 'inicio'),
    perde: 'os compromissos e as tarefas daqui não vão aparecer na sua agenda do Google, nem com lembrete por lá',
    titulo: conexao ? `${nome}, o Google pediu sua liberação de novo` : `Oi, ${nome}! Falta só um toque seu`,
    corpo: <>
      <p>{conexao ? 'Sem ela, o que é marcado aqui para de aparecer na sua agenda do Google. É rapidinho:'
        : `Os compromissos, as tarefas e a rotina que você e ${outra} marcam aqui já podem aparecer sozinhos na sua agenda do Google, com lembrete no celular. É uma vez só:`}</p>
      <ol>
        <li>Escolha a sua conta Google.</li>
        <li>Se aparecer que o Google não verificou o app, pode seguir: é o nosso, feito só para a nossa casa. Toque em <b>Avançado</b> e depois em <b>Acessar</b>.</li>
        <li>Permita o acesso à agenda e pronto.</li>
      </ol>
      <p className="note">O que você marcar como "Só eu" continua só seu.</p>
    </>
  });
  if (avisos === 'desligado' && matchMedia('(pointer: coarse)').matches) pedidos.push({
    id: 'avisos', ic: 'sino', botao: 'Ligar avisos', titulo: `${nome}, quer que eu te lembre?`,
    perde: 'este celular não recebe o resumo da manhã nem o lembrete antes dos compromissos',
    corpo: <p>Os avisos ainda estão desligados neste celular. Com eles, você recebe de manhã o que tem no dia e um lembrete antes dos compromissos. Toque no botão e depois em <b>Permitir</b>.</p>,
    fazer: async () => {
      const m = await push();
      try { await m.ligarAvisos(quem); toast('Avisos ligados neste celular'); } catch (e) { toast('Não foi possível ligar: ' + (e as Error).message); }
      setAvisos(await m.estadoAvisos());
    }
  });
  const fora = [...vistos, ...lerIgnorados()], p = pedidos.find(x => !fora.includes(x.id)), id = p?.id ?? '';
  const depois = useCallback(() => { setCerteza(false); setVistos(l => [...l, id]); }, [id]);
  const fecharPronto = useCallback(() => setPronto(false), []);

  if (pronto) return (
    <Sheet onClose={fecharPronto} titulo="Tudo certo" livre>
      <div className="abertura"><h3>Prontinho, {nome}!</h3>
        <p>Em até 5 minutos, os compromissos aparecem na sua agenda do Google. Daqui para a frente é tudo sozinho.</p></div>
      <button className="btn" onClick={fecharPronto}><Rot ic="check">Fechar</Rot></button>
    </Sheet>
  );
  if (!podeMostrar || semConta || !p) return null;
  if (certeza) return (
    <Sheet onClose={depois} titulo="Tem certeza?" livre>
      <div className="abertura"><h3>Tem certeza, {nome}?</h3>
        <p>Se ignorar, {p.perde}. Este pedido não abre mais.</p>
        <p className="note">{p.volta ?? 'Se mudar de ideia, fica em Ajustes, na aba Conta.'}</p></div>
      <button className="btn" onClick={() => setCerteza(false)}>Voltar e ler de novo</button>
      <button className="btn dan" style={{ marginTop: 8 }} onClick={() => { ignorar(p.id); depois(); }}>Sim, ignorar</button>
    </Sheet>
  );
  return (
    <Sheet onClose={depois} titulo={p.titulo} livre>
      <div className="abertura"><h3>{p.titulo}</h3>{p.corpo}</div>
      <button className="btn" disabled={ocupado} onClick={async () => { setOcupado(true); try { await p.fazer(); } finally { setOcupado(false); if (p.id === 'avisos') depois(); } }}><Rot ic={p.ic}>{p.botao}</Rot></button>
      <div className="acts2" style={{ marginTop: 8 }}>
        <button className="btn sec2" onClick={depois}>Agora não</button>
        <button className="btn sec2" onClick={() => setCerteza(true)}>Ignorar</button>
      </div>
    </Sheet>
  );
}
