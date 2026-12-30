import { alternarFavorito, ehFavorito } from '../lib/cartoes';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { salvarCartoes, salvarCategorias, useCasa } from '../data/store';
import { refCasa } from '../data/firebase';
import { auth, useAuth } from '../data/auth';
import { enderecoWidget, temWidget, VERSAO_APP, versaoApk } from '../lib/aplicativo';
import { ignorar } from '../lib/ignorados';
import { CORES_SUGERIDAS } from '../data/padroes';
import type { Cartao, Categoria } from '../types';
import { Seg, Sheet, useToast } from '../ui/base';
import { Icone, PessoaRot, Rot, varsCartao } from '../ui/icones';
import { CartaoPrevia, EscolherBanco } from '../ui/cartao';
import { CLIENTE_GOOGLE, conectarGoogle, desligarGoogle, useConexaoGoogle } from '../data/google';
import { desligarAvisos, estadoAvisos, ligarAvisos, type EstadoAvisos } from '../data/push';

/** Título do cartão com o "?" que abre a explicação embaixo dele. */
function TituloAjuda({ titulo, children }: { titulo: string; children: ReactNode }) {
  const [aberta, setAberta] = useState(false), id = useId();
  return <>
    <h2>{titulo}<Interroga de={titulo} aberta={aberta} id={id} onClick={() => setAberta(!aberta)} /></h2>
    {aberta && <div className="aj-ajuda" id={id}>{children}</div>}
  </>;
}
const Interroga = ({ de, aberta, id, onClick }: { de: string; aberta: boolean; id: string; onClick: () => void }) => (
  <button type="button" className={'aj-q' + (aberta ? ' on' : '')} aria-expanded={aberta} aria-controls={id} aria-label={'Ajuda: ' + de} onClick={onClick}><Icone nome="ajuda" tam={19} /></button>
);

/** Linha curta dos Ajustes: ícone, nome, situação e a ação. O "?" abre os detalhes; problema (erro) fica sempre à vista. */
function LinhaAjuste({ ic, titulo, situacao, tom, acao, children }: { ic: string; titulo: string; situacao?: string; tom?: 'erro'; acao?: ReactNode; children: ReactNode }) {
  const [aberta, setAberta] = useState(false), id = useId();
  return (
    <div className="aj-item">
      <div className="aj-lin">
        <span className="aj-ic"><Icone nome={ic} tam={19} /></span>
        <span className="aj-tx"><b>{titulo}</b>{situacao && <small className={tom}>{situacao}</small>}</span>
        {acao}
        <Interroga de={titulo} aberta={aberta} id={id} onClick={() => setAberta(!aberta)} />
      </div>
      {aberta && <div className="aj-ajuda" id={id}>{children}</div>}
    </div>
  );
}

/** Chave liga/desliga: arrasta para o lado ou toca. Só vale ao soltar. */
function Chave({ nome, ligada, parada, onChange }: { nome: string; ligada: boolean; parada?: boolean; onChange: (v: boolean) => void }) {
  const [indo, setIndo] = useState<boolean | null>(null); // para onde o dedo está levando
  const x0 = useRef<number | null>(null), arrastou = useRef(false);
  const soltar = (vale: boolean) => { x0.current = null; setIndo(null); if (vale && indo !== null && indo !== ligada) onChange(indo); };
  return (
    <label className="switch aj-ch"
      onPointerDown={e => { arrastou.current = false; if (parada || e.button > 0) return; x0.current = e.clientX; }}
      onPointerMove={e => { if (x0.current === null) return; const dx = e.clientX - x0.current;
        if (Math.abs(dx) > 8) { if (!arrastou.current) { arrastou.current = true; e.currentTarget.setPointerCapture(e.pointerId); } setIndo(dx > 0); } }}
      onPointerUp={() => soltar(true)} onPointerCancel={() => soltar(false)}
      onClickCapture={e => { if (arrastou.current) { arrastou.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <input type="checkbox" role="switch" aria-label={nome} checked={indo ?? ligada} disabled={parada} onChange={e => onChange(e.target.checked)} /><span className="sw" />
    </label>
  );
}

/** Liga as notificações da agenda (resumo da semana/dia e lembrete de 30 min) neste aparelho. */
function AvisosAgenda({ pessoa }: { pessoa: string }) {
  const toast = useToast();
  const [st, setSt] = useState<EstadoAvisos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { void estadoAvisos().then(setSt); }, []);
  const mudar = async (v: boolean) => {
    setOcupado(true);
    try {
      if (v) await ligarAvisos(pessoa); else { await desligarAvisos(); ignorar('avisos'); }
      toast(v ? 'Avisos ligados neste aparelho' : 'Avisos desligados neste aparelho');
    } catch (e) { toast(`Não foi possível ${v ? 'ligar' : 'desligar'}: ` + (e as Error).message); }
    finally { setSt(await estadoAvisos()); setOcupado(false); }
  };
  const txt: Partial<Record<EstadoAvisos, string>> = { 'sem-suporte': 'Não disponível neste navegador', 'nao-configurado': 'Falta configurar', bloqueado: 'Bloqueados no celular' };
  return (
    <LinhaAjuste ic="sino" titulo="Avisos da agenda" situacao={st ? txt[st] : undefined} tom={st === 'bloqueado' ? 'erro' : undefined}
      acao={(st === 'desligado' || st === 'ligado') && <Chave nome="Avisos da agenda" ligada={ocupado ? st !== 'ligado' : st === 'ligado'} parada={ocupado} onChange={v => void mudar(v)} />}>
      <p>Neste aparelho: resumo da semana (segunda, 08:00), resumo do dia (08:00) e lembrete 30 min antes.</p>
      {st === 'sem-suporte' && <p>No Android, use o app instalado.</p>}
      {st === 'nao-configurado' && <p>Falta a chave de notificações no Firebase.</p>}
      {st === 'bloqueado' && <p>Libere as notificações do Lar em Dia nas configurações do celular e volte aqui.</p>}
    </LinhaAjuste>
  );
}

/** Autoriza (uma vez) o envio de compromissos, tarefas e rotina para o Google Agenda desta pessoa. */
function GoogleAgenda({ pessoa, email }: { pessoa: string; email: string }) {
  const { uid, conexao: c } = useConexaoGoogle();
  if (!CLIENTE_GOOGLE) return null;
  const outra = pessoa === 'Diego' ? 'Eliane' : 'Diego', st = c?.estado;
  const txt = st === 'aguardando' ? 'Ligando, até 5 min' : st === 'desligando' ? 'Desligando, até 5 min'
    : st === 'erro' ? (c?.motivo === 'permissao' ? 'Faltou liberar a agenda' : c?.motivo === 'caiu' ? 'A autorização caiu, ligue de novo' : 'Não terminou, ligue de novo') : undefined;
  return (
    <LinhaAjuste ic="calendario" titulo="Google Agenda" situacao={txt} tom={st === 'erro' ? 'erro' : undefined}
      acao={c !== undefined && <Chave nome="Google Agenda" ligada={st === 'ligado' || st === 'aguardando'} parada={st === 'aguardando' || st === 'desligando'}
        onChange={v => { if (v) conectarGoogle(email, 'ajustes?conta'); else { ignorar('google'); void desligarGoogle(uid); } }} />}>
      {st === 'erro' && c?.motivo === 'permissao' && <p>Ligue de novo e deixe marcada a permissão da agenda.</p>}
      <p>Seus compromissos, tarefas e rotina aparecem no Google em até 5 minutos. O que é da casa vai também para {outra}; "Só eu" fica só no seu.</p>
      <p>Mude e exclua sempre pelo Lar em Dia. Ao desligar, os próximos eventos saem do Google, e aqui nada muda.</p>
    </LinhaAjuste>
  );
}

export function Ajustes() {
  const [sub, setSub] = useState<'cartoes' | 'categorias' | 'conta'>(location.hash.endsWith('?conta') ? 'conta' : 'cartoes');
  return <>
    <Seg valor={sub} onChange={setSub} opcoes={[['cartoes', <Rot key="c" ic="cartao">Cartões</Rot>], ['categorias', <Rot key="g" ic="pasta">Categorias</Rot>], ['conta', <Rot key="u" ic="pessoa">Conta</Rot>]]} />
    {sub === 'cartoes' ? <Cartoes /> : sub === 'categorias' ? <Categorias /> : <Conta />}
  </>;
}

/** Para comparar os dois celulares: os números têm que ser iguais. */
function Versao() {
  const apk = versaoApk();
  return (
    <LinhaAjuste ic="baixar" titulo="Versão do app" situacao={VERSAO_APP + (apk ? ' · aplicativo ' + apk : '')}>
      <p>Compare com o outro celular: se a data e a hora forem iguais, vocês estão na mesma versão.</p>
      <p>Se estiver diferente, puxe a tela para baixo para buscar a versão nova.</p>
      {apk && <p>O número do <b>aplicativo</b> é o que foi instalado no celular (widget e avisos do banco). Ele só muda quando o app pede para atualizar.</p>}
    </LinhaAjuste>
  );
}

function Conta() {
  const { estado, sair } = useAuth();
  const [membros, setMembros] = useState<Record<string, string>>({});
  useEffect(() => onSnapshot(refCasa(), s => setMembros((s.data()?.membros as Record<string, string>) ?? {})), []);
  if (estado.fase !== 'dentro') return null;
  const { user, pessoa } = estado;
  return (
    <>
      <div className="card aj-eu">
        <span className={'av-g ' + (pessoa === 'Diego' ? 'd' : 'e')}>{user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : pessoa[0]}</span>
        <span className="aj-tx"><b>{pessoa}</b><small>{user.email}</small></span>
        <button type="button" className="aj-bt" onClick={() => void sair()}>Sair</button>
      </div>
      <div className="card aj-card">
        <AvisosAgenda pessoa={pessoa} />
        <GoogleAgenda pessoa={pessoa} email={user.email ?? ''} />
        {/Android/i.test(navigator.userAgent) && <LinhaAjuste ic="banco" titulo="Avisos do banco"
          acao={<a className="aj-bt" href={'intent://avisos#Intent;scheme=laremdia;package=br.laremdia.app;S.browser_fallback_url=' + encodeURIComponent(location.href.split('#')[0] + '#ajustes') + ';end'}>Abrir</a>}>
          <p>Quando o banco avisar uma compra, aparece "Lançar R$ X?" já preenchido. Quem liga e desliga é o Android.</p>
          <p>Se não abrir, segure o dedo no ícone do Lar em Dia na tela do celular e toque em <b>Avisos do banco</b>.</p>
        </LinhaAjuste>}
        {temWidget() && auth.currentUser?.refreshToken && <LinhaAjuste ic="carrinho" titulo="Widget do mercado"
          acao={<button type="button" className="aj-bt" onClick={() => { const t = auth.currentUser?.refreshToken; if (t) location.href = enderecoWidget(t, pessoa); }}>Ligar</button>}>
          <p>Ele se liga sozinho quando você abre o app. Só use o botão se ele aparecer vazio. Para desligar, tire o widget da tela do celular.</p>
        </LinhaAjuste>}
        <Versao />
      </div>
      <div className="card">
        <TituloAjuda titulo="Quem tem acesso"><p>Cada um entra uma vez com a própria conta Google e diz quem é. Depois disso, outras contas não conseguem acessar.</p></TituloAjuda>
        {(['Diego', 'Eliane'] as const).map(p => { const email = Object.keys(membros).find(k => membros[k] === p);
          return <div key={p} className="membro"><PessoaRot p={p} tam={26} /><span className="note">{email ?? 'ainda não entrou'}</span></div>; })}
      </div>
    </>
  );
}

const dia = (s: string) => { const n = parseInt(s); return n >= 1 && n <= 31 ? n : null; };

function Cartoes() {
  const { cartoes } = useCasa();
  const toast = useToast();
  const [aberto, setAberto] = useState<string | null>(null); // nome do cartão em edição; '' = novo
  const gravar = async (lista: Cartao[], msg?: string, desfazer?: () => unknown) => {
    try { await salvarCartoes(lista); if (msg) toast(msg, desfazer); } catch (e) { toast('Erro: ' + (e as Error).message); }
  };
  const c = cartoes.find(x => x.nome === aberto);
  return (
    <div className="card">
      <TituloAjuda titulo="Meus cartões">
        <p>Toque em um cartão para mudar os dias, o banco ou excluir.</p>
        <p>Os cartões com estrela aparecem primeiro no Novo gasto.</p>
      </TituloAjuda>
      {cartoes.length ? cartoes.map(x => { const fav = ehFavorito(x, cartoes); return (
        <div key={x.nome} className="aj-item"><div className="aj-lin">
          <button type="button" className="aj-abre" aria-haspopup="dialog" onClick={() => setAberto(x.nome)}>
            <span className="aj-ic cor" style={varsCartao(x.nome, x.banco)}><Icone nome="cartao" tam={19} /></span>
            <span className="aj-tx"><b>{x.nome}</b><small>Fecha dia {x.fechamento} · vence dia {x.vencimento}</small></span>
          </button>
          <button type="button" className={'aj-q cc-fav' + (fav ? ' on' : '')} aria-pressed={fav} aria-label={`${x.nome}: favorito`} title="Favorito: aparece primeiro no Novo gasto"
            onClick={() => void gravar(alternarFavorito(cartoes, x.nome), fav ? `${x.nome} saiu dos favoritos` : `${x.nome} é favorito`)}><Icone nome="estrela" tam={19} /></button>
        </div></div>); }) : <div className="vazio">Nenhum cartão cadastrado.</div>}
      <button type="button" className="btn sec2 aj-novo" onClick={() => setAberto('')}><Rot ic="mais" tam={16}>Novo cartão</Rot></button>
      {(c || aberto === '') && <EditarCartao c={c} cartoes={cartoes} gravar={gravar} fechar={() => setAberto(null)} />}
    </div>
  );
}

function EditarCartao({ c, cartoes, gravar, fechar }: { c?: Cartao; cartoes: Cartao[]; gravar: (l: Cartao[], msg?: string, desfazer?: () => unknown) => Promise<void>; fechar: () => void }) {
  const toast = useToast();
  const [d, setD] = useState({ nome: c?.nome ?? '', f: String(c?.fechamento ?? ''), v: String(c?.vencimento ?? ''), banco: c?.banco ?? '' });
  const [confirmar, setConfirmar] = useState(false);
  const salvar = () => {
    const nome = d.nome.trim(), f = dia(d.f), v = dia(d.v);
    if (!nome || !f || !v) return toast('Preencha nome, fechamento e vencimento (1 a 31).');
    if (!c && cartoes.some(x => x.nome === nome)) return toast('Já existe um cartão com esse nome.');
    fechar();
    if (c) void gravar(cartoes.map(x => x.nome === c.nome ? { ...x, fechamento: f, vencimento: v, banco: d.banco || undefined } : x), `${c.nome} atualizado`);
    else void gravar([...cartoes, { nome, fechamento: f, vencimento: v, ...(d.banco ? { banco: d.banco } : {}) }], `Cartão ${nome} adicionado`);
  };
  return (
    <Sheet onClose={fechar} titulo={c ? c.nome : 'Novo cartão'}>
      <div className="lc-folha">
        <CartaoPrevia nome={d.nome} banco={d.banco} fechamento={dia(d.f)} vencimento={dia(d.v)} />
        {!c && <div><label className="l" htmlFor="ncNome">Nome do cartão</label><input className="inp" id="ncNome" placeholder="Ex: C6 Eliane" value={d.nome} onChange={e => setD({ ...d, nome: e.target.value })} /></div>}
        <div className="row2">
          <div><label className="l" htmlFor="ncF">Fecha dia</label><input className="inp num" id="ncF" type="number" inputMode="numeric" min={1} max={31} placeholder="5" value={d.f} onChange={e => setD({ ...d, f: e.target.value })} /></div>
          <div><label className="l" htmlFor="ncV">Vence dia</label><input className="inp num" id="ncV" type="number" inputMode="numeric" min={1} max={31} placeholder="12" value={d.v} onChange={e => setD({ ...d, v: e.target.value })} /></div>
        </div>
        {c && dia(d.f) !== c.fechamento && <p className="note" style={{ margin: 0 }}>O novo fechamento vale para as próximas compras. As já lançadas continuam na fatura em que estão.</p>}
        <div><label className="l">Banco (define a cor)</label><EscolherBanco valor={d.banco} nome={d.nome} onChange={banco => setD({ ...d, banco })} /></div>
        <button type="button" className="btn" onClick={salvar}>{c ? 'Salvar' : 'Adicionar cartão'}</button>
        {c && <button type="button" className="btn dan" onClick={() => {
          if (!confirmar) { setConfirmar(true); return; }
          fechar(); const antes = cartoes;
          void gravar(cartoes.filter(x => x.nome !== c.nome), `Cartão ${c.nome} excluído`, () => salvarCartoes(antes));
        }}>{confirmar ? 'Confirmar exclusão' : 'Excluir cartão'}</button>}
      </div>
    </Sheet>
  );
}

function Categorias() {
  const { categorias, gastos } = useCasa();
  const toast = useToast();
  const [abertas, setAbertas] = useState<Set<string>>(new Set());
  const [nova, setNova] = useState({ nome: '', cor: '#607d8b' });
  const [novaSub, setNovaSub] = useState<Record<string, string>>({});
  const [confirmar, setConfirmar] = useState<string | null>(null);
  const [confCores, setConfCores] = useState(false);
  const gravar = async (lista: Categoria[], msg?: string, desfazer?: () => unknown) => {
    try { await salvarCategorias(lista); if (msg) toast(msg, desfazer); } catch (e) { toast('Erro: ' + (e as Error).message); }
  };
  const troca = (i: number, c: Categoria) => categorias.map((x, j) => j === i ? c : x);
  const podeSugerir = categorias.some(c => CORES_SUGERIDAS[c.nome] && CORES_SUGERIDAS[c.nome] !== c.cor);

  return <>
    <div className="card">
      <h2>Nova categoria</h2>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto auto', gap: 8, alignItems: 'end' }}>
        <div><label className="l" htmlFor="nCat">Nome</label><input className="inp" id="nCat" placeholder="Ex: Pets" value={nova.nome} onChange={e => setNova({ ...nova, nome: e.target.value })} /></div>
        <div><label className="l" htmlFor="nCor">Cor</label><input type="color" className="colorin" id="nCor" value={nova.cor} onChange={e => setNova({ ...nova, cor: e.target.value })} /></div>
        <button className="btn sm" onClick={() => {
          const nome = nova.nome.trim(); if (!nome) return toast('Digite o nome da categoria.');
          if (categorias.some(c => c.nome.toLowerCase() === nome.toLowerCase())) return toast('Essa categoria já existe.');
          setNova({ nome: '', cor: '#607d8b' }); setAbertas(new Set([...abertas, nome]));
          void gravar([...categorias, { nome, cor: nova.cor, subs: [] }], `Categoria ${nome} criada`);
        }}>Criar</button>
      </div>
    </div>
    <div className="card">
      <h2>Categorias {podeSugerir && <button className="lk" onClick={() => {
        if (!confCores) { setConfCores(true); return; }
        setConfCores(false); const antes = categorias;
        void gravar(categorias.map(c => ({ ...c, cor: CORES_SUGERIDAS[c.nome] ?? c.cor })), 'Cores sugeridas aplicadas', () => salvarCategorias(antes));
      }}>{confCores ? 'Confirmar: trocar as cores' : <Rot ic="paleta" tam={15}>Usar cores sugeridas</Rot>}</button>}</h2>
      {categorias.map((c, i) => {
        const ab = abertas.has(c.nome);
        return <div key={c.nome} className={'acc' + (ab ? ' open' : '')}>
          <button className="acc-h" onClick={() => { const s = new Set(abertas); if (ab) s.delete(c.nome); else s.add(c.nome); setAbertas(s); }}>
            <i className="cat-c" style={{ background: c.cor }} /><span>{c.nome}</span><span className="c">{c.subs.length}</span><span className="s"><Icone nome="dir" tam={16} /></span></button>
          {ab && <div className="acc-b">
            <div style={{ display: 'grid', gridTemplateColumns: '1fr auto', gap: 8, alignItems: 'end' }}>
              <div><label className="l" htmlFor={`cn${i}`}>Nome</label><input className="inp" id={`cn${i}`} defaultValue={c.nome} onBlur={e => {
                const novo = e.target.value.trim(); if (!novo || novo === c.nome) return;
                if (categorias.some(x => x.nome === novo)) { toast('Já existe.'); e.target.value = c.nome; return; }
                setAbertas(new Set([...abertas].map(x => x === c.nome ? novo : x)));
                void gravar(troca(i, { ...c, nome: novo }), 'Categoria renomeada. Os lançamentos antigos continuam com o nome anterior.');
              }} /></div>
              <div><label className="l" htmlFor={`cc${i}`}>Cor</label><input type="color" className="colorin" id={`cc${i}`} defaultValue={c.cor} onBlur={e => { if (e.target.value !== c.cor) void gravar(troca(i, { ...c, cor: e.target.value })); }} /></div>
            </div>
            <div><label className="l">Subcategorias</label><div className="subs">
              {c.subs.length ? c.subs.map((s, j) => <span key={s} className="subchip">{s}<button aria-label={`Remover ${s}`} onClick={() => void gravar(troca(i, { ...c, subs: c.subs.filter((_, k) => k !== j) }), `"${s}" removida`, () => salvarCategorias(categorias))}><Icone nome="x" tam={12} traco={2.4} /></button></span>)
                : <span className="note">Sem subcategorias</span>}</div></div>
            <form className="addrow" onSubmit={e => { e.preventDefault(); const s = (novaSub[c.nome] ?? '').trim(); if (!s) return;
              if (c.subs.includes(s)) return toast('Essa subcategoria já existe.');
              setNovaSub({ ...novaSub, [c.nome]: '' }); void gravar(troca(i, { ...c, subs: [...c.subs, s] })); }}>
              <input className="inp" placeholder="Nova subcategoria…" value={novaSub[c.nome] ?? ''} onChange={e => setNovaSub({ ...novaSub, [c.nome]: e.target.value })} aria-label="Nova subcategoria" />
              <button className="btn sm" type="submit">+ Add</button>
            </form>
            <button className="mini-del" style={{ justifySelf: 'start' }} onClick={() => {
              if (confirmar !== c.nome) { setConfirmar(c.nome); return; }
              setConfirmar(null); const antes = categorias;
              void gravar(categorias.filter((_, j) => j !== i), `Categoria ${c.nome} excluída`, () => salvarCategorias(antes));
            }}>{confirmar === c.nome ? (() => { const q = gastos.filter(g => g.categoria === c.nome).length; return q ? `Confirmar: ${c.nome} tem ${q} lançamentos` : 'Confirmar exclusão'; })() : <Rot ic="lixeira" tam={15}>Excluir categoria</Rot>}</button>
          </div>}
        </div>;
      })}
    </div>
  </>;
}
