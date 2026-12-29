import { useMemo, useState } from 'react';
import { mudarStatus, useAgenda } from '../data/agenda';
import {
  adiarCuidado, concluirTarefa, criarCuidado, criarTarefa, editarCuidado, editarTarefa, excluirCuidado, excluirRegistros, excluirTarefa,
  gravarRegistro, prepararRegistro, reabrirTarefa, revisadoTudoCerto, useDia
} from '../data/dia';
import { salvarCategorias, useCasa } from '../data/store';
import { usePrefs } from '../data/preferencias';
import { isoDia, somaDias } from '../lib/agenda';
import { brl, fmtData } from '../lib/datas';
import {
  aoRegistrar, custosDe, historicoPorData, montarDia, proximaRepeticao, REPETE, somaCustos, somaPeriodo, txtIntervalo, txtQuando, UNIDADES,
  type Cuidado, type LinhaDia, type Repete, type Tarefa, type Unidade, type Visibilidade
} from '../lib/dia';
import { Seg, Sheet, useToast } from '../ui/base';
import { Icone, IconeCategoria, Rot } from '../ui/icones';
import { Agenda, type AbrirAgenda } from './Agenda';
import type { CuidadoLancar } from './Lancar';
import { corDa } from './LancRow';

export type AbaDia = 'hoje' | 'agenda' | 'cuidados';
type Aberto = { k: 'tarefa'; id?: string; semData?: boolean } | { k: 'cuidado'; id?: string } | { k: 'fiz'; id: string; revisar: boolean } | { k: 'historico'; id: string } | null;

const capital = (s: string) => s[0].toUpperCase() + s.slice(1);
const SoEu = ({ vis }: { vis: Visibilidade }) => (vis === 'eu' ? <span className="tag md-eu"><Icone nome="pessoa" tam={11} traco={2.4} /> Só eu</span> : null);
/** Avisa se a gravação falhar, sem perder a mensagem do banco. */
function useTentar() {
  const toast = useToast();
  return async (f: () => Promise<void>) => { try { await f(); return true; } catch (e) { toast('Não foi possível salvar: ' + (e as Error).message); return false; } };
}

export function MeuDia({ aba, setAba, abrir, limparAbrir, lancar }: {
  aba: AbaDia; setAba: (a: AbaDia) => void; abrir: AbrirAgenda; limparAbrir: () => void; lancar: (c: CuidadoLancar) => void;
}) {
  const { tarefas, cuidados } = useDia();
  const [aberto, setAberto] = useState<Aberto>(null);
  const fechar = () => setAberto(null);
  const cuidado = aberto && aberto.k !== 'tarefa' && aberto.id ? cuidados.find(c => c.id === aberto.id) : undefined;
  const tarefa = aberto?.k === 'tarefa' && aberto.id ? tarefas.find(t => t.id === aberto.id) : undefined;
  return (
    <>
      <Seg valor={aba} onChange={setAba} opcoes={[['hoje', 'Hoje'], ['agenda', 'Agenda'], ['cuidados', 'Tarefas']]} />
      <div className="md-corpo">
        {aba === 'hoje' && <Hoje abrir={setAberto} />}
        {aba === 'agenda' && <Agenda abrir={abrir} limparAbrir={limparAbrir} abrirTarefa={id => setAberto({ k: 'tarefa', id })} />}
        {aba === 'cuidados' && <Cuidados abrir={setAberto} />}
      </div>
      {aberto?.k === 'tarefa' && (!aberto.id || tarefa) && <FormTarefa t={tarefa} semData={aberto.semData} fechar={fechar} rotina={() => setAberto({ k: 'cuidado' })} />}
      {aberto?.k === 'cuidado' && (!aberto.id || cuidado) && <FormCuidado c={cuidado} fechar={fechar} simples={() => setAberto({ k: 'tarefa', semData: true })} />}
      {aberto?.k === 'fiz' && cuidado && <Fiz c={cuidado} revisar={aberto.revisar} fechar={fechar} lancar={lancar} />}
      {aberto?.k === 'historico' && cuidado && <Historico c={cuidado} fechar={fechar} lancar={lancar}
        editar={() => setAberto({ k: 'cuidado', id: cuidado.id })} fiz={() => setAberto({ k: 'fiz', id: cuidado.id, revisar: false })} />}
    </>
  );
}

// ===== Hoje =====
function Hoje({ abrir }: { abrir: (a: Aberto) => void }) {
  const dia = useDia();
  const { compromissos } = useAgenda();
  const { hoje } = useCasa();
  const h = isoDia(hoje);
  const l = useMemo(() => montarDia({ ...dia, compromissos }, h), [dia, compromissos, h]);
  const n = l.atrasado.length + l.hoje.length, f = l.feitos.length, s = l.semData.length;
  return (
    <>
      <div className="ag-topo">
        <span className="note">{n ? `${n} ${n === 1 ? 'coisa pendente' : 'coisas pendentes'}` : 'Nada pendente'}{s ? `, ${s} sem data` : ''}{f ? `, ${f} ${f === 1 ? 'feita' : 'feitas'} hoje` : ''}</span>
        <button className="btn" onClick={() => abrir({ k: 'tarefa' })}><Rot ic="mais">Nova tarefa</Rot></button>
      </div>
      {!dia.carregado ? <div className="card"><div className="vazio">Carregando…</div></div> : <>
        <Bloco titulo="Atrasado" linhas={l.atrasado} abrir={abrir} />
        <Bloco titulo="Hoje" hoje linhas={[...l.hoje, ...l.feitos]} abrir={abrir} vazio="Nada para hoje." />
        <Bloco titulo="Sem data, até fazer" linhas={l.semData} abrir={abrir} />
        <Bloco titulo="Próximos 7 dias" linhas={l.proximos} abrir={abrir} />
      </>}
    </>
  );
}

function Bloco({ titulo, linhas, abrir, vazio, hoje }: { titulo: string; linhas: LinhaDia[]; abrir: (a: Aberto) => void; vazio?: string; hoje?: boolean }) {
  if (!linhas.length && !vazio) return null;
  return (
    <section className="card ag-dia" aria-label={titulo}>
      <div className={'ag-dia-t' + (hoje ? ' hoje' : '')}>{titulo}</div>
      {linhas.map(l => <Linha key={l.id} l={l} abrir={abrir} />)}
      {!linhas.length && <div className="vazio">{vazio}</div>}
    </section>
  );
}

function Check({ feito, rotulo, onClick }: { feito?: boolean; rotulo: string; onClick: () => void }) {
  return <button type="button" className={'md-ck' + (feito ? ' on' : '')} aria-label={rotulo} onClick={onClick}><span>{feito && <Icone nome="check" tam={15} traco={3} />}</span></button>;
}

function Linha({ l, abrir }: { l: LinhaDia; abrir: (a: Aberto) => void }) {
  const { uid, tarefas } = useDia();
  const { gastos, hoje } = useCasa();
  const toast = useToast(), tentar = useTentar();
  const h = isoDia(hoje);
  const Selo = () => <span className={'tag' + (l.d && l.d < h ? ' warn' : '')}>{!l.d ? 'Sem data' : l.d < h && l.k === 'cuidado' ? 'Venceu ' + txtQuando(l.d, h) : capital(txtQuando(l.d, h))}{l.h ? ' às ' + l.h : ''}</span>;

  if (l.k === 'tarefa') {
    const t = l.t;
    const marcar = () => void tentar(async () => {
      if (t.feito) { await reabrirTarefa(uid, t, tarefas); toast('Tarefa voltou para a lista'); return; }
      const { data, desfazer } = await concluirTarefa(uid, t);
      toast(data ? `Feito. Volta em ${fmtData(data)}` : 'Tarefa feita', desfazer);
    });
    return (
      <div className={'md-item' + (t.feito ? ' feito' : '')}>
        <Check feito={t.feito} rotulo={`${t.feito ? 'Desmarcar' : 'Marcar como feita'}: ${t.titulo}`} onClick={marcar} />
        <button type="button" className="md-tx" onClick={() => abrir({ k: 'tarefa', id: t.id })}>
          <span className="ag-t">{t.titulo}</span>
          <span className="ag-s">{t.feito ? <span className="tag ok">feito</span> : <Selo />}{t.repete && <span className="tag">{REPETE.find(r => r[0] === t.repete)![1]}</span>}<SoEu vis={t.vis} /></span>
        </button>
      </div>
    );
  }
  if (l.k === 'compromisso') {
    const a = l.a, feito = a.status === 'feito';
    const marcar = () => void tentar(async () => { await mudarStatus(a.id, feito ? 'ativo' : 'feito'); toast(feito ? 'Compromisso reativado' : 'Marcado como feito', () => mudarStatus(a.id, a.status)); });
    return (
      <div className={'md-item' + (feito ? ' feito' : '')}>
        <Check feito={feito} rotulo={`${feito ? 'Desmarcar' : 'Marcar como feito'}: ${a.titulo}`} onClick={marcar} />
        <button type="button" className="md-tx" onClick={() => { location.hash = 'agenda?ver=' + a.id; }}>
          <span className="ag-t">{a.titulo}</span>
          <span className="ag-s">{feito ? <span className="tag ok">feito</span> : <Selo />}<span className="ag-para"><Icone nome="calendario" tam={13} /> {a.interessado}</span></span>
        </button>
      </div>
    );
  }
  const c = l.c;
  if (l.k === 'registro') {
    const custos = l.regs.flatMap(r => custosDe(gastos, r.id)), rev = l.regs.every(r => r.revisao);
    return (
      <div className="md-item feito">
        <Check feito rotulo={`Feito. Ver histórico: ${c.nome}`} onClick={() => abrir({ k: 'historico', id: c.id })} />
        <button type="button" className="md-tx" onClick={() => abrir({ k: 'historico', id: c.id })}>
          <span className="ag-t">{rev ? c.lembrete : c.nome}</span>
          <span className="ag-s"><span className="tag ok">{rev ? 'feito, tudo certo' : 'feito'}</span>{custos.length > 1 && <span className="tag">{custos.length} custos</span>}<SoEu vis={c.vis} /></span>
        </button>
        {custos.length > 0 && <span className="md-v num">{brl(somaCustos(custos))}</span>}
      </div>
    );
  }
  const vencido = !!l.d && l.d <= h, nome = c.ultima ? c.lembrete : c.nome;
  const amanha = () => void tentar(async () => { const d = await adiarCuidado(uid, c, somaDias(h, 1)); toast('Ficou para amanhã', d); });
  return (
    <div className="md-item">
      <Check rotulo={`Registrar: ${nome}`} onClick={() => abrir({ k: 'fiz', id: c.id, revisar: c.revisao && !!c.ultima })} />
      <button type="button" className="md-tx" onClick={() => abrir({ k: 'historico', id: c.id })}>
        <span className="ag-t">{nome}</span>
        <span className="note">{c.ultima ? `Feito em ${fmtData(c.ultima)}` : `Depois de feito, a cada ${txtIntervalo(c)}`}</span>
        <span className="ag-s"><Selo /><SoEu vis={c.vis} /></span>
      </button>
      {vencido && <button type="button" className="btn sec2 sm" onClick={amanha}>Amanhã</button>}
    </div>
  );
}

// ===== Tarefas: pendências sem data e a rotina da casa (no código, "cuidados") =====
function Cuidados({ abrir }: { abrir: (a: Aberto) => void }) {
  const { tarefas, cuidados, registros, carregado } = useDia();
  const { categorias, hoje } = useCasa();
  const h = isoDia(hoje);
  const lista = [...cuidados].sort((a, b) => a.proxima.localeCompare(b.proxima) || a.nome.localeCompare(b.nome));
  const simples = montarDia({ tarefas, cuidados: [], registros: [], compromissos: [] }, h).semData;
  return (
    <>
      <div className="ag-topo">
        <span className="note md-frase">Pendências e rotina da casa.</span>
        <button className="btn" onClick={() => abrir({ k: 'tarefa', semData: true })}><Rot ic="mais">Nova tarefa</Rot></button>
      </div>
      {carregado && <Bloco titulo="Pendências sem data" linhas={simples} abrir={abrir} vazio="Nenhuma pendência." />}
      <section className="card ag-dia" aria-label="Rotina">
        <div className="ag-dia-t">Rotina</div>
        {!carregado ? <div className="vazio">Carregando…</div> : !lista.length ? <div className="vazio">Nada na rotina ainda. Exemplos: corte de grama, corte de cabelo, limpeza da calha.</div>
          : lista.map(c => (
            <div key={c.id} className="md-item cui">
              <IconeCategoria nome={c.categoria} cor={corDa(categorias, c.categoria)} />
              <div className="md-tx">
                <span className="ag-t">{c.nome}</span>
                <span className="note">{c.ultima ? <>Feito em {fmtData(c.ultima)}<br />{c.revisao ? c.lembrete : 'Próximo'}: <b>{txtQuando(c.proxima, h)}</b></> : <>Ainda não feito. <b>Aparece todo dia até fazer.</b></>}</span>
                <span className="ag-s">{c.proxima && c.proxima < h && <span className="tag warn">Venceu</span>}<span className="tag">A cada {txtIntervalo(c)}</span><SoEu vis={c.vis} /></span>
                <span className="md-links">
                  <button type="button" className="linkbtn" onClick={() => abrir({ k: 'historico', id: c.id })}>Ver histórico ({historicoPorData(registros.filter(r => r.cuidado === c.id && r.vis === c.vis), []).length})</button>
                  <button type="button" className="linkbtn" aria-label={'Editar ' + c.nome} onClick={() => abrir({ k: 'cuidado', id: c.id })}>Editar</button>
                </span>
              </div>
              <button type="button" className="btn sec2 sm" aria-label={'Fiz: ' + c.nome} onClick={() => abrir({ k: 'fiz', id: c.id, revisar: c.revisao && !!c.proxima && c.proxima <= h })}>Fiz</button>
            </div>
          ))}
      </section>
    </>
  );
}

// ===== partes dos formulários =====
function QuemVe({ vis, set, criadoPor }: { vis: Visibilidade; set: (v: Visibilidade) => void; criadoPor?: string }) {
  const { quem } = usePrefs();
  // o que a outra pessoa criou para a casa não some da lista dela
  if (criadoPor && criadoPor !== quem) return <div className="note">Criado por {criadoPor}. Os dois veem.</div>;
  return (
    <div><label className="l">Quem vê</label>
      <Seg className="tog" valor={vis} onChange={set} opcoes={[['casa', 'Todos da casa'], ['eu', 'Só eu']]} />
      {vis === 'eu' && <div className="note" style={{ marginTop: 6 }}>{quem === 'Diego' ? 'Eliane' : 'Diego'} não vê nem recebe este item.</div>}
    </div>
  );
}
function Intervalo({ rotulo, cada, un, set }: { rotulo: string; cada: string; un: Unidade; set: (cada: string, un: Unidade) => void }) {
  return (
    <div className="row2">
      <div><label className="l" htmlFor="mdN">{rotulo}</label><input id="mdN" className="inp num" type="number" inputMode="numeric" min={1} max={999} value={cada} onChange={e => set(e.target.value, un)} /></div>
      <div><label className="l" htmlFor="mdU">Período</label><select id="mdU" className="inp" value={un} onChange={e => set(cada, e.target.value as Unidade)}>{UNIDADES.map(([v, , p]) => <option key={v} value={v}>{p}</option>)}</select></div>
    </div>
  );
}
const lerCada = (s: string) => { const n = Number(s); return Number.isInteger(n) && n >= 1 && n <= 999 ? n : 0; };

/** Ao criar: tarefa simples ou de rotina. */
function Tipo({ rotina, trocar }: { rotina: boolean; trocar: () => void }) {
  return (
    <div><label className="l">Tipo</label>
      <Seg className="tog" valor={rotina ? 'r' : 's'} onChange={v => { if ((v === 'r') !== rotina) trocar(); }} opcoes={[['s', 'Simples'], ['r', 'Rotina']]} />
      <div className="note" style={{ marginTop: 6 }}>{rotina ? 'Volta sozinha depois de feita, com histórico e custos. Ex.: corte de grama.' : 'Uma pendência ou algo com dia marcado. Ex.: trocar a tomada.'}</div>
    </div>
  );
}

// ===== tarefa =====
function FormTarefa({ t, semData, fechar, rotina }: { t?: Tarefa; semData?: boolean; fechar: () => void; rotina: () => void }) {
  const { uid } = useDia();
  const { quem } = usePrefs();
  const { hoje } = useCasa();
  const toast = useToast(), tentar = useTentar();
  const h = isoDia(hoje);
  const [titulo, setTitulo] = useState(t?.titulo ?? '');
  const [data, setData] = useState(t?.data || h);
  const [quando, setQuando] = useState<'data' | 'sem'>((t ? !t.data : semData) ? 'sem' : 'data');
  const sem = quando === 'sem';
  const [hora, setHora] = useState(t?.hora ?? '');
  const [repete, setRepete] = useState<Repete>(t?.repete ?? '');
  const [vis, setVis] = useState<Visibilidade>(t?.vis ?? 'eu');
  const [salvando, setSalvando] = useState(false);
  const salvar = async () => {
    if (!titulo.trim()) return toast('Diga o que é a tarefa.');
    if (!sem && !data) return toast('Escolha o dia.');
    const d = { titulo: titulo.trim(), data: sem ? '' : data, hora: sem ? '' : hora, repete: sem ? '' as const : repete, vis };
    setSalvando(true);
    const ok = await tentar(async () => {
      if (t) { const u = await editarTarefa(uid, t, d); toast('Tarefa atualizada', u); }
      else { const u = await criarTarefa(uid, d, quem); toast(sem ? 'Tarefa criada. Aparece todo dia até fazer.' : 'Tarefa criada e na Agenda', u); }
    });
    setSalvando(false);
    if (ok) fechar();
  };
  const excluir = () => { fechar(); void tentar(async () => { const u = await excluirTarefa(uid, t!); toast('Tarefa excluída', u); }); };
  return (
    <Sheet onClose={fechar} titulo={t ? 'Editar tarefa' : 'Nova tarefa'}>
      <h3>{t ? 'Editar tarefa' : 'Nova tarefa'}</h3>
      <div className="form-ed">
        {!t && <Tipo rotina={false} trocar={rotina} />}
        <div><label className="l" htmlFor="mdT">O que é</label><input id="mdT" className="inp" placeholder="Ex.: pagar o IPVA, trocar a tomada" value={titulo} onChange={e => setTitulo(e.target.value)} /></div>
        <div><label className="l">Quando</label><Seg className="tog" valor={quando} onChange={setQuando} opcoes={[['data', 'Com data'], ['sem', 'Sem data']]} />
          {sem && <div className="note" style={{ marginTop: 6 }}>Sem pressa: aparece em Hoje todos os dias, até você marcar como feita.</div>}</div>
        {!sem && <><div className="row2">
          <div><label className="l" htmlFor="mdD">Dia</label><input id="mdD" type="date" className="inp" value={data} onChange={e => setData(e.target.value)} /></div>
          <div><label className="l" htmlFor="mdH">Hora (opcional)</label><input id="mdH" type="time" className="inp" value={hora} onChange={e => setHora(e.target.value)} /></div>
        </div>
        <div><label className="l" htmlFor="mdR">Repetir</label><select id="mdR" className="inp" value={repete} onChange={e => setRepete(e.target.value as Repete)}>{REPETE.map(([v, r]) => <option key={v} value={v}>{r}</option>)}</select>
          {repete && data && <div className="note" style={{ marginTop: 6 }}>Quando marcar como feita, volta em <b>{fmtData(proximaRepeticao({ data, repete, ancora: t && t.data === data ? t.ancora : data }, h))}</b>.</div>}</div></>}
        <QuemVe vis={vis} set={setVis} criadoPor={t?.criadoPor} />
      </div>
      <div className="acts2"><button className="btn sec2" onClick={fechar}>Cancelar</button><button className="btn" disabled={salvando} onClick={() => void salvar()}><Rot ic="check">{salvando ? 'Salvando…' : 'Salvar'}</Rot></button></div>
      {t && <button className="btn dan" style={{ marginTop: 8 }} onClick={excluir}><Rot ic="lixeira">Excluir</Rot></button>}
    </Sheet>
  );
}

// ===== cuidado: novo / editar =====
const NOVA_CAT = '\u0000nova', NOVA_SUB = '\u0000sub';
function FormCuidado({ c, fechar, simples }: { c?: Cuidado; fechar: () => void; simples: () => void }) {
  const { uid, registros } = useDia();
  const { categorias, hoje } = useCasa();
  const { quem } = usePrefs();
  const toast = useToast(), tentar = useTentar();
  const h = isoDia(hoje);
  const [nome, setNome] = useState(c?.nome ?? '');
  const [lembrete, setLembrete] = useState(c?.revisao ? c.lembrete : '');
  const [ultima, setUltima] = useState(h);
  const [jaFez, setJaFez] = useState<'s' | 'n'>('s');
  const [cada, setCada] = useState(String(c?.cada ?? 30));
  const [un, setUn] = useState<Unidade>(c?.un ?? 'd');
  const [categoria, setCategoria] = useState(c?.categoria ?? categorias[0]?.nome ?? '');
  const [sub, setSub] = useState(c?.subcategoria ?? '');
  const [nova, setNova] = useState('');
  const [vis, setVis] = useState<Visibilidade>(c?.vis ?? 'eu');
  const [salvando, setSalvando] = useState(false);
  const cat = categorias.find(x => x.nome === categoria), n = lerCada(cada);
  const proxima = !n ? '' : c ? (n === c.cada && un === c.un || !c.base ? c.proxima : somaPeriodo(c.base, n, un)) : ultima && jaFez === 's' ? somaPeriodo(ultima, n, un) : '';
  const salvar = async () => {
    if (!nome.trim()) return toast('Diga o que você faz.');
    if (!n) return toast('Informe o intervalo, de 1 a 999.');
    if (!c && jaFez === 's' && (!ultima || ultima > h)) return toast('A última vez não pode ser uma data futura.');
    const novaCat = categoria === NOVA_CAT, novaSub = sub === NOVA_SUB, x = nova.trim();
    if ((novaCat || novaSub) && !x) return toast(novaCat ? 'Dê um nome para a categoria.' : 'Dê um nome para a subcategoria.');
    const igual = (a: string) => a.toLowerCase() === x.toLowerCase();
    const catFim = novaCat ? categorias.find(k => igual(k.nome))?.nome ?? x : categoria;
    const subFim = novaCat ? '' : novaSub ? cat?.subs.find(igual) ?? x : sub;
    const l = lembrete.trim(), revisao = !!l && l.toLowerCase() !== nome.trim().toLowerCase();
    const d = { nome: nome.trim(), lembrete: revisao ? l : nome.trim(), revisao, cada: n, un, categoria: catFim, subcategoria: subFim, vis };
    setSalvando(true);
    const ok = await tentar(async () => {
      if (novaCat && !categorias.some(k => k.nome === catFim)) await salvarCategorias([...categorias, { nome: catFim, cor: '#6b7280', subs: [] }]);
      else if (novaSub && cat && !cat.subs.includes(subFim)) await salvarCategorias(categorias.map(k => (k.nome === cat.nome ? { ...k, subs: [...k.subs, subFim] } : k)));
      if (c) { const u = await editarCuidado(uid, c, d, registros); toast('Rotina atualizada', u); }
      else { const u = await criarCuidado(uid, d, jaFez === 's' ? ultima : '', quem); toast(proxima ? `Rotina criada. Próximo: ${fmtData(proxima)}` : 'Rotina criada. Aparece todo dia até fazer.', u); }
    });
    setSalvando(false);
    if (ok) fechar();
  };
  const excluir = () => { fechar(); void tentar(async () => { const u = await excluirCuidado(uid, c!, registros); toast('Rotina e histórico excluídos. As despesas continuam em Gastos.', u); }); };
  return (
    <Sheet onClose={fechar} titulo={c ? 'Editar rotina' : 'Nova tarefa'}>
      <h3>{c ? 'Editar rotina' : 'Nova tarefa'}</h3>
      <div className="form-ed">
        {!c && <Tipo rotina trocar={simples} />}
        <div><label className="l" htmlFor="mdC">O que você faz</label><input id="mdC" className="inp" placeholder="Ex.: limpeza da calha" value={nome} onChange={e => setNome(e.target.value)} /></div>
        <div><label className="l" htmlFor="mdX">Só revisar depois? Diga o quê (opcional)</label><input id="mdX" className="inp" placeholder="Ex.: revisar as calhas" value={lembrete} onChange={e => setLembrete(e.target.value)} /></div>
        {!c && <div><label className="l">Já fez alguma vez?</label><Seg className="tog" valor={jaFez} onChange={setJaFez} opcoes={[['s', 'Já fiz'], ['n', 'Ainda não']]} />
          {jaFez === 'n' && <div className="note" style={{ marginTop: 6 }}>Sem data: aparece em Hoje todos os dias, até você marcar "Fiz". Depois, segue o intervalo abaixo.</div>}</div>}
        {!c && jaFez === 's' && <div><label className="l" htmlFor="mdQ">Última vez</label><input id="mdQ" type="date" className="inp" max={h} value={ultima} onChange={e => setUltima(e.target.value)} /></div>}
        <Intervalo rotulo={c ? 'Repetir a cada' : 'Lembrar após'} cada={cada} un={un} set={(a, b) => { setCada(a); setUn(b); }} />
        <div className="row2">
          <div><label className="l" htmlFor="mdCat">Categoria</label><select id="mdCat" className="inp" value={categoria} onChange={e => { setCategoria(e.target.value); setSub(''); setNova(''); }}>
            {categoria && categoria !== NOVA_CAT && !cat && <option>{categoria}</option>}{categorias.map(k => <option key={k.nome}>{k.nome}</option>)}<option value={NOVA_CAT}>+ Nova categoria</option></select></div>
          <div><label className="l" htmlFor="mdSub">Subcategoria</label><select id="mdSub" className="inp" disabled={categoria === NOVA_CAT} value={sub} onChange={e => { setSub(e.target.value); setNova(''); }}>
            <option value="">—</option>{sub && sub !== NOVA_SUB && !cat?.subs.includes(sub) && <option>{sub}</option>}{cat?.subs.map(s => <option key={s}>{s}</option>)}{cat && <option value={NOVA_SUB}>+ Nova em {cat.nome}</option>}</select></div>
        </div>
        {(categoria === NOVA_CAT || sub === NOVA_SUB) && <div><label className="l" htmlFor="mdNova">{categoria === NOVA_CAT ? 'Nome da nova categoria' : `Nova subcategoria em ${categoria}`}</label><input id="mdNova" className="inp" autoFocus value={nova} onChange={e => setNova(e.target.value)} />
          <div className="note" style={{ marginTop: 6 }}>Entra também nas categorias das despesas, que os dois veem.</div></div>}
        <QuemVe vis={vis} set={setVis} criadoPor={c?.criadoPor} />
        {proxima && <div className="note">Próximo: <b>{fmtData(proxima)}</b></div>}
      </div>
      <div className="acts2"><button className="btn sec2" onClick={fechar}>Cancelar</button><button className="btn" disabled={salvando} onClick={() => void salvar()}><Rot ic="check">{salvando ? 'Salvando…' : 'Salvar'}</Rot></button></div>
      {c && <button className="btn dan" style={{ marginTop: 8 }} onClick={excluir}><Rot ic="lixeira">Excluir rotina</Rot></button>}
    </Sheet>
  );
}

// ===== "Fiz" =====
function Fiz({ c, revisar, fechar, lancar }: { c: Cuidado; revisar: boolean; fechar: () => void; lancar: (c: CuidadoLancar) => void }) {
  const { uid, registros } = useDia();
  const { quem } = usePrefs();
  const { hoje } = useCasa();
  const toast = useToast(), tentar = useTentar();
  const h = isoDia(hoje);
  const [pergunta, setPergunta] = useState(revisar);
  const [data, setData] = useState(h);
  const [custo, setCusto] = useState<'n' | 's'>('n');
  const [cada, setCada] = useState(String(c.cada));
  const [un, setUn] = useState<Unidade>(c.un);
  const [salvando, setSalvando] = useState(false);
  const n = lerCada(cada);
  const datas = data && n ? aoRegistrar(c, data, n, un) : null;

  if (pergunta) {
    const certo = () => { fechar(); void tentar(async () => { const u = await revisadoTudoCerto(uid, c, quem); toast(`Tudo certo. ${c.lembrete}: ${fmtData(somaPeriodo(h, c.cada, c.un))}`, u); }); };
    return (
      <Sheet onClose={fechar} titulo={c.lembrete}>
        <h3>{c.lembrete}</h3>
        <div className="note" style={{ marginBottom: 14 }}>{c.nome}: feito em {fmtData(c.ultima)}.</div>
        <div className="acts">
          <button className="btn" onClick={certo}><Rot ic="check">Tudo certo, lembrar de novo</Rot></button>
          <button className="btn sec2" onClick={() => setPergunta(false)}>Precisou: registrar {c.nome}</button>
        </div>
      </Sheet>
    );
  }
  const salvar = async () => {
    if (!data || data > h) return toast('A data não pode ser futura.');
    if (!n) return toast('Informe o intervalo, de 1 a 999.');
    if (custo === 's') { fechar(); lancar({ id: c.id, data, cada: n, un }); return; }
    setSalvando(true);
    const ok = await tentar(async () => {
      const u = await gravarRegistro(prepararRegistro(uid, c, { data, cada: n, un }, registros, quem));
      toast(datas ? `Registrado. ${c.lembrete}: ${fmtData(datas.proxima)}` : 'Registrado no histórico', u);
    });
    setSalvando(false);
    if (ok) fechar();
  };
  return (
    <Sheet onClose={fechar} titulo={c.nome}>
      <h3>{c.nome}</h3>
      <div className="form-ed">
        <div><label className="l" htmlFor="mdQd">Quando fez</label><input id="mdQd" type="date" className="inp" max={h} value={data} onChange={e => setData(e.target.value)} /></div>
        <div><label className="l">Teve custo?</label><Seg className="tog" valor={custo} onChange={setCusto} opcoes={[['n', 'Não, só registrar'], ['s', 'Sim, lançar a despesa']]} /></div>
        <Intervalo rotulo="Lembrar após" cada={cada} un={un} set={(a, b) => { setCada(a); setUn(b); }} />
        <div className="note" aria-live="polite">{data && n ? (datas ? <>{c.lembrete}: <b>{fmtData(datas.proxima)}</b>.</> : 'Fica só no histórico: já existe um registro mais recente.') : ''}{custo === 's' && ' A tela Novo gasto abre já preenchida.'}</div>
      </div>
      <div className="acts2"><button className="btn sec2" onClick={fechar}>Cancelar</button><button className="btn" disabled={salvando} onClick={() => void salvar()}>{custo === 's' ? 'Ir para a despesa' : salvando ? 'Salvando…' : 'Registrar'}</button></div>
    </Sheet>
  );
}

// ===== histórico =====
function Historico({ c, fechar, lancar, editar, fiz }: { c: Cuidado; fechar: () => void; lancar: (c: CuidadoLancar) => void; editar: () => void; fiz: () => void }) {
  const { uid, registros } = useDia();
  const { gastos, hoje } = useCasa();
  const toast = useToast(), tentar = useTentar();
  const ano = String(hoje.getFullYear());
  const dias = useMemo(() => historicoPorData(registros.filter(r => r.cuidado === c.id && r.vis === c.vis), gastos), [registros, gastos, c.id, c.vis]);
  const doAno = dias.filter(d => d.data.startsWith(ano)), vezes = doAno.filter(d => !d.soRevisao).length;
  return (
    <Sheet onClose={fechar} titulo={c.nome}>
      <h3>{c.nome}</h3>
      <div className="note">{c.proxima ? `${c.revisao ? c.lembrete : 'Próximo'}: ${fmtData(c.proxima)}` : 'Sem data, até fazer'} · a cada {txtIntervalo(c)}</div>
      <div className="det">
        <div><div className="k">Total em {ano}</div><div className="v num">{brl(somaCustos(doAno.map(d => ({ v: d.total }))))}</div></div>
        <div><div className="k">Feito em {ano}</div><div className="v">{vezes} {vezes === 1 ? 'vez' : 'vezes'}</div></div>
      </div>
      <div className="md-hist">
        {dias.map(d => (
          <details key={d.data}>
            <summary>
              <Icone nome="dir" tam={16} />
              <span><b>{fmtData(d.data)}</b><small>{d.soRevisao ? 'Revisado, tudo certo' : d.custos.length ? `${d.custos.length} ${d.custos.length === 1 ? 'despesa' : 'despesas'}` : 'Sem custo'}</small></span>
              {d.custos.length > 0 && <span className="md-total"><small>Total</small><b className="num">{brl(d.total)}</b></span>}
            </summary>
            <div className="md-custos">
              {d.custos.length ? <>
                <div className="k">Detalhamento</div>
                {d.custos.map(({ g, v }) => <div key={g.id} className="md-custo"><span>{g.observacao || g.descricao}<small>{g.observacao ? g.descricao + ' · ' : ''}{fmtData(g.data)}{g.parcelaTotal ? ` · ${g.parcelaTotal}x` : ''}</small></span><span className="num">{brl(v)}</span></div>)}
              </> : <div className="note">{d.soRevisao ? 'Só revisão, sem serviço nem custo.' : 'Nenhuma despesa lançada.'}</div>}
              <div className="md-links">
                {!d.soRevisao && <button type="button" className="linkbtn" onClick={() => { fechar(); lancar({ id: c.id, data: d.data, cada: c.cada, un: c.un }); }}>+ Adicionar custo</button>}
                <button type="button" className="linkbtn md-sair" onClick={() => void tentar(async () => { const u = await excluirRegistros(uid, c, d.regs, registros); toast(d.custos.length ? 'Registro excluído. As despesas continuam em Gastos.' : 'Registro excluído', u); })}>Excluir registro</button>
              </div>
            </div>
          </details>
        ))}
        {!dias.length && <div className="vazio">Nenhum registro ainda.</div>}
      </div>
      <div className="acts2"><button className="btn sec2" onClick={editar}><Rot ic="lapis">Editar</Rot></button><button className="btn" onClick={fiz}><Rot ic="check">Fiz</Rot></button></div>
    </Sheet>
  );
}
