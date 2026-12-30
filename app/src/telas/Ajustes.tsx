import { alternarFavorito, ehFavorito } from '../lib/cartoes';
import { useEffect, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import { salvarApelido, salvarCartoes, salvarCategorias, useCasa } from '../data/store';
import { refCasa } from '../data/firebase';
import { auth, useAuth } from '../data/auth';
import { enderecoWidget, temWidget } from '../lib/aplicativo';
import { CORES_SUGERIDAS } from '../data/padroes';
import type { Cartao, Categoria } from '../types';
import { Seg, useToast } from '../ui/base';
import { BANCOS, bancoDoNome, Icone, PessoaRot, Rot } from '../ui/icones';
import { CartaoMini, CartaoPrevia, EscolherBanco } from '../ui/cartao';
import { CLIENTE_GOOGLE, conectarGoogle, desligarGoogle, useConexaoGoogle } from '../data/google';
import { estadoAvisos, ligarAvisos, type EstadoAvisos } from '../data/push';

/** Liga as notificações da agenda (resumo da semana/dia e lembrete de 30 min) neste aparelho. */
function AvisosAgenda({ pessoa }: { pessoa: string }) {
  const toast = useToast();
  const [st, setSt] = useState<EstadoAvisos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  useEffect(() => { void estadoAvisos().then(setSt); }, []);
  const ligar = async () => {
    setOcupado(true);
    try { await ligarAvisos(pessoa); toast('Avisos da agenda ligados neste aparelho'); }
    catch (e) { toast('Não foi possível ligar: ' + (e as Error).message); }
    finally { setOcupado(false); setSt(await estadoAvisos()); }
  };
  const txt: Record<EstadoAvisos, string> = {
    'sem-suporte': 'Este navegador não recebe notificações. No Android, use o app instalado.',
    'nao-configurado': 'Falta terminar a configuração no Firebase (chave de notificações).',
    bloqueado: 'As notificações estão bloqueadas. Libere nas configurações do celular para o Lar em Dia e volte aqui.',
    desligado: 'Receba o resumo da semana (segunda, 08:00), o resumo do dia (08:00) e o lembrete 30 min antes.',
    ligado: 'Ligados neste aparelho: resumo da semana (segunda, 08:00), do dia (08:00) e lembrete 30 min antes.'
  };
  return (
    <div className="card">
      <h2>Avisos da agenda</h2>
      <p className="note">{st ? txt[st] : 'Verificando…'}</p>
      {(st === 'desligado' || st === 'ligado') && <button className={'btn' + (st === 'ligado' ? ' sec2' : '')} disabled={ocupado} onClick={() => void ligar()}>
        <Rot ic="sino">{ocupado ? 'Ligando…' : st === 'ligado' ? 'Registrar de novo' : 'Ligar avisos neste aparelho'}</Rot></button>}
    </div>
  );
}

/** Autoriza (uma vez) o envio de compromissos, tarefas e rotina para o Google Agenda desta pessoa. */
function GoogleAgenda({ pessoa, email }: { pessoa: string; email: string }) {
  const { uid, conexao: c } = useConexaoGoogle();
  const [sair, setSair] = useState(false);
  if (!CLIENTE_GOOGLE) return null;
  const outra = pessoa === 'Diego' ? 'Eliane' : 'Diego', st = c?.estado;
  const txt = c === undefined ? 'Verificando…'
    : st === 'ligado' ? 'Ligado. O que você marca aqui aparece no Google em até 5 minutos.'
    : st === 'aguardando' ? 'Autorizado. O primeiro envio leva até 5 minutos, e você pode fechar o app.'
    : st === 'desligando' ? 'Desligando. Os próximos eventos saem do seu Google em até 5 minutos.'
    : st === 'erro' ? (c?.motivo === 'permissao' ? 'O Google não liberou o acesso à agenda. Conecte de novo e deixe marcada a permissão da agenda.' : c?.motivo === 'caiu' ? 'A autorização do Google caiu. Até você conectar de novo, quem avisa é o Lar em Dia.' : 'A autorização não foi concluída a tempo. Conecte de novo.')
    : 'Compromissos, tarefas com data e a próxima data de cada rotina vão sozinhos para o seu Google Agenda.';
  return (
    <div className="card">
      <h2>Google Agenda</h2>
      <p className={st === 'erro' ? 'aviso warn' : 'note'}>{txt}</p>
      {!st && c === null && <p className="note">O que é da casa vai também para {outra}. "Só eu" vai apenas para o seu. Os convites de compromissos da casa entram já aceitos na sua agenda.</p>}
      {st === 'ligado' && <p className="note">O que tem hora, o Google avisa 30 min antes. Os resumos continuam no Lar em Dia. Para mudar ou excluir, use o Lar em Dia: o que for alterado direto no Google não volta para cá.</p>}
      {(c === null || st === 'erro') && <button className="btn" onClick={() => conectarGoogle(email, 'ajustes?conta')}><Rot ic="calendario">{st === 'erro' ? 'Conectar de novo' : 'Conectar o Google Agenda'}</Rot></button>}
      {st === 'ligado' && (sair
        ? <div className="acts2"><button className="btn sec2" onClick={() => setSair(false)}>Manter</button><button className="btn dan" onClick={() => { setSair(false); void desligarGoogle(uid); }}>Desligar</button></div>
        : <button className="btn sec2" onClick={() => setSair(true)}>Desligar</button>)}
      {sair && st === 'ligado' && <p className="note">Os próximos eventos enviados pelo app saem do seu Google. No Lar em Dia nada muda.</p>}
    </div>
  );
}

/** Nomes trocados em lançamentos vindos do aviso do banco (ex.: ZP*Santos → Santos Sistemas de Segurança). */
function NomesLembrados() {
  const { apelidos } = useCasa();
  const toast = useToast();
  const lista = Object.entries(apelidos).sort((a, b) => a[1].nome.localeCompare(b[1].nome, 'pt-BR'));
  if (!lista.length) return null;
  const esquecer = async (chave: string) => {
    const antes = apelidos[chave];
    try { await salvarApelido(chave, null); toast(`"${antes.original}" esquecido`, () => salvarApelido(chave, antes)); }
    catch (e) { toast('Erro: ' + (e as Error).message); }
  };
  return (
    <div className="card">
      <h2>Nomes lembrados dos avisos</h2>
      <p className="note">Quando o aviso do banco trouxer o nome da esquerda, o lançamento já abre com o da direita.</p>
      {lista.map(([chave, a]) => (
        <div key={chave} className="apelido-row">
          <span className="note">{a.original}</span><span>→</span><b>{a.nome}</b>
          <button className="btn sec2 mini" onClick={() => void esquecer(chave)} aria-label={'Esquecer ' + a.original}>Esquecer</button>
        </div>
      ))}
    </div>
  );
}

export function Ajustes() {
  const [sub, setSub] = useState<'cartoes' | 'categorias' | 'conta'>(location.hash.endsWith('?conta') ? 'conta' : 'cartoes');
  return <>
    <Seg valor={sub} onChange={setSub} opcoes={[['cartoes', <Rot key="c" ic="cartao">Cartões</Rot>], ['categorias', <Rot key="g" ic="pasta">Categorias</Rot>], ['conta', <Rot key="u" ic="pessoa">Conta</Rot>]]} />
    {sub === 'cartoes' ? <Cartoes /> : sub === 'categorias' ? <Categorias /> : <Conta />}
  </>;
}

function Conta() {
  const { estado, sair } = useAuth();
  const [membros, setMembros] = useState<Record<string, string>>({});
  useEffect(() => onSnapshot(refCasa(), s => setMembros((s.data()?.membros as Record<string, string>) ?? {})), []);
  if (estado.fase !== 'dentro') return null;
  const { user, pessoa } = estado;
  return (
    <div className="grid2">
      <div className="card conta">
        <span className={'av-g grande ' + (pessoa === 'Diego' ? 'd' : 'e')}>{user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : pessoa[0]}</span>
        <div><b>{pessoa}</b><div className="note">{user.email}</div></div>
        <button className="btn sec2" onClick={() => void sair()}><Rot ic="esq">Sair da conta</Rot></button>
      </div>
      <AvisosAgenda pessoa={pessoa} />
      <GoogleAgenda pessoa={pessoa} email={user.email ?? ''} />
      {/Android/i.test(navigator.userAgent) && <div className="card">
        <h2>Lançar a partir do banco</h2>
        <p className="note">No app Android, quando o banco ou a carteira do Google avisarem uma compra, aparece "Lançar R$ X?" e o lançamento já abre preenchido.</p>
        <p className="note"><b>Para ativar:</b> segure o dedo no ícone do Lar em Dia na tela do celular e toque em <b>Avisos do banco</b>.</p>
        <a className="btn sec2" href={'intent://avisos#Intent;scheme=laremdia;package=br.laremdia.app;S.browser_fallback_url=' + encodeURIComponent(location.href.split('#')[0] + '#ajustes') + ';end'}><Rot ic="sino">Tentar abrir os avisos do banco</Rot></a>
      </div>}
      {temWidget() && auth.currentUser?.refreshToken && <div className="card">
        <h2>Widget do mercado</h2>
        <p className="note">Lista de mercado, compromissos e botão para incluir gasto, compromisso ou tarefa, na tela do celular. Ele se liga sozinho quando você abre o app; se não aparecer nada nele, toque no botão.</p>
        <p className="note">O acesso fica guardado só neste celular e sai dele quando você tira o widget da tela.</p>
        <button className="btn sec2" onClick={() => { const t = auth.currentUser?.refreshToken; if (t) location.href = enderecoWidget(t, pessoa); }}><Rot ic="carrinho">Ligar o widget</Rot></button>
      </div>}
      <NomesLembrados />
      <div className="card">
        <h2>Quem tem acesso</h2>
        {(['Diego', 'Eliane'] as const).map(p => { const email = Object.keys(membros).find(k => membros[k] === p);
          return <div key={p} className="membro"><PessoaRot p={p} tam={26} /><span className="note">{email ?? 'ainda não entrou'}</span></div>; })}
        <div className="note" style={{ marginTop: 10 }}>Cada um entra uma vez com a própria conta Google e diz quem é. Depois disso, outras contas não conseguem acessar.</div>
      </div>
    </div>
  );
}

const dia = (s: string) => { const n = parseInt(s); return n >= 1 && n <= 31 ? n : null; };

function Cartoes() {
  const { cartoes } = useCasa();
  const toast = useToast();
  const [novo, setNovo] = useState({ nome: '', f: '', v: '', banco: '' });
  const [confirmar, setConfirmar] = useState<number | null>(null);
  const [estiloDe, setEstiloDe] = useState<number | null>(null);
  const gravar = async (lista: Cartao[], msg?: string, desfazer?: () => unknown) => {
    try { await salvarCartoes(lista); if (msg) toast(msg, desfazer); } catch (e) { toast('Erro: ' + (e as Error).message); }
  };
  const mudar = (i: number, campo: 'fechamento' | 'vencimento', valor: string) => {
    const d = dia(valor); if (!d || cartoes[i][campo] === d) return;
    void gravar(cartoes.map((c, j) => j === i ? { ...c, [campo]: d } : c), `${campo === 'fechamento' ? 'Fechamento' : 'Vencimento'} de ${cartoes[i].nome} atualizado`);
  };
  return (
    <div className="grid2">
      <div className="card"><h2>Meus cartões</h2>
        {cartoes.length ? cartoes.map((c, i) => (
          <div key={c.nome} className="cartao-row2">
            <CartaoMini nome={c.nome} banco={c.banco} linha={(BANCOS.find(b => b.id === c.banco) ?? bancoDoNome(c.nome))?.nome ?? 'Cor automática'} onClick={() => setEstiloDe(estiloDe === i ? null : i)} />
            <div>
            <div className="nm"><button type="button" className={'cc-fav' + (ehFavorito(c, cartoes) ? ' on' : '')} aria-pressed={ehFavorito(c, cartoes)} aria-label={`${c.nome}: favorito`} title="Favorito: aparece primeiro no Novo gasto"
                onClick={() => void gravar(alternarFavorito(cartoes, c.nome), ehFavorito(c, cartoes) ? `${c.nome} saiu dos favoritos` : `${c.nome} é favorito`)}><Icone nome="estrela" tam={19} /></button>
              <button className="linkbtn" style={{ padding: 0 }} onClick={() => setEstiloDe(estiloDe === i ? null : i)}>{estiloDe === i ? 'Fechar' : 'Trocar banco'}</button>
              <button className="mini-del" onClick={() => {
                if (confirmar !== i) { setConfirmar(i); return; }
                setConfirmar(null); const antes = cartoes;
                void gravar(cartoes.filter((_, j) => j !== i), `Cartão ${c.nome} excluído`, () => salvarCartoes(antes));
              }}>{confirmar === i ? 'Confirmar exclusão' : 'Excluir'}</button></div>
            <div className="dias">
              <div><label className="l" htmlFor={`cf${i}`}>Fecha dia</label><input className="inp num" id={`cf${i}`} type="number" min={1} max={31} defaultValue={c.fechamento} onBlur={e => mudar(i, 'fechamento', e.target.value)} /></div>
              <div><label className="l" htmlFor={`cv${i}`}>Vence dia</label><input className="inp num" id={`cv${i}`} type="number" min={1} max={31} defaultValue={c.vencimento} onBlur={e => mudar(i, 'vencimento', e.target.value)} /></div>
            </div></div>
            {estiloDe === i && <div className="full"><EscolherBanco valor={c.banco ?? ''} nome={c.nome} onChange={id => void gravar(cartoes.map((x, j) => j === i ? { ...x, banco: id || undefined } : x), `Visual de ${c.nome} atualizado`)} /></div>}
          </div>
        )) : <div className="vazio">Nenhum cartão cadastrado.</div>}
        <div className="note" style={{ marginTop: 8 }}>Os cartões com estrela aparecem primeiro no Novo gasto. Mudar o fechamento vale para as próximas compras. As já lançadas continuam na fatura em que estão.</div>
      </div>
      <div className="card"><h2>Novo cartão</h2>
        <div style={{ display: 'grid', gap: 12 }}>
          <CartaoPrevia nome={novo.nome} banco={novo.banco} fechamento={dia(novo.f)} vencimento={dia(novo.v)} />
          <div><label className="l" htmlFor="ncNome">Nome do cartão</label><input className="inp" id="ncNome" placeholder="Ex: C6 Eliane" value={novo.nome} onChange={e => setNovo({ ...novo, nome: e.target.value })} /></div>
          <div className="row2">
            <div><label className="l" htmlFor="ncF">Dia fechamento</label><input className="inp num" id="ncF" type="number" min={1} max={31} placeholder="5" value={novo.f} onChange={e => setNovo({ ...novo, f: e.target.value })} /></div>
            <div><label className="l" htmlFor="ncV">Dia vencimento</label><input className="inp num" id="ncV" type="number" min={1} max={31} placeholder="12" value={novo.v} onChange={e => setNovo({ ...novo, v: e.target.value })} /></div>
          </div>
          <div><label className="l">Banco (define o visual do cartão)</label><EscolherBanco valor={novo.banco} nome={novo.nome} onChange={banco => setNovo({ ...novo, banco })} /></div>
          <button className="btn" onClick={() => {
            const nome = novo.nome.trim(), f = dia(novo.f), v = dia(novo.v);
            if (!nome || !f || !v) return toast('Preencha nome, fechamento e vencimento (1 a 31).');
            if (cartoes.some(c => c.nome === nome)) return toast('Já existe um cartão com esse nome.');
            setNovo({ nome: '', f: '', v: '', banco: '' });
            void gravar([...cartoes, { nome, fechamento: f, vencimento: v, ...(novo.banco ? { banco: novo.banco } : {}) }], `Cartão ${nome} adicionado`);
          }}><Rot ic="mais" tam={16}>Adicionar cartão</Rot></button>
        </div>
      </div>
    </div>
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
