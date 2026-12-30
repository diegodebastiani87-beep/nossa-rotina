import { Din } from '../ui/din';
import { useMemo } from 'react';
import { useCasa } from '../data/store';
import { diasNoMes, hojeISO, mesDe, nomeMes } from '../lib/datas';
import { itensDoMes, soma, type Item } from '../lib/consultas';

/** Acumulado do mês dia a dia (compras de antes do dia 1 que caíram neste mês entram no dia 1). */
function acumulado(xs: Item[], mes: number, ateDia: number) {
  const porDia = new Array(ateDia + 1).fill(0);
  for (const x of xs) { const d = mesDe(x.data) < mes ? 1 : Math.min(Number(x.data.slice(8, 10)), ateDia); porDia[d] += x.v; }
  let s = 0; return porDia.map(v => (s += v));
}

/** Ritmo das compras feitas no mês (pela data da compra), acumulado dia a dia × mês anterior. */
export function Ritmo({ mes }: { mes: number }) {
  const { gastos, hoje } = useCasa();
  const hojeIso = hojeISO();
  const compA = useMemo(() => itensDoMes(gastos, mes, 'compra').filter(x => x.data <= hojeIso), [gastos, mes, hojeIso]);
  const compB = useMemo(() => itensDoMes(gastos, mes - 1, 'compra'), [gastos, mes]);
  const nDias = diasNoMes(mes), ate = mes === hoje.getFullYear() * 12 + hoje.getMonth() ? hoje.getDate() : nDias;
  const curA = acumulado(compA, mes, ate), curB = acumulado(compB, mes - 1, diasNoMes(mes - 1));
  const maxY = Math.max(1, curA[ate], curB[curB.length - 1]);
  const W = 300, H = 72;
  const px = (i: number) => ((i - 1) / Math.max(1, nDias - 1)) * W, py = (v: number) => H - (v / maxY) * (H - 6) - 3;
  const linha = (c: number[], ultimo: number) => c.slice(1, ultimo + 1).map((v, i) => `${i ? 'L' : 'M'}${px(i + 1).toFixed(1)},${py(v).toFixed(1)}`).join(' ');
  const pA = linha(curA, ate), pB = linha(curB, Math.min(nDias, curB.length - 1));
  return (
    <div className="resumo-card" style={{ marginBottom: 14 }}>
      <div className="rc-leg-t">Ritmo de compras</div>
      <svg className="rc-graf" viewBox={`0 -2 ${W} ${H + 4}`} preserveAspectRatio="none" aria-label={`Acumulado de ${nomeMes(mes)} comparado com ${nomeMes(mes - 1)}`}>
        {pB && <path d={pB} className="l-ant" />}
        {pA && <path d={`${pA} L${px(ate).toFixed(1)},${H} L0,${H} Z`} className="a-atual" />}
        {pA && <path d={pA} className="l-atual" />}
        {pA && <circle cx={px(ate)} cy={py(curA[ate])} r="3.5" className="p-atual" />}
      </svg>
      <div className="rc-leg"><span><i className="l1" />{nomeMes(mes)} <b className="num"><Din v={curA[ate]} /></b></span><span><i className="l2" />{nomeMes(mes - 1)} <b className="num"><Din v={soma(compB)} /></b></span></div>
    </div>
  );
}
