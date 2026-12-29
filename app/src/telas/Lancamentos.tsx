import { useMemo, useState } from 'react';
import { useDia } from '../data/dia';
import { useCasa } from '../data/store';
import { brl, DIAS_SEMANA, MESES, nomeMes } from '../lib/datas';
import { aplicarFiltros, buscarTexto, itensDoMes, soma, somaDe, type Item, type ModoMes } from '../lib/consultas';
import { FORMAS_PAGAMENTO, type FormaPagamento, type Pessoa } from '../types';
import { Chips, Seg } from '../ui/base';
import { PessoaRot, Rot } from '../ui/icones';
import { LancSwipe } from './LancRow';

export function Lancamentos({ mes }: { mes: number }) {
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

  return (
    <>
      <input type="search" className="inp busca" aria-label="Buscar nos gastos" placeholder="Buscar: Barbearia, Tigrão…" autoComplete="off" enterKeyHint="search" value={texto}
        onChange={e => { setTexto(e.target.value); setLimite(100); }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
      <div className="card">
        <div className="totbar">
          <div><div className="note">{busca ? `${it.length} ${it.length === 1 ? 'lançamento' : 'lançamentos'} em todo o período` : `Total de ${nomeMes(mes)}`}{pessoa || pag ? ' (filtrado)' : ''}</div><div className="big num">{brl(soma(it))}</div></div>
          <div className="p"><span className="who d" />Diego<b className="num">{brl(somaDe(it, 'Diego'))}</b></div>
          <div className="p"><span className="who e" />Eliane<b className="num">{brl(somaDe(it, 'Eliane'))}</b></div>
        </div>
      </div>
      <div className="filtrobar">
        <Chips valor={pessoa} onChange={setPessoa} opcoes={[['', <Rot key="t" ic="usuarios">Todos</Rot>], ['Diego', <PessoaRot key="d" p="Diego" />], ['Eliane', <PessoaRot key="e" p="Eliane" />]]} />
        {!busca && <Seg className="minitog" valor={modo} onChange={setModo} opcoes={[['compra', <Rot key="c" ic="sacola">Mês da compra</Rot>], ['fatura', <Rot key="f" ic="calendario">Mês da fatura</Rot>]]} />}
      </div>
      <div className="filtros" style={{ marginBottom: 12 }}>
        <div><label className="l" htmlFor="lcPag">Pagamento</label><select className="inp" id="lcPag" value={pag} onChange={e => setPag(e.target.value as FormaPagamento | '')}><option value="">Todos</option>{FORMAS_PAGAMENTO.map(f => <option key={f.valor} value={f.valor}>{f.valor}</option>)}</select></div>
        {pag === 'Cartão Crédito' && <div><label className="l" htmlFor="lcCar">Cartão</label><select className="inp" id="lcCar" value={cartao} onChange={e => setCartao(e.target.value)}><option value="">Todos</option>{cartoes.map(c => <option key={c.nome}>{c.nome}</option>)}</select></div>}
      </div>
      <div className="card">
        {porDia.size ? <>
          {[...porDia.entries()].map(([d, xs]) => { const dt = new Date(d + 'T12:00');
            return <div key={d}><div className="dia"><span>{DIAS_SEMANA[dt.getDay()]}, {dt.getDate()} {MESES[dt.getMonth()]}{busca ? ` ${dt.getFullYear()}` : ''}</span><span className="num">{brl(soma(xs))}</span></div>
              {xs.map(x => <LancSwipe key={x.id} g={x} modo={modoLista} />)}</div>; })}
          {it.length > mostrar.length && <button className="btn sec2" style={{ marginTop: 12 }} onClick={() => setLimite(limite + 100)}>Mostrar mais ({it.length - mostrar.length})</button>}
          <div className="dica-sw">Deslize → para excluir, ← para editar. Ou toque/clique para ver as opções.</div>
        </> : <div className="vazio">{busca ? 'Nada encontrado com esse texto.' : 'Nenhum lançamento neste mês.'}</div>}
      </div>
    </>
  );
}
