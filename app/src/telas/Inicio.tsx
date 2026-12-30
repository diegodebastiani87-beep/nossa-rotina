import { useState } from 'react';
import { useCasa } from '../data/store';
import { brl, DIAS_SEMANA, hojeISO, isoLocal, mesDe } from '../lib/datas';
import { itensDoMes, soma } from '../lib/consultas';
import { AgendaInicio } from './AgendaInicio';
import { ParaLancar } from './ParaLancar';
import { MercadoInicio } from './Mercado';
import type { DadosBanco } from '../lib/aviso-banco';

/** Início: o dia da casa. Nenhum valor em dinheiro aparece sem um toque, para o app poder ser aberto na frente de outras pessoas.
    Total do mês e divisão ficam em Gastos e Análise; faturas e parcelas, em Faturas. */
export function Inicio({ ir, lancarCompra }: { ir: (v: string) => void; lancarCompra: (d: DadosBanco) => void }) {
  const { hoje } = useCasa();
  return (
    <div className="home">
      <div className="home-a">
        <AgendaInicio hoje={hoje} irAgenda={() => ir('agenda-lista')} irDia={() => ir('meu-dia')} />
        <MercadoInicio abrir={() => ir('mercado')} />
        <ParaLancar lancar={lancarCompra} />
      </div>
      <div className="home-b"><SeteDias /></div>
    </div>
  );
}

/** Gastos dos últimos 7 dias pela data da compra: só o desenho; o total abre com um toque e volta fechado. */
function SeteDias() {
  const { gastos, hoje } = useCasa();
  const [ver, setVer] = useState(false);
  const hojeIso = hojeISO();
  const dias = Array.from({ length: 7 }, (_, i) => { const dt = new Date(hoje); dt.setDate(dt.getDate() - 6 + i); return isoLocal(dt); });
  const porDia = dias.map(iso => soma(itensDoMes(gastos, mesDe(iso), 'compra').filter(x => x.data === iso)));
  const maxDia = Math.max(1, ...porDia);
  return (
    <section className="ag-inicio">
      <div className="ai-cab"><h2>Últimos 7 dias</h2><button onClick={() => setVer(!ver)} aria-expanded={ver}>{ver ? 'Ocultar total' : 'Ver total'}</button></div>
      <div className="semana2">
        {dias.map((iso, i) => (
          <div key={iso} className={'d' + (iso === hojeIso ? ' hoje' : '')}>
            <div className="d-bar"><i style={{ height: `${Math.max(porDia[i] > 0 ? 4 : 0, porDia[i] / maxDia * 100)}%` }} /></div>
            <span>{iso === hojeIso ? 'hoje' : DIAS_SEMANA[new Date(iso + 'T12:00').getDay()]}</span>
          </div>
        ))}
      </div>
      {ver && <div className="sem-tot"><span>Total dos 7 dias</span><b className="num">{brl(porDia.reduce((s, v) => s + v, 0))}</b></div>}
    </section>
  );
}
