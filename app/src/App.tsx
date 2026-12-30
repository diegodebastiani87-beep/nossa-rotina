import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useCasa, type Status } from './data/store';
import { saudacao, usePrefs } from './data/preferencias';
import { useAuth } from './data/auth';
import { DIAS_SEMANA, idxLongo, MESES_LONGOS } from './lib/datas';
import { Logo, Sheet } from './ui/base';
import { Icone } from './ui/icones';
import { Puxar } from './ui/puxar';
import { Inicio } from './telas/Inicio';
import { Abertura } from './telas/Abertura';
import { Lancamentos } from './telas/Lancamentos';
import { Mercado } from './telas/Mercado';
import { Lancar, type CuidadoLancar, type PresetLancar } from './telas/Lancar';
import type { SubFatura } from './telas/Faturas';
import type { AbrirAgenda } from './telas/Agenda';
import type { AbaDia } from './telas/MeuDia';

// telas menos usadas carregam só quando abertas (o app abre mais rápido)
const Analise = lazy(() => import('./telas/Analise').then(m => ({ default: m.Analise })));
const Faturas = lazy(() => import('./telas/Faturas').then(m => ({ default: m.Faturas })));
const Ajustes = lazy(() => import('./telas/Ajustes').then(m => ({ default: m.Ajustes })));
const MeuDia = lazy(() => import('./telas/MeuDia').then(m => ({ default: m.MeuDia })));
/** já deixa as outras telas baixando depois que o Início apareceu */
const preCarregar = () => { void import('./telas/MeuDia'); void import('./telas/Faturas'); void import('./telas/Analise'); void import('./telas/Ajustes'); };

/** Esqueleto do Início enquanto os dados saem do celular (em vez da tela "Carregando"). */
export function Esqueleto() {
  return (
    <div className="esq" aria-busy="true" aria-label="Carregando">
      <div className="esq-b" style={{ height: 150, borderRadius: 24 }} />
      <div className="esq-l"><div className="esq-b" /><div className="esq-b" /><div className="esq-b" /><div className="esq-b" /></div>
      <div className="esq-b" style={{ height: 110 }} />
      <div className="esq-b" style={{ height: 220 }} />
    </div>
  );
}
import { fecharApp, lerDadosBanco, pedeFechar, type DadosBanco } from './lib/aviso-banco';
import { lerEntrega, receber, resolver } from './lib/para-lancar';
import { esquecerPendente, guardarPendente, lerPendente } from './lib/sessao';

type Tela = 'inicio' | 'lancamentos' | 'lancar' | 'analise' | 'faturas' | 'agenda' | 'mercado' | 'ajustes';
const TELAS: Record<Tela, { t: string; ic: string; mes: boolean }> = {
  inicio: { t: 'Início', ic: 'inicio', mes: false },
  lancamentos: { t: 'Lançamentos', ic: 'lista', mes: false },
  lancar: { t: 'Novo gasto', ic: 'mais', mes: false },
  analise: { t: 'Análise', ic: 'grafico', mes: true },
  faturas: { t: 'Faturas', ic: 'cartao', mes: false },
  // o endereço continua #agenda por causa das notificações
  agenda: { t: 'Meu dia', ic: 'calendario', mes: false },
  mercado: { t: 'Mercado', ic: 'carrinho', mes: false },
  ajustes: { t: 'Ajustes', ic: 'ajustes', mes: false }
};
/** rótulos curtos da barra de baixo (celular) */
const CURTO: Partial<Record<Tela, string>> = { lancamentos: 'Gastos' };
const lerHash = (): Tela => { const h = location.hash.slice(1).split('?')[0]; return h in TELAS ? (h as Tela) : 'inicio'; };
const TXT_STATUS: Record<Status, string> = { online: 'Sincronizado', conectando: 'Conectando…', offline: 'Sem internet', erro: 'Erro de conexão' };

function StatusDot() {
  const { status } = useCasa();
  return (
    <span className={'status-dot ' + status} title={status === 'offline' ? 'Sem internet: o que você lançar fica guardado e sincroniza quando a conexão voltar.' : TXT_STATUS[status]}>
      {status === 'offline' ? <Icone nome="semNet" tam={18} /> : <i />}
    </span>
  );
}

/** Avatar da conta logada (foto do Google quando houver); toque abre Ajustes → Conta. */
function Perfil({ compacto, onClick }: { compacto?: boolean; onClick: () => void }) {
  const { quem } = usePrefs();
  const { hoje } = useCasa();
  const { estado } = useAuth();
  const foto = estado.fase === 'dentro' ? estado.user.photoURL : null;
  return (
    <button className="perfil" onClick={onClick} title="Minha conta">
      <span className={'av-g ' + (quem === 'Diego' ? 'd' : 'e')}>{foto ? <img src={foto} alt="" referrerPolicy="no-referrer" /> : quem[0]}</span>
      {!compacto && <span className="pf-t"><small>{saudacao(hoje)},</small><b>{quem}</b></span>}
    </button>
  );
}

/** O Firebase perdeu a conta neste aparelho: o app segue funcionando e a pessoa entra de novo quando puder, sem perder o que está preenchendo. */
function Reentrar() {
  const { estado, entrar, erro } = useAuth();
  const [ocupado, setOcupado] = useState(false);
  if (estado.fase !== 'dentro' || !estado.reentrar) return null;
  return (
    <div className="aviso warn reentrar">
      <span>Sua conta Google saiu neste aparelho. Pode continuar lançando e entrar de novo quando quiser.{erro && <><br />{erro}</>}</span>
      <button className="btn sec2" disabled={ocupado} onClick={() => { setOcupado(true); void entrar().finally(() => setOcupado(false)); }}>Entrar</button>
    </div>
  );
}

export function App() {
  const { carregado, status, erro, hoje, faturaAtual } = useCasa();
  const { oculto, alternarOculto, quem } = usePrefs();
  const mesHoje = hoje.getFullYear() * 12 + hoje.getMonth();
  const [tela, setTela] = useState<Tela>(lerHash);
  const [mes, setMes] = useState(mesHoje);
  const [subFat, setSubFat] = useState<SubFatura>('faturas');
  const [mesFat, setMesFat] = useState<number | null>(null);
  const [fatAbertas, setFatAbertas] = useState<Set<string>>(new Set());
  const [abrirAg, setAbrirAg] = useState<AbrirAgenda>(null);
  const [abaDia, setAbaDia] = useState<AbaDia>('hoje');
  const [novoDia, setNovoDia] = useState<'tarefa' | 'compromisso' | null>(null); // pedido pelo widget
  const limparAbrirAg = useCallback(() => setAbrirAg(null), []);
  const [concluirMercado, setConcluirMercado] = useState(false); // pedido pelo widget
  const [preset, setPreset] = useState<{ p: PresetLancar; k: number; aviso?: DadosBanco | null; fechar?: boolean; daLista?: boolean; cuidado?: CuidadoLancar; compra?: DadosBanco }>({ p: null, k: 0 });

  useEffect(() => {
    let abrindo = true;
    const f = () => {
      // toque no aviso "Lançar R$ X?" do APK: abre o lançamento já preenchido e limpa o endereço
      // (fica guardado até salvar: se o app recomeçar no meio, por login ou recarga, volta preenchido)
      const h = location.hash === '#lancar' && abrindo ? lerPendente() ?? '' : location.hash;
      const aviso = lerDadosBanco(h), fechar = pedeFechar(h);
      if (aviso) receber([aviso]); // se sair sem salvar, fica em "Para lançar"
      const entrega = lerEntrega(h);
      if (entrega) { receber(entrega); history.replaceState(null, '', '#inicio'); }
      // concluir pelo widget: abre a lista já perguntando como pagou
      if (!aviso && fechar && /[?&]mercado=1/.test(h)) { setConcluirMercado(true); history.replaceState(null, '', '#mercado'); }
      else if (aviso || fechar) { guardarPendente(h); setPreset(x => ({ p: null, k: x.k + 1, aviso, fechar })); history.replaceState(null, '', '#lancar'); }
      // notificação da agenda: #agenda?resumo=dia&d=AAAA-MM-DD ou #agenda?ver=ID
      if (location.hash.startsWith('#agenda?')) {
        const q = new URLSearchParams(location.hash.split('?')[1]);
        const r = q.get('resumo'), n = q.get('novo'), d = q.get('d') ?? '', v = q.get('ver');
        if ((r === 'dia' || r === 'semana') && /^\d{4}-\d{2}-\d{2}$/.test(d)) setAbrirAg({ resumo: r, data: d });
        else if (v) setAbrirAg({ ver: v });
        if (n === 'compromisso') setAbrirAg({ novo: true });
        setNovoDia(n === 'compromisso' || n === 'tarefa' ? n : null);
        setAbaDia(n === 'tarefa' ? 'hoje' : 'agenda');
        history.replaceState(null, '', '#agenda');
      }
      const t = lerHash();
      if (t !== 'lancar') esquecerPendente();
      setTela(t);
    };
    f(); abrindo = false;
    window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f);
  }, []);
  const ir = useCallback((v: string) => {
    if (v === 'parcelas') { setSubFat('parcelas'); v = 'faturas'; } else if (v === 'faturas') setSubFat('faturas');
    if (v === 'meu-dia') { setAbaDia('hoje'); v = 'agenda'; } else if (v === 'agenda-lista') { setAbaDia('agenda'); v = 'agenda'; }
    if (v === 'lancar') esquecerPendente();
    if (v === 'lancar') setPreset(p => ({ p: null, k: p.k + 1 }));
    if (location.hash !== '#' + v) location.hash = v; else setTela(v as Tela);
    window.scrollTo({ top: 0 });
  }, []);
  const novo = (p: PresetLancar, cuidado?: CuidadoLancar) => { esquecerPendente(); setPreset(x => ({ p, k: x.k + 1, cuidado })); if (location.hash !== '#lancar') location.hash = 'lancar'; window.scrollTo({ top: 0 }); };
  // compra da lista paga sem cartão: já entra em "Para lançar" e abre o Novo gasto; sai de lá quando salvar
  const lancarMercado = (compra: DadosBanco, fechar: boolean) => {
    receber([compra]); esquecerPendente(); setPreset(x => ({ p: null, k: x.k + 1, compra, fechar })); location.hash = 'lancar'; window.scrollTo({ top: 0 });
    return () => { resolver(compra); setPreset(x => ({ p: null, k: x.k + 1 })); ir('mercado'); };
  };
  const lancarCompra = (d: DadosBanco) => { esquecerPendente(); setPreset(x => ({ p: null, k: x.k + 1, ...(d.pag ? { compra: d } : { aviso: d }), daLista: true })); location.hash = 'lancar'; window.scrollTo({ top: 0 }); };
  const aoSalvar = () => { esquecerPendente(); const d = preset.aviso ?? preset.compra, volta = d ? resolver(d) : undefined; if (preset.compra) setPreset(x => ({ p: null, k: x.k + 1 })); if (preset.daLista) ir('inicio'); else if (preset.compra && !preset.fechar) ir('mercado'); return volta; };

  // avisos da agenda e telas extras: só depois da abertura, para não disputar com a primeira tela
  useEffect(() => {
    const t = setTimeout(() => { preCarregar(); void import('./data/push').then(m => m.renovarAvisos(quem)); }, 2500);
    return () => clearTimeout(t);
  }, [quem]);
  const [mais, setMais] = useState(false);
  const emMais = tela === 'faturas' || tela === 'analise' || tela === 'mercado' || tela === 'ajustes';

  const info = TELAS[tela];
  const dataHoje = `${DIAS_SEMANA[hoje.getDay()]}, ${hoje.getDate()} de ${MESES_LONGOS[hoje.getMonth()]}`;
  const olho = <button className="iconbtn" onClick={alternarOculto} aria-label={oculto ? 'Mostrar valores' : 'Ocultar valores'} title={oculto ? 'Mostrar valores' : 'Ocultar valores'}><Icone nome={oculto ? 'olhoFechado' : 'olho'} tam={20} /></button>;

  return (
    <>
      <aside className="side" aria-label="Menu">
        <div className="brand"><Logo /><div><b>Lar em Dia</b><span>Diego &amp; Eliane</span></div></div>
        <button className="btn novo" onClick={() => novo(null)}><Icone nome="mais" tam={18} traco={2.4} /> Novo gasto</button>
        <nav>{(['inicio', 'lancamentos', 'agenda', 'mercado', 'analise', 'faturas', 'ajustes'] as Tela[]).map(t =>
          <button key={t} className={tela === t ? 'on' : ''} onClick={() => ir(t)}><Icone nome={TELAS[t].ic} tam={20} />{TELAS[t].t}</button>)}</nav>
        <div className="foot"><Perfil onClick={() => ir('ajustes')} /><span className="side-st"><StatusDot />{TXT_STATUS[status]}</span></div>
      </aside>

      <header className="topbar">
<Perfil onClick={() => ir('ajustes')} />
        <div className="top-r">
          {olho}
          <StatusDot />
          <button className={'iconbtn' + (tela === 'ajustes' ? ' on' : '')} onClick={() => ir('ajustes')} aria-label="Ajustes"><Icone nome="ajustes" tam={20} /></button>
        </div>
      </header>

      <div className="shell">
        <div className={'pagehead' + (tela === 'inicio' ? ' ph-inicio' : tela === 'lancar' ? ' ph-lancar' : '')}>
          <div>
            <div className="eyebrow">{tela === 'inicio' ? dataHoje : 'Lar em Dia'}</div>
            <h1>{tela === 'inicio' ? `${saudacao(hoje)}, ${quem}` : info.t}</h1>
          </div>
          <div className="ph-r">
            <span className="ph-olho">{olho}</span>
            {info.mes && <div className="mespill">
              <button onClick={() => setMes(mes - 1)} aria-label="Mês anterior"><Icone nome="esq" tam={18} /></button>
              <span>{idxLongo(mes)}</span>
              <button onClick={() => setMes(mes + 1)} disabled={mes >= mesHoje} aria-label="Próximo mês"><Icone nome="dir" tam={18} /></button>
            </div>}
          </div>
        </div>

        <Reentrar />
        {status === 'erro' && <div className="aviso dan" style={{ marginBottom: 14 }}>Não foi possível falar com o banco de dados: {erro}. Confira a internet e recarregue a página.</div>}
        {!carregado ? (
          <Esqueleto />
        ) : <Suspense fallback={<Esqueleto />}>
          {tela === 'inicio' && <Inicio ir={ir} lancarCompra={lancarCompra} />}
          {tela === 'lancamentos' && <Lancamentos mes={mes} setMes={setMes} mesHoje={mesHoje} />}
          {tela === 'lancar' && <Lancar key={preset.k} preset={preset.p} aviso={preset.aviso} fecharAoSalvar={preset.fechar} conferido={preset.daLista} cuidado={preset.cuidado} compra={preset.compra} aoConcluirCuidado={() => { setPreset(x => ({ p: null, k: x.k + 1 })); ir('meu-dia'); }} aoSalvar={aoSalvar /* fica na tela para lançar o próximo; vindo de "Para lançar", volta à lista */} />}
          {tela === 'analise' && <Analise mes={mes} setMes={setMes} />}
          {tela === 'faturas' && <Faturas sub={subFat} setSub={setSubFat} mes={mesFat ?? faturaAtual} setMes={setMesFat} abertas={fatAbertas}
            alternar={k => setFatAbertas(s => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; })} />}
          {tela === 'agenda' && <MeuDia aba={abaDia} setAba={setAbaDia} abrir={abrirAg} limparAbrir={limparAbrirAg} lancar={c => novo(null, c)}
            criarTarefaJa={novoDia === 'tarefa'} aoFecharNovo={novoDia ? msg => { setNovoDia(null); fecharApp(msg); } : undefined} />}
          {tela === 'mercado' && <Mercado lancar={lancarMercado} concluirJa={concluirMercado} aoSairConcluir={() => setConcluirMercado(false)} />}
          {tela === 'ajustes' && <Ajustes />}
        </Suspense>}
      </div>

      <nav className="bnav" aria-label="Navegação">
        {(['inicio', 'lancamentos'] as Tela[]).map(t => <button key={t} className={tela === t ? 'on' : ''} onClick={() => ir(t)}><span className="ic"><Icone nome={TELAS[t].ic} /></span>{CURTO[t] ?? TELAS[t].t}</button>)}
        <button className={'plus' + (tela === 'lancar' ? ' on' : '')} onClick={() => novo(null)} aria-label="Novo gasto"><span className="ic"><Icone nome="mais" tam={26} traco={2.4} /></span></button>
        <button className={tela === 'agenda' ? 'on' : ''} onClick={() => ir('agenda')}><span className="ic"><Icone nome="calendario" /></span>Meu dia</button>
        <button className={emMais || mais ? 'on' : ''} onClick={() => setMais(true)} aria-haspopup="dialog"><span className="ic"><Icone nome="pontos" /></span>Mais</button>
      </nav>

      <Puxar />
      <Abertura podeMostrar={carregado && tela === 'inicio' && !mais} />
      {mais && <Sheet onClose={() => setMais(false)} titulo="Mais opções">
        <div className="mais-grade">
          {([['mercado', 'carrinho', 'Mercado', 'Lista de compras da casa'], ['faturas', 'cartao', 'Faturas', 'Cartões e lançamentos de cada fatura'], ['parcelas', 'parcelas', 'Parcelas', 'Compras parceladas em andamento'],
            ['analise', 'grafico', 'Análise', 'Gráficos e comparação entre meses'], ['ajustes', 'ajustes', 'Ajustes', 'Cartões, categorias, conta e avisos']] as const).map(([v, ic, t, d]) =>
            <button key={v} className={'mais-item' + ((v === tela || (v === 'parcelas' && tela === 'faturas' && subFat === 'parcelas')) ? ' on' : '')} onClick={() => { setMais(false); ir(v); }}>
              <span className="mi-ic"><Icone nome={ic} tam={22} /></span><b>{t}</b><small>{d}</small>
            </button>)}
        </div>
      </Sheet>}
    </>
  );
}
