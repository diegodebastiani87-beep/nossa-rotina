import { useEffect, useRef, useState, type ReactNode } from 'react';
import { writeBatch } from 'firebase/firestore';
import { db, semEsperar } from '../data/firebase';
import { mudarItem, novoItem, ordenarItens, prepararConclusao, tirarItem } from '../data/mercado';
import { usePrefs } from '../data/preferencias';
import { useCasa } from '../data/store';
import { acharItem, categoriaMercado, chaveProduto, comprasMercado, costumam, lerTexto, nomeProduto, passo, plural, quemMexeu, somarQtd, sugerir, txtQtd, txtQuem, UNIDADES_MERCADO, type ItemMercado } from '../lib/mercado';
import { Sheet, useToast } from '../ui/base';
import { Icone } from '../ui/icones';
import { fecharApp } from '../lib/aviso-banco';
import type { DadosBanco } from '../lib/aviso-banco';
import { marcarPagoNoCartao } from '../lib/para-lancar';
import { hojeISO } from '../lib/datas';
import type { FormaPagamento } from '../types';
import { FecharMercado } from './FecharMercado';

/** Avisa se a gravação for recusada (ex.: sem permissão). */
function useGravar() {
  const toast = useToast();
  return (p: Promise<unknown>) => { p.catch(e => toast('Não foi possível salvar: ' + (e as Error).message)); };
}

/** Conclui a compra sem despesa. Devolve o desfazer. */
export function useConcluirMercado() {
  const { mercado, mercadoUsos } = useCasa();
  return async () => {
    const j = prepararConclusao(mercado, mercadoUsos);
    const rodar = async (f: typeof j.faz) => { const b = writeBatch(db); f(b); await semEsperar(b.commit()); };
    await rodar(j.faz);
    return () => rodar(j.desfaz);
  };
}

/** Lista de mercado (aba do Meu dia). */
export function Mercado({ lancar, concluirJa = false, aoSairConcluir }: { /** compra já concluída e paga sem cartão: segue para o Novo gasto */ lancar: (c: DadosBanco, sair: boolean) => () => void; /** aberto pelo widget: já abre o fechamento e o app fecha no fim */ concluirJa?: boolean; aoSairConcluir?: () => void }) {
  const { mercado: itens, carregado, categorias, gastos } = useCasa();
  const { quem } = usePrefs();
  const toast = useToast(), gravar = useGravar(), concluir = useConcluirMercado();
  const [saindo, setSaindo] = useState<string[]>([]); // recém-marcados: ficam um instante no lugar antes de descer
  const [ordem, setOrdem] = useState<string[] | null>(null); // ordem recém-arrastada, até o banco devolver
  const [cart, setCart] = useState(true);
  const [folha, setFolha] = useState<string | 'concluir' | null>(null);
  // pedido pelo widget: espera a lista carregar; com o carrinho vazio não há o que concluir
  useEffect(() => { if (!concluirJa || !carregado) return; if (itens.some(i => i.ok)) setFolha('concluir'); else aoSairConcluir?.(); }, [concluirJa, carregado]);
  const sairConcluir = () => { setFolha(null); aoSairConcluir?.(); };
  const pagou = (pag: FormaPagamento) => {
    const sair = concluirJa; sairConcluir();
    const folhaSaiu = new Promise(r => setTimeout(r, 200)); // a janela devolve o passo do voltar antes de trocar de tela
    gravar(concluir().then(async desfazer => {
      await folhaSaiu;
      if (pag !== 'Cartão Crédito' && pag !== 'Cartão Débito') {
        const antes = comprasMercado(gastos, categoriaMercado(categorias)), ultima = antes.find(g => g.usuario === quem && g.formaPagamento === pag) ?? antes.find(g => g.usuario === quem);
        const volta = lancar({ id: 'mercado-' + Date.now(), valor: 0, local: ultima?.descricao ?? '', banco: '', dica: '', final: '', debito: false, data: hojeISO(), pag }, sair);
        return toast('Lista concluída', async () => { await desfazer(); volta(); });
      }
      const msg = 'Compra concluída. O gasto entra pelo aviso do banco.';
      marcarPagoNoCartao(true);
      if (sair) fecharApp(msg); else toast(msg, async () => { await desfazer(); marcarPagoNoCartao(false); });
    }));
  };
  useEffect(() => setOrdem(null), [itens]);
  const tempos = useRef<Record<string, number>>({});
  useEffect(() => () => Object.values(tempos.current).forEach(t => window.clearTimeout(t)), []);

  const falta = itens.filter(i => !i.ok || saindo.includes(i.id));
  if (ordem) falta.sort((a, b) => ordem.indexOf(a.id) - ordem.indexOf(b.id));
  const pegos = itens.filter(i => i.ok), noCarrinho = pegos.filter(i => !saindo.includes(i.id));
  const marcar = (i: ItemMercado) => {
    window.clearTimeout(tempos.current[i.id]);
    const tira = () => setSaindo(s => s.filter(x => x !== i.id));
    if (i.ok) tira(); else { setSaindo(s => [...s, i.id]); tempos.current[i.id] = window.setTimeout(tira, 700); }
    gravar(mudarItem(i.id, { ok: !i.ok }));
  };
  const excluir = (i: ItemMercado) => gravar(tirarItem(i).then(d => toast(i.n + ' saiu da lista', d)));
  const linha = (i: ItemMercado, alca?: ReactNode) => <Linha key={i.id} i={i} marcar={() => marcar(i)} excluir={() => excluir(i)} editar={() => setFolha(i.id)} alca={alca} />;
  const aberto = itens.find(i => i.id === folha);

  return (
    <>
      <Adicionar />
      {!itens.length ? <div className="card"><div className="vazio">Lista vazia. Comece a digitar o primeiro item.</div></div> : <>
        <div className="mk-prog"><b>{pegos.length} de {itens.length}</b> no carrinho<span className="bar"><i style={{ width: `${pegos.length / itens.length * 100}%` }} /></span></div>
        <section className="card mk-lista" aria-label="Para pegar">
          {falta.length ? <Ordenavel itens={falta} linha={linha} mudou={ids => { setOrdem(ids); gravar(ordenarItens(ids, itens)); }} /> : <div className="vazio">Tudo no carrinho.</div>}
        </section>
        {noCarrinho.length > 0 && <section className="card mk-lista" aria-label="No carrinho">
          <button type="button" className={'mk-cart' + (cart ? ' ab' : '')} aria-expanded={cart} onClick={() => setCart(!cart)}>No carrinho ({noCarrinho.length})<Icone nome="dir" tam={18} traco={2} /></button>
          {cart && noCarrinho.map(i => linha(i))}
        </section>}
        <div className="dica-sw mk-dica">Deslize o item: → marca, ← exclui</div>
        {pegos.length > 0 && <button type="button" className="btn" onClick={() => setFolha('concluir')}>Concluir compra</button>}
      </>}
      {aberto && <Detalhes i={aberto} excluir={() => excluir(aberto)} fechar={() => setFolha(null)} />}
      {folha === 'concluir' && pegos.length > 0 && <FecharMercado pegos={pegos.length} faltou={itens.length - pegos.length} escolher={pagou} fechar={sairConcluir} />}
    </>
  );
}

/** Arrastar a linha para o lado: → marca ou desmarca, ← exclui. Vale ao soltar; se não chegou no ponto, volta. */
function useLado(marcar: () => void, excluir: () => void) {
  const [x, setX] = useState(0);
  const [solto, setSolto] = useState(true);
  const s = useRef<{ x0: number; y0: number; lado: boolean } | null>(null), arrastou = useRef(false), t = useRef(0);
  useEffect(() => () => window.clearTimeout(t.current), []);
  const parar = (vale: boolean) => {
    const lado = s.current?.lado; s.current = null; setSolto(true);
    if (!lado) return;
    if (vale && x <= -LADO) { setX(-window.innerWidth); t.current = window.setTimeout(() => { excluir(); t.current = window.setTimeout(() => setX(0), 1500); }, 180); return; } // sai da tela; volta se a gravação falhar
    setX(0);
    if (vale && x >= LADO) marcar();
  };
  return { x, solto, eventos: {
    onPointerDown: (e: React.PointerEvent) => { arrastou.current = false; if (e.button > 0 || (e.target as Element).closest('.mk-al')) return; s.current = { x0: e.clientX, y0: e.clientY, lado: false }; },
    onPointerMove: (e: React.PointerEvent) => {
      const p = s.current; if (!p) return;
      const dx = e.clientX - p.x0, dy = e.clientY - p.y0;
      if (!p.lado) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) { p.lado = arrastou.current = true; setSolto(false); e.currentTarget.setPointerCapture(e.pointerId); }
        else { if (Math.abs(dy) > 10) s.current = null; return; }
      }
      setX(dx);
    },
    onPointerUp: () => parar(true), onPointerCancel: () => parar(false),
    // soltar em cima do nome não pode contar como toque
    onClickCapture: (e: React.MouseEvent) => { if (arrastou.current) { arrastou.current = false; e.preventDefault(); e.stopPropagation(); } }
  } };
}
const LADO = 90;

function Linha({ i, marcar, excluir, editar, alca }: { i: ItemMercado; marcar: () => void; excluir: () => void; editar: () => void; alca?: ReactNode }) {
  const { quem } = usePrefs();
  const { x, solto, eventos } = useLado(marcar, excluir);
  return (
    <div className="mk-des" data-id={i.id}>
    {x !== 0 && <div className={'mk-fundo ' + (x < 0 ? 'exc' : 'mar') + (Math.abs(x) >= LADO ? ' vai' : '')} aria-hidden="true"><Icone nome={x < 0 ? 'lixeira' : 'check'} tam={20} traco={2.2} />{x < 0 ? 'Excluir' : i.ok ? 'Desmarcar' : 'Marcar'}</div>}
    <div className={'md-item mk' + (i.ok ? ' feito' : '') + (solto ? ' solto' : '')} style={x ? { transform: `translateX(${x}px)` } : undefined} {...eventos}>
      <button type="button" className={'md-ck' + (i.ok ? ' on' : '')} aria-label={`${i.ok ? 'Desmarcar' : 'Marcar'}: ${i.n}`} onClick={marcar}><span>{i.ok && <Icone nome="check" tam={15} traco={3} />}</span></button>
      <button type="button" className="md-tx" onClick={marcar}><span className="ag-t">{i.n}</span>{i.obs && <span className="note">{i.obs}</span>}</button>
      <span className="mk-dir">
        {quemMexeu(i) !== quem && <span className={'pes-av ' + (quemMexeu(i) === 'Eliane' ? 'e' : 'd')} style={{ width: 20, height: 20 }} title={txtQuem(i)}>{quemMexeu(i)[0]}</span>}
        <button type="button" className={'mk-q' + (i.q ? '' : ' vaz')} aria-label={'Quantidade e detalhes: ' + i.n} onClick={editar}>{txtQtd(i) || 'Qtd'}</button>
        {alca}
      </span>
    </div>
    </div>
  );
}

// ===== arrastar pelo tracinho =====
interface Arraste { el: HTMLElement; irmaos: HTMLElement[]; tops: number[]; de: number; para: number; y0: number; y: number; s0: number; timer: number }
function Ordenavel({ itens, linha, mudou }: { itens: ItemMercado[]; linha: (i: ItemMercado, alca: ReactNode) => ReactNode; mudou: (ids: string[]) => void }) {
  const cx = useRef<HTMLDivElement>(null), a = useRef<Arraste | null>(null);
  const mover = () => {
    const x = a.current; if (!x) return;
    const h = x.el.offsetHeight, ult = x.irmaos.length - 1;
    const topo = Math.max(0, Math.min(x.tops[ult] + x.irmaos[ult].offsetHeight - h, x.tops[x.de] + x.y - x.y0 + window.scrollY - x.s0));
    x.para = x.de;
    x.irmaos.forEach((e, k) => {
      if (k === x.de) return;
      const meio = x.tops[k] + e.offsetHeight / 2;
      const sobe = k > x.de && topo + h > meio, desce = k < x.de && topo < meio;
      if (sobe) x.para = Math.max(x.para, k); if (desce) x.para = Math.min(x.para, k);
      e.style.transform = sobe ? `translateY(${-h}px)` : desce ? `translateY(${h}px)` : '';
    });
    x.el.style.transform = `translateY(${topo - x.tops[x.de]}px)`;
  };
  const parar = (vale: boolean) => {
    const x = a.current; if (!x) return;
    a.current = null; window.clearInterval(x.timer);
    x.irmaos.forEach(e => { e.style.transform = ''; e.classList.remove('arr', 'cede'); });
    if (vale && x.para !== x.de) { const ids = x.irmaos.map(e => e.dataset.id!); ids.splice(x.para, 0, ...ids.splice(x.de, 1)); mudou(ids); }
  };
  useEffect(() => () => parar(false), []); // eslint-disable-line react-hooks/exhaustive-deps
  const pegar = (e: React.PointerEvent<HTMLElement>) => {
    if (e.button > 0 || a.current) return;
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
    const irmaos = [...cx.current!.children] as HTMLElement[], el = e.currentTarget.closest<HTMLElement>('.mk-des')!;
    irmaos.forEach(i => i.classList.add(i === el ? 'arr' : 'cede'));
    a.current = { el, irmaos, tops: irmaos.map(i => i.offsetTop - irmaos[0].offsetTop), de: irmaos.indexOf(el), para: irmaos.indexOf(el), y0: e.clientY, y: e.clientY, s0: window.scrollY,
      // perto da borda, a página rola sozinha
      timer: window.setInterval(() => { const y = a.current!.y, v = y < 110 ? -7 : y > window.innerHeight - 130 ? 7 : 0; if (v) { window.scrollBy(0, v); mover(); } }, 16) };
  };
  const tecla = (e: React.KeyboardEvent, k: number) => {
    const p = e.key === 'ArrowUp' ? k - 1 : e.key === 'ArrowDown' ? k + 1 : -1;
    if (p < 0 || p >= itens.length) return;
    e.preventDefault();
    const ids = itens.map(i => i.id); [ids[k], ids[p]] = [ids[p], ids[k]]; mudou(ids);
  };
  return <div className="mk-ordem" ref={cx}>{itens.map((i, k) => linha(i,
    <button type="button" className="mk-al" aria-label={`Mudar a ordem de ${i.n}. Use as setas para cima e para baixo.`} onPointerDown={pegar} onKeyDown={e => tecla(e, k)}
      onPointerMove={e => { if (a.current) { a.current.y = e.clientY; mover(); } }} onPointerUp={() => parar(true)} onPointerCancel={() => parar(false)}><Icone nome="alca" tam={20} traco={2} /></button>))}</div>;
}

// ===== incluir com sugestão =====
function Adicionar() {
  const { mercado: itens, mercadoUsos: usos } = useCasa();
  const { quem } = usePrefs();
  const toast = useToast(), gravar = useGravar();
  const [texto, setTexto] = useState('');
  const [foco, setFoco] = useState(false);
  const [ultimo, setUltimo] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const { n, q, un } = lerTexto(texto), qtd = q ? ' · ' + txtQtd({ q, un }) : '';
  const l = texto.trim() ? sugerir(n, usos) : [], u = itens.find(i => i.id === ultimo && !i.ok), atalhos = costumam(usos, itens);

  const incluir = (nome: string) => {
    if (!nome.trim()) return;
    const certo = nomeProduto(nome, usos), ja = acharItem(itens, certo);
    if (ja) {
      if (ja.ok) gravar(mudarItem(ja.id, { ok: false, q, un, ed: quem })); else if (q) gravar(mudarItem(ja.id, { q, un, ed: quem }));
      toast(ja.ok ? ja.n + ' voltou para a lista' : ja.n + ' já está na lista'); setUltimo(ja.id);
    } else { const r = novoItem({ n: certo, q, un, obs: '', por: quem }, itens); gravar(r.gravado); setUltimo(r.id); }
    setTexto(''); campo.current?.focus({ preventScroll: true });
  };
  const semPerderFoco = (e: React.SyntheticEvent) => e.preventDefault(); // tocar numa sugestão não fecha o teclado
  const op = (nome: string, rotulo: ReactNode) => {
    const ja = itens.some(i => !i.ok && chaveProduto(i.n) === chaveProduto(nome));
    return <button key={nome + (rotulo === nome)} type="button" className={'mk-op' + (ja ? ' ja' : '')} onClick={() => incluir(nome)}><span>{rotulo}{qtd}</span>{ja && <small>já na lista</small>}</button>;
  };
  return (
    <form onSubmit={e => { e.preventDefault(); incluir(n); }}>
      <div className="mk-add"><Icone nome="mais" tam={20} traco={2.2} />
        <input ref={campo} className="inp" autoComplete="off" enterKeyHint="done" maxLength={60} placeholder="Adicionar item. Ex.: 2 leite" aria-label="Adicionar item" value={texto}
          onChange={e => setTexto(e.target.value)} onFocus={() => setFoco(true)} onBlur={() => { setFoco(false); setUltimo(''); }} />
        <button className="ok" aria-label="Adicionar" onMouseDown={semPerderFoco}><Icone nome="check" tam={20} traco={2.4} /></button>
      </div>
      <div className="mk-sug" onMouseDown={semPerderFoco}>
        {texto.trim() ? <div className="mk-caixa">
          {l.map(p => op(p, <Realce nome={p} busca={n} />))}
          {!l.some(p => chaveProduto(p) === chaveProduto(n)) && op(n, `Adicionar “${n}”`)}
        </div> : foco && <>
          {u && <div className="mk-ult"><Icone nome="check" tam={18} traco={2.6} /><span>{u.n}</span><div className="mk-pas">
            <button type="button" aria-label="Diminuir quantidade" onClick={() => gravar(mudarItem(u.id, { ...somarQtd(u, -1), ed: quem }))}>−</button><em>{txtQtd(u) || 'Qtd'}</em>
            <button type="button" aria-label="Aumentar quantidade" onClick={() => gravar(mudarItem(u.id, { ...somarQtd(u, 1), ed: quem }))}>+</button></div></div>}
          {atalhos.nomes.length > 0 && <><div className="mk-freq">{atalhos.daCasa ? 'Vocês costumam comprar' : 'Sugestões'}</div>
            <div className="chips">{atalhos.nomes.map(p => <button key={p} type="button" className="chip" onClick={() => incluir(p)}>{p}</button>)}</div></>}
        </>}
      </div>
    </form>
  );
}
function Realce({ nome, busca }: { nome: string; busca: string }) {
  const lim = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const b = lim(busca.trim()), k = lim(nome).indexOf(b);
  return k < 0 ? <>{nome}</> : <>{nome.slice(0, k)}<b>{nome.slice(k, k + b.length)}</b>{nome.slice(k + b.length)}</>;
}

function Detalhes({ i, excluir, fechar }: { i: ItemMercado; excluir: () => void; fechar: () => void }) {
  const gravar = useGravar(), { quem } = usePrefs();
  const [qt, setQt] = useState(i.q ? String(i.q).replace('.', ',') : '');
  const [un, setUn] = useState(i.un);
  const [obs, setObs] = useState(i.obs);
  const v = parseFloat(qt.replace(',', '.')) || 0;
  const mais = (d: number) => { const n = Math.round((v + d) * 1000) / 1000; setQt(n > 0 ? String(n).replace('.', ',') : ''); };
  return (
    <Sheet onClose={fechar} titulo={i.n}>
      <h3>{i.n}</h3><div className="note">{txtQuem(i)}. Tudo aqui é opcional.</div>
      <form className="mk-form" onSubmit={e => { e.preventDefault(); const q = v > 0 ? v : un ? 1 : null, o = obs.trim(); if (q !== i.q || un !== i.un || o !== i.obs) gravar(mudarItem(i.id, { q, un, obs: o, ed: quem })); fechar(); }}>
        <div><label className="l" htmlFor="mkQ">Quantidade</label><div className="mk-dois">
          <div className="stepper"><div className="box"><button type="button" aria-label="Diminuir" onClick={() => mais(-passo(un))}>−</button><input id="mkQ" inputMode="decimal" placeholder="–" value={qt} onChange={e => setQt(e.target.value.replace(/[^\d.,]/g, '').slice(0, 7))} /><button type="button" aria-label="Aumentar" onClick={() => mais(passo(un))}>+</button></div></div>
          <select className="inp" aria-label="Unidade" value={un} onChange={e => setUn(e.target.value)}>{UNIDADES_MERCADO.map(([k, r]) => <option key={k} value={k}>{r}</option>)}</select></div></div>
        <div><label className="l" htmlFor="mkO">Observação</label><input id="mkO" className="inp" maxLength={80} value={obs} onChange={e => setObs(e.target.value)} placeholder="Marca, tipo, tamanho" /></div>
        <button className="btn">Salvar</button>
        <button type="button" className="btn dan" onClick={() => { fechar(); excluir(); }}>Excluir da lista</button>
      </form>
    </Sheet>
  );
}

/** Card do Início: fica sempre visível, é a entrada mais rápida da lista. */
export function MercadoInicio({ abrir }: { abrir: () => void }) {
  const f = useCasa().mercado.filter(i => !i.ok);
  return (
    <button type="button" className="ag-inicio mk-inicio" onClick={abrir}>
      <Icone nome="carrinho" tam={18} /><b>Mercado</b><span>{f.length ? plural(f.length) : 'nada para comprar'}</span><em>Abrir lista<Icone nome="dir" tam={16} /></em>
    </button>
  );
}
