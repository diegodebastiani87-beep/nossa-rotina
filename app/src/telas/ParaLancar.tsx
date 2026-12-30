import { useState } from 'react';
import { useCasa } from '../data/store';
import { acharApelido, nomeBonito, type DadosBanco } from '../lib/aviso-banco';
import { isoDia, rotuloDia } from '../lib/agenda';
import { brl, fmtData } from '../lib/datas';
import { jaLancada, resolver, useParaLancar } from '../lib/para-lancar';
import { FORMAS_PAGAMENTO } from '../types';
import { useToast } from '../ui/base';
import { BANCOS, Icone } from '../ui/icones';

/** Compras avisadas pelo banco neste celular e ainda não lançadas. Sem nada pendente, não aparece. */
export function ParaLancar({ lancar }: { lancar: (d: DadosBanco) => void }) {
  const itens = useParaLancar();
  const { gastos, apelidos, carregado, hoje } = useCasa();
  const toast = useToast();
  const [todas, setTodas] = useState(false);
  const [aberto, setAberto] = useState(false); // fechado, mostra só a quantidade: os valores não aparecem de cara
  if (!itens.length || !carregado) return null;
  if (!aberto) return (
    <button type="button" className="ag-inicio mk-inicio" aria-expanded={false} onClick={() => setAberto(true)}>
      <Icone nome="cartao" tam={18} /><b>Para lançar</b><span>{itens.length === 1 ? '1 compra' : `${itens.length} compras`}</span><em>Ver<Icone nome="dir" tam={16} /></em>
    </button>
  );
  const h = isoDia(hoje), vis = todas ? itens : itens.slice(0, 3);
  return (
    <section className="ag-inicio paralancar">
      <div className="ai-cab"><h2><Icone nome="cartao" tam={18} /> Para lançar</h2><button onClick={() => setAberto(false)} aria-expanded={true}>Fechar</button></div>
      <div className="note">Compras deste celular que falta lançar. Só você vê.</div>
      {vis.map(d => {
        const nome = acharApelido(apelidos, d.local)?.nome ?? (nomeBonito(d.local) || (d.pag ? 'Compra do mercado' : 'Compra')), igual = d.valor ? jaLancada(gastos, d) : undefined;
        const cartao = d.pag ? 'Mercado · ' + FORMAS_PAGAMENTO.find(f => f.valor === d.pag)?.curto : (d.dica || BANCOS.find(b => b.id === d.banco)?.nome || '') + (d.final ? ' ••' + d.final : '');
        const tirar = (msg: string) => toast(msg, resolver(d));
        return (
          <div key={d.id} className="paralancar-item">
            <span className="ai-t"><b>{nome}</b><small>{rotuloDia(d.data, h).replace(/,.*/, '')}{cartao && ' · ' + cartao.trim()}</small></span>
            {d.valor ? <b className="num">{brl(d.valor)}</b> : <small className="paralancar-sv">Falta o valor</small>}
            {igual && <span className="paralancar-igual">Já existe um gasto de <span className="num">{brl(d.valor)}</span> em {fmtData(igual.data)}: {igual.descricao}. É o mesmo?</span>}
            <span className="paralancar-b">
              <button type="button" className="btn sec2 sm" aria-label={(igual ? 'É o mesmo: ' : 'Ignorar: ') + nome} onClick={() => tirar(igual ? 'Retirado da lista' : 'Compra ignorada')}>{igual ? 'É o mesmo' : 'Ignorar'}</button>
              <button type="button" className={'btn sm' + (igual ? ' sec2' : '')} aria-label={'Lançar: ' + nome} onClick={() => lancar(d)}>{igual ? 'É outro, lançar' : 'Lançar'}</button>
            </span>
          </div>
        );
      })}
      {itens.length > 3 && <button className="ai-mais" onClick={() => setTodas(!todas)}>{todas ? 'Mostrar menos' : `+ ${itens.length - 3} para lançar`}</button>}
    </section>
  );
}
