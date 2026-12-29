import { useAgenda } from '../data/agenda';
import { useDia } from '../data/dia';
import { montarDia, txtQuando, type LinhaDia } from '../lib/dia';
import { inicioSemana, isoDia, mensagemDoDia, ordenar, rotuloDia, somaDias, type Compromisso } from '../lib/agenda';
import { useToast } from '../ui/base';
import { Icone } from '../ui/icones';

const abrir = (id: string) => { location.hash = 'agenda?ver=' + id; };

function Linha({ c, comDia, hoje }: { c: Compromisso; comDia?: boolean; hoje: string }) {
  return (
    <button type="button" className="ai-linha" onClick={() => abrir(c.id)}>
      <span className="ai-hora num">{comDia && <small>{rotuloDia(c.data, hoje).replace(/,.*/, '')}</small>}{c.hora || 'dia todo'}</span>
      <span className="ai-t"><b>{c.titulo}</b><small>{c.interessado} · {c.acompanha === 'Ambos' ? 'os dois' : c.acompanha}{c.local ? ' · ' + c.local : ''}</small></span>
      <Icone nome="dir" tam={16} />
    </button>
  );
}

/** Tarefa ou cuidado pendente (ou já feito) hoje; compromissos usam a Linha acima. */
function LinhaMeuDia({ l, feito, hoje, onClick }: { l: LinhaDia; feito?: boolean; hoje: string; onClick: () => void }) {
  const t = l.k === 'tarefa' ? l.t.titulo : l.k === 'compromisso' ? l.a.titulo : l.k === 'registro' && !l.regs.every(r => r.revisao) || !l.c.ultima ? l.c.nome : l.c.lembrete;
  return (
    <button type="button" className="ai-linha" style={feito ? { opacity: .6 } : undefined} onClick={onClick}>
      <span className="ai-hora num">{l.h || 'tarefa'}</span>
      <span className="ai-t"><b>{t}</b><small>{feito ? 'Feito' : !l.d ? 'Sem data' : l.d < hoje ? 'Venceu ' + txtQuando(l.d, hoje) : 'Para hoje'}</small></span>
      <Icone nome={feito ? 'check' : 'dir'} tam={16} />
    </button>
  );
}

/** Primeiro card do Início: compromissos de hoje, do resto da semana e a frase do dia. */
export function AgendaInicio({ hoje, irAgenda, irDia }: { hoje: Date; irAgenda: () => void; irDia: () => void }) {
  const { compromissos } = useAgenda();
  const dia = useDia();
  const toast = useToast();
  const h = isoDia(hoje);
  const domingo = hoje.getDay() === 0;
  // resto da semana (até domingo); no domingo, mostra a semana que vem
  const ini = domingo ? somaDias(h, 1) : somaDias(h, 1);
  const fim = domingo ? somaDias(inicioSemana(somaDias(h, 1)), 6) : somaDias(inicioSemana(h), 6);
  const ativos = compromissos.filter(c => c.status === 'ativo').sort(ordenar);
  const deHoje = ativos.filter(c => c.data === h);
  const semana = ativos.filter(c => c.data >= ini && c.data <= fim);
  const md = montarDia({ ...dia, compromissos: [] }, h), pend = [...md.atrasado, ...md.hoje, ...md.semData];
  const frase = mensagemDoDia(h);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(frase); toast('Frase copiada'); }
    catch { toast('Não deu para copiar automaticamente. Segure o texto para copiar.'); }
  };
  return (
    <section className="ag-inicio">
      <div className="ai-cab">
        <h2><Icone nome="calendario" tam={18} /> Hoje</h2>
        <button onClick={irDia}>Meu dia<Icone nome="dir" tam={16} /></button>
      </div>
      {deHoje.map(c => <Linha key={c.id} c={c} hoje={h} />)}
      {pend.slice(0, 4).map(l => <LinhaMeuDia key={l.id} l={l} hoje={h} onClick={irDia} />)}
      {pend.length > 4 && <button className="ai-mais" onClick={irDia}>+ {pend.length - 4} no Meu dia</button>}
      {md.feitos.map(l => <LinhaMeuDia key={l.id} l={l} feito hoje={h} onClick={irDia} />)}
      {!deHoje.length && !pend.length && !md.feitos.length && <div className="ai-vazio">Nenhum compromisso hoje.</div>}

      <div className="ai-sub">{domingo ? 'Próxima semana' : 'Resto da semana'}</div>
      {semana.length ? <>
        {semana.slice(0, 4).map(c => <Linha key={c.id} c={c} comDia hoje={h} />)}
        {semana.length > 4 && <button className="ai-mais" onClick={irAgenda}>+ {semana.length - 4} na agenda</button>}
      </> : <div className="ai-vazio">Nada marcado.</div>}

      <div className="ai-frase">
        <p>{frase}</p>
        <button onClick={() => void copiar()} aria-label="Copiar frase do dia"><Icone nome="documento" tam={16} /> Copiar</button>
      </div>
    </section>
  );
}
