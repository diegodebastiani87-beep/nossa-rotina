import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { useDia } from '../data/dia';
import { useCasa } from '../data/store';
import { DIAS_SEMANA, idxLongo, MESES } from '../lib/datas';
import { aplicarFiltros, buscarTexto, itensDoMes, soma, somaDe, type Item, type ModoMes } from '../lib/consultas';
import { FORMAS_PAGAMENTO, type FormaPagamento, type Pessoa } from '../types';
import { Chips, Seg, Sheet } from '../ui/base';
import { Din } from '../ui/din';
import { Icone, PessoaRot, Rot } from '../ui/icones';
import { LancSwipe } from './LancRow';

export function Lancamentos({ mes, setMes, mesHoje }: { mes: number; setMes: (m: number) => void; mesHoje: number }) {
  const { gastos, cartoes } = useCasa();
  const [pessoa, setPessoa] = useState<Pessoa | ''>('');
  const [modo, setModo] = useState<ModoMes>('compra');
  const [pag, setPag] = useState<FormaPagamento | ''>('');
  const [cartao, setCartao] = useState('');
  const { cuidados, registros } = useDia();
  const [texto, setTexto] = useState('');
  const [limite, setLimite] = useState(100);
  const busca = texto.trim(), modoLista: ModoMes = busca ? 'compra' : modo;
  const it = useMemo(() => {
    const base = aplicarFiltros(itensDoMes(gastos, busca ? null : mes, modoLista), { pessoa, pagamento: pag, cartao: pag === 'Cartão Crédito' ? cartao : '' });
    if (!busca) return base;
    // acha também pelo nome da tarefa da rotina a que o custo pertence
    const nome = new Map(cuidados.map(c => [c.id, c.nome])), tarefa = new Map(registros.map(r => [r.id, nome.get(r.cuidado) ?? '']));
    return buscarTexto(base, busca, x => (x.registro && tarefa.get(x.registro)) || '');
  }, [gastos, mes, modoLista, pessoa, pag, cartao, busca, cuidados, registros]);
  const ordenados = [...it].sort((a, b) => b.data.localeCompare(a.data)), mostrar = busca ? ordenados.slice(0, limite) : ordenados;
  const porDia = new Map<string, Item[]>();
  mostrar.forEach(x => porDia.set(x.data, [...(porDia.get(x.data) ?? []), x]));

  const [filtrando, setFiltrando] = useState(false);
  const fecharFiltros = useCallback(() => setFiltrando(false), []);
  const d = Math.max(0, somaDe(it, 'Diego')), e = Math.max(0, somaDe(it, 'Eliane')), base = d + e;
  const ativos: [string, string, () => void][] = [];
  if (pessoa) ativos.push(['p', pessoa, () => setPessoa('')]);
  if (pag) ativos.push(['f', FORMAS_PAGAMENTO.find(x => x.valor === pag)?.curto ?? pag, () => setPag('')]);
  if (pag === 'Cartão Crédito' && cartao) ativos.push(['c', cartao, () => setCartao('')]);
  if (modo === 'fatura' && !busca) ativos.push(['m', 'Mês da fatura', () => setModo('compra')]);
  const nFiltros = ativos.length;
  const limpar = () => { setPessoa(''); setPag(''); setCartao(''); setModo('compra'); };

  return (
    <>
      <div className="card lc-topo">
        <div className="lc-lin">{busca ? <b className="lc-periodo">Todo o período</b> : <div className="lc-mes">
          <button type="button" onClick={() => setMes(mes - 1)} aria-label="Mês anterior"><Icone nome="esq" tam={18} /></button><b>{idxLongo(mes)}</b>
          <button type="button" onClick={() => setMes(mes + 1)} disabled={mes >= mesHoje} aria-label="Próximo mês"><Icone nome="dir" tam={18} /></button>
        </div>}<span className="note">{it.length === 1 ? '1 lançamento' : `${it.length} lançamentos`}</span></div>
        <div className="lc-tot num"><Din v={soma(it)} /></div>
        <div className="lc-barra" aria-hidden="true">{base > 0 && <><i className="d" style={{ flexGrow: d }} /><i className="e" style={{ flexGrow: e }} /></>}</div>
        <div className="lc-lin lc-pes">{([['Diego', d, 'd'], ['Eliane', e, 'e']] as const).map(([p, v, c]) => <span key={p}><i className={'who ' + c} />{p} <b className="num">{base > 0 ? Math.round(v / base * 100) : 0}%</b> <span className="num"><Din v={somaDe(it, p)} /></span></span>)}</div>
      </div>
      <div className="lc-busca">
        <input type="search" className="inp" aria-label="Buscar nos gastos" placeholder="Buscar gasto" autoComplete="off" enterKeyHint="search" value={texto}
          onChange={ev => { setTexto(ev.target.value); setLimite(100); }} onKeyDown={ev => { if (ev.key === 'Enter') ev.currentTarget.blur(); }} />
        <button type="button" className={'lc-filtro' + (nFiltros ? ' on' : '')} aria-haspopup="dialog" onClick={() => setFiltrando(true)}><Icone nome="filtro" tam={18} />Filtros{nFiltros > 0 && <b>{nFiltros}</b>}</button>
      </div>
      {nFiltros > 0 && <div className="lc-ativos">{ativos.map(([k, rot, tirar]) => <button key={k} type="button" onClick={tirar} aria-label={'Tirar filtro: ' + rot}>{rot}<Icone nome="x" tam={14} /></button>)}</div>}
      {filtrando && <Sheet onClose={fecharFiltros} titulo="Filtros">
        <div className="lc-folha">
          <h3>Filtros</h3>
          <div><span className="l">Quem</span><Chips valor={pessoa} onChange={setPessoa} opcoes={[['', <Rot key="t" ic="usuarios">Todos</Rot>], ['Diego', <PessoaRot key="d" p="Diego" />], ['Eliane', <PessoaRot key="e" p="Eliane" />]]} /></div>
          <div><span className="l">Pagamento</span><Chips valor={pag} onChange={setPag} opcoes={[['', 'Todos'], ...FORMAS_PAGAMENTO.map(x => [x.valor, <Rot key={x.valor} ic={x.icone}>{x.curto}</Rot>] as [FormaPagamento, ReactNode])]} /></div>
          {pag === 'Cartão Crédito' && <div><span className="l">Cartão</span><Chips valor={cartao} onChange={setCartao} opcoes={[['', 'Todos'], ...cartoes.map(c => [c.nome, c.nome] as [string, ReactNode])]} /></div>}
          {!busca && <div><span className="l">Contar pelo</span><Seg valor={modo} onChange={setModo} opcoes={[['compra', 'Mês da compra'], ['fatura', 'Mês da fatura']]} /></div>}
          <button type="button" className="btn" onClick={fecharFiltros}>Ver {it.length === 1 ? '1 lançamento' : `${it.length} lançamentos`}</button>
          {nFiltros > 0 && <button type="button" className="btn sec2" onClick={limpar}>Limpar filtros</button>}
        </div>
      </Sheet>}
      <div className="card">
        {porDia.size ? <>
          {[...porDia.entries()].map(([dia, xs]) => { const dt = new Date(dia + 'T12:00');
            return <div key={dia}><div className="dia"><span>{DIAS_SEMANA[dt.getDay()]}, {dt.getDate()} {MESES[dt.getMonth()]}{busca ? ` ${dt.getFullYear()}` : ''}</span><span className="num"><Din v={soma(xs)} /></span></div>
              {xs.map(x => <LancSwipe key={x.id} g={x} modo={modoLista} />)}</div>; })}
          {it.length > mostrar.length && <button className="btn sec2" style={{ marginTop: 12 }} onClick={() => setLimite(limite + 100)}>Mostrar mais ({it.length - mostrar.length})</button>}
          <div className="dica-sw">Deslize → para excluir, ← para editar. Ou toque/clique para ver as opções. Toque em um valor desfocado para ver só ele.</div>
        </> : <div className="vazio">{busca ? 'Nada encontrado com esse texto.' : 'Nenhum lançamento neste mês.'}</div>}
      </div>
    </>
  );
}
