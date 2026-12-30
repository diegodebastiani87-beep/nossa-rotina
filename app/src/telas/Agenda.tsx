import { useEffect, useMemo, useState } from 'react';
import { onSnapshot } from 'firebase/firestore';
import {
  confirmarLeitura, criarCompromisso, editarCompromisso, excluirCompromisso, mudarStatus, refLeitura, remarcarCompromisso,
  restaurarCompromisso, salvarFamilia, useAgenda, type DadosComp
} from '../data/agenda';
import { useDia } from '../data/dia';
import { useConexaoGoogle } from '../data/google';
import { useCasa } from '../data/store';
import { usePrefs } from '../data/preferencias';
import {
  agruparPorDia, fmtQuando, inicioSemana, isoDia, juntarNomes, mensagemDoDia, paraQuem, quando, rotuloDia, selo, somaDias, tipoRemarcacao,
  type Acompanha, type Compromisso
} from '../lib/agenda';
import type { Tarefa, Visibilidade } from '../lib/dia';
import { Seg, Sheet, useToast } from '../ui/base';
import { Icone, Rot } from '../ui/icones';
import { QuemVe, SoEu } from './QuemVe';

/** O que abrir ao chegar pela notificação: resumo da semana/dia ou um compromisso. */
export type AbrirAgenda = { resumo: 'semana' | 'dia'; data: string } | { ver: string } | { novo: true } | null;

const corPessoa = (p: string) => (p === 'Diego' ? 'd' : p === 'Eliane' ? 'e' : 'o');

function Selo({ c }: { c: Compromisso }) {
  const s = selo(c);
  if (!s) return null;
  if (s.tipo === 'novo') return <span className="tag novo">novo</span>;
  return <span className={'tag ' + (s.tipo === 'adiantado' ? 'ok' : 'warn')}>{s.tipo === 'adiantado' ? 'adiantado' : 'remarcado'}{s.de ? ` · era ${fmtQuando(s.de)}` : ''}</span>;
}

function Acompanhante({ a }: { a: Acompanha }) {
  return a === 'Ambos'
    ? <span className="ag-quem"><span className="who d" /><span className="who e" />os dois</span>
    : <span className="ag-quem"><span className={'who ' + corPessoa(a)} />{a}</span>;
}

function Item({ c, onClick, destaque }: { c: Compromisso; onClick: () => void; destaque?: boolean }) {
  const inativo = c.status !== 'ativo';
  return (
    <button type="button" className={'ag-item' + (inativo ? ' inativo' : '') + (destaque ? ' destaque' : '')} onClick={onClick}>
      <span className="ag-hora num">{c.hora || <small>dia todo</small>}</span>
      <span className="ag-meio">
        <span className="ag-t">{c.titulo}{c.status === 'feito' && <span className="tag ok">feito</span>}{c.status === 'cancelado' && <span className="tag">cancelado</span>} <Selo c={c} /></span>
        <span className="ag-s">
          <span className="ag-para"><Icone nome="pessoa" tam={13} /> {c.interessado}</span>
          {c.vis === 'eu' ? <SoEu vis="eu" /> : <Acompanhante a={c.acompanha} />}
          {c.local && <span className="ag-loc">{c.local}</span>}
        </span>
      </span>
    </button>
  );
}

function ItemTarefa({ t, onClick }: { t: Tarefa; onClick: () => void }) {
  return (
    <button type="button" className={'ag-item' + (t.feito ? ' inativo' : '')} onClick={onClick}>
      <span className="ag-hora num">{t.hora || <small>dia todo</small>}</span>
      <span className="ag-meio">
        <span className="ag-t">{t.titulo}{t.feito && <span className="tag ok">feito</span>}</span>
        <span className="ag-s"><span className="ag-para"><Icone nome="check" tam={13} /> Tarefa</span><SoEu vis={t.vis} /></span>
      </span>
    </button>
  );
}

export function Agenda({ abrir, limparAbrir, abrirTarefa, aoFecharNovo }: { abrir: AbrirAgenda; limparAbrir: () => void; abrirTarefa: (id: string) => void; aoFecharNovo?: (msg: string) => void }) {
  const { compromissos, carregada } = useAgenda();
  const { tarefas } = useDia();
  const { hoje } = useCasa();
  const { conexao } = useConexaoGoogle();
  const hojeIso = isoDia(hoje);
  const [aba, setAba] = useState<'proximos' | 'passados'>('proximos');
  const [form, setForm] = useState<{ c?: Compromisso } | null>(null);
  const [ver, setVer] = useState<string | null>(null);
  const [remarcar, setRemarcar] = useState<Compromisso | null>(null);
  const [resumo, setResumo] = useState<{ tipo: 'semana' | 'dia'; data: string } | null>(null);

  useEffect(() => {
    if (!abrir) return;
    if ('resumo' in abrir) setResumo({ tipo: abrir.resumo, data: abrir.data });
    else if ('novo' in abrir) setForm({});
    else setVer(abrir.ver);
    limparAbrir();
  }, [abrir, limparAbrir]);

  const lista = useMemo(() => {
    const l = compromissos.filter(c => (aba === 'proximos' ? c.data >= hojeIso && c.status !== 'cancelado' : c.data < hojeIso || c.status === 'cancelado'));
    const g = new Map(agruparPorDia(l).map(([d, cs]) => [d, { cs, ts: [] as Tarefa[]}]));
    const dia = (d: string) => { if (!g.has(d)) g.set(d, { cs: [], ts: [] }); return g.get(d)!; };
    for (const t of tarefas) {
      if (aba === 'proximos' ? t.feito || t.data < hojeIso : !t.feito && t.data >= hojeIso) continue;
      const d = t.data || t.feitoEm; // sem data: só entra depois de feita, no dia em que foi feita
      if (d) dia(d).ts.push(t);
    }
    const o = [...g.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    o.forEach(([, x]) => x.ts.sort((a, b) => (a.hora || '99').localeCompare(b.hora || '99')));
    return aba === 'passados' ? o.reverse() : o;
  }, [compromissos, tarefas, aba, hojeIso]);
  const aberto = ver ? compromissos.find(c => c.id === ver) : undefined;

  return (
    <>
      <div className="ag-topo">
        <Seg className="minitog" valor={aba} onChange={setAba} opcoes={[['proximos', 'Próximos'], ['passados', 'Passados']]} />
        <button className="btn" onClick={() => setForm({})}><Rot ic="mais">Novo compromisso</Rot></button>
      </div>
      <div className="ag-atalhos md-atalhos">
        <a className="chip" href="https://calendar.google.com/calendar/r" target="_blank" rel="noopener"><Rot ic="calendario">Abrir no Google Agenda</Rot></a>
        <button className="chip" onClick={() => setResumo({ tipo: 'dia', data: hojeIso })}><Rot ic="calendario">Resumo de hoje</Rot></button>
        <button className="chip" onClick={() => setResumo({ tipo: 'semana', data: inicioSemana(hojeIso) })}><Rot ic="lista">Resumo da semana</Rot></button>
      </div>
      {conexao?.estado === 'erro' && <div className="aviso warn" style={{ marginBottom: 14 }}>O Google Agenda está desconectado. <a href="#ajustes?conta">Conectar de novo</a></div>}
      {!carregada ? <div className="card"><div className="vazio">Carregando…</div></div>
        : lista.length ? lista.map(([d, { cs, ts }]) => (
          <div key={d} className="card ag-dia">
            <div className={'ag-dia-t' + (d === hojeIso ? ' hoje' : '')}>{rotuloDia(d, hojeIso)}<span>{[cs.length && `${cs.length} ${cs.length > 1 ? 'compromissos' : 'compromisso'}`, ts.length && `${ts.length} ${ts.length > 1 ? 'tarefas' : 'tarefa'}`].filter(Boolean).join(', ')}</span></div>
            {cs.map(c => <Item key={c.id} c={c} onClick={() => setVer(c.id)} />)}
            {ts.map(t => <ItemTarefa key={t.id} t={t} onClick={() => abrirTarefa(t.id)} />)}
          </div>
        )) : <div className="card"><div className="vazio">{aba === 'proximos' ? 'Nenhum compromisso marcado. Toque em "Novo compromisso".' : 'Nada por aqui ainda.'}</div></div>}

      {form && <FormComp c={form.c} fechar={msg => { setForm(null); aoFecharNovo?.(msg ?? ''); }} />}
      {aberto && <Detalhe c={aberto} fechar={() => setVer(null)} editar={() => { setVer(null); setForm({ c: aberto }); }} remarcar={() => { setVer(null); setRemarcar(aberto); }} />}
      {remarcar && <Remarcar c={remarcar} fechar={() => setRemarcar(null)} />}
      {resumo && <Resumo tipo={resumo.tipo} data={resumo.data} fechar={() => setResumo(null)} abrirComp={id => { setResumo(null); setVer(id); }} />}
    </>
  );
}

// ===== novo / editar =====
function FormComp({ c, fechar }: { c?: Compromisso; fechar: (msg?: string) => void }) {
  const { familia } = useAgenda();
  const { uid } = useDia();
  const { quem } = usePrefs();
  const { hoje } = useCasa();
  const toast = useToast();
  const [titulo, setTitulo] = useState(c?.titulo ?? '');
  const [pessoas, setPessoas] = useState<string[]>(c ? paraQuem(c) : []);
  const alternar = (p: string) => setPessoas(l => (l.includes(p) ? l.filter(x => x !== p) : [...l, p]));
  const [novaPessoa, setNovaPessoa] = useState('');
  const [acompanha, setAcompanha] = useState<Acompanha>(c?.acompanha ?? quem);
  const [data, setData] = useState(c?.data ?? isoDia(hoje));
  const [diaTodo, setDiaTodo] = useState(c ? !c.hora : false);
  const [hora, setHora] = useState(c?.hora || '09:00');
  const [local, setLocal] = useState(c?.local ?? '');
  const [obs, setObs] = useState(c?.obs ?? '');
  const [vis, setVis] = useState<Visibilidade>(c?.vis ?? 'casa');
  const [extras, setExtras] = useState<string[]>(() => (c ? paraQuem(c).filter(p => !familia.includes(p)) : []));
  const nomes = [...familia, ...extras.filter(p => !familia.includes(p))];
  const [salvando, setSalvando] = useState(false);

  const addPessoa = () => {
    const n = novaPessoa.trim();
    if (!n) return;
    const existe = nomes.find(f => f.toLowerCase() === n.toLowerCase());
    const nome = existe ?? n;
    if (!existe) setExtras(l => [...l, n]); // entra na lista da família ao salvar, se o compromisso for da casa
    setPessoas(l => (l.includes(nome) ? l : [...l, nome])); setNovaPessoa('');
  };

  const salvar = async () => {
    if (!titulo.trim()) return toast('Diga o que é o compromisso.');
    const extra = novaPessoa.trim();
    if (extra) addPessoa();
    const lista = extra && !pessoas.some(p => p.toLowerCase() === extra.toLowerCase()) ? [...pessoas, nomes.find(f => f.toLowerCase() === extra.toLowerCase()) ?? extra] : pessoas;
    if (!lista.length) return toast('Escolha para quem é.');
    // na ordem da lista da família
    const ordem = (p: string) => { const i = familia.indexOf(p); return i < 0 ? 99 : i; };
    const para = [...lista].sort((a, b) => ordem(a) - ordem(b));
    if (!data) return toast('Escolha a data.');
    const d: DadosComp = { titulo: titulo.trim(), data, hora: diaTodo ? '' : hora, interessado: juntarNomes(para), interessados: para, acompanha: vis === 'eu' ? quem : acompanha, vis, local: local.trim(), obs: obs.trim() };
    setSalvando(true);
    try {
      const novos = para.filter(p => !familia.includes(p));
      if (vis === 'casa' && novos.length) void salvarFamilia([...familia, ...novos]);
      if (c) {
        await editarCompromisso(uid, c, d, quem);
        toast('Compromisso atualizado');
      } else { await criarCompromisso(uid, d, quem); toast('Compromisso marcado. ' + (vis === 'eu' ? 'Só você vê.' : (quem === 'Diego' ? 'Eliane' : 'Diego') + ' já vê.')); }
      fechar('Compromisso marcado');
    } catch (e) { toast('Não foi possível salvar: ' + (e as Error).message); }
    finally { setSalvando(false); }
  };

  return (
    <Sheet onClose={() => fechar()} titulo={c ? 'Editar compromisso' : 'Novo compromisso'}>
      <h3>{c ? 'Editar compromisso' : 'Novo compromisso'}</h3>
      <div className="sec"><label className="l" htmlFor="agT">O que é</label>
        <input id="agT" className="inp" placeholder="Ex.: Pediatra, reunião da escola, vacina" value={titulo} onChange={e => setTitulo(e.target.value)} autoFocus={!c} /></div>
      <div className="sec"><label className="l">Para quem é <span className="note">(pode marcar mais de um)</span></label>
        <div className="chips">{nomes.map(p => <button key={p} type="button" aria-pressed={pessoas.includes(p)} className={'chip' + (pessoas.includes(p) ? ' on' : '')} onClick={() => alternar(p)}>{pessoas.includes(p) && <Icone nome="check" tam={13} traco={3} />} {p}</button>)}</div>
        <div className="ag-nova"><input className="inp" placeholder="Outra pessoa (ex.: vovó)" value={novaPessoa} onChange={e => setNovaPessoa(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') addPessoa(); }} />
          {novaPessoa.trim() && <button type="button" className="btn sec2 sm" onClick={addPessoa}>Adicionar</button>}</div>
      </div>
      <div className="sec"><QuemVe vis={vis} set={setVis} criadoPor={c?.criadoPor} /></div>
      {vis === 'casa' && <div className="sec"><label className="l">Quem vai acompanhar</label>
        <Seg className="tog" valor={acompanha} onChange={setAcompanha} opcoes={[['Diego', 'Diego'], ['Eliane', 'Eliane'], ['Ambos', 'Os dois']]} /></div>}
      <div className="sec"><label className="l">Quando</label>
        <div className="row2">
          <input type="date" className="inp" aria-label="Data" value={data} onChange={e => setData(e.target.value)} />
          <input type="time" className="inp" aria-label="Hora" value={hora} disabled={diaTodo} onChange={e => setHora(e.target.value)} />
        </div>
        <label className="ag-check"><input type="checkbox" checked={diaTodo} onChange={e => setDiaTodo(e.target.checked)} /> Dia todo (sem horário)</label>
        {c && quando(c) !== quando({ data, hora: diaTodo ? '' : hora }) && <div className="note">Vai ficar marcado como <b>{tipoRemarcacao(quando(c), quando({ data, hora: diaTodo ? '' : hora }))}</b> (era {fmtQuando(quando(c))}).</div>}
      </div>
      <div className="sec"><label className="l" htmlFor="agL">Onde (opcional)</label>
        <input id="agL" className="inp" placeholder="Ex.: Clínica Bem Estar" value={local} onChange={e => setLocal(e.target.value)} /></div>
      <div className="sec"><label className="l" htmlFor="agO">Observação (opcional)</label>
        <input id="agO" className="inp" placeholder="Ex.: levar a carteirinha" value={obs} onChange={e => setObs(e.target.value)} /></div>
      <div className="acts2">
        <button className="btn sec2" onClick={() => fechar()}>Cancelar</button>
        <button className="btn" disabled={salvando} onClick={() => void salvar()}><Rot ic="check">{salvando ? 'Salvando…' : 'Salvar'}</Rot></button>
      </div>
    </Sheet>
  );
}

// ===== detalhe =====
function Detalhe({ c, fechar, editar, remarcar }: { c: Compromisso; fechar: () => void; editar: () => void; remarcar: () => void }) {
  const toast = useToast();
  const { hoje } = useCasa();
  const { uid } = useDia();
  const h = c.historico ?? [];
  const status = async (s: Compromisso['status'], msg: string) => { fechar(); await mudarStatus(uid, c, s); toast(msg, () => mudarStatus(uid, c, c.status)); };
  return (
    <Sheet onClose={fechar} titulo={c.titulo}>
      <h3>{c.titulo}</h3>
      <div className="note">{rotuloDia(c.data, isoDia(hoje))} · {c.hora || 'dia todo'} <Selo c={c} /></div>
      <div className="det">
        <div><div className="k">Para quem</div><div className="v">{c.interessado}</div></div>
        {c.vis === 'eu' ? <div><div className="k">Quem vê</div><div className="v">Só eu</div></div>
          : <div><div className="k">Quem acompanha</div><div className="v"><Acompanhante a={c.acompanha} /></div></div>}
        {c.local && <div className="full"><div className="k">Onde</div><div className="v">{c.local}</div></div>}
        {c.obs && <div className="full"><div className="k">Observação</div><div className="v">{c.obs}</div></div>}
        <div className="full"><div className="k">Marcado por</div><div className="v">{c.criadoPor} em {fmtQuando(c.criadoEm.slice(0, 10))}</div></div>
        {h.length > 0 && <div className="full"><div className="k">Histórico de datas</div>
          <ol className="ag-hist">{h.map((r, i) => <li key={i}><b>{r.tipo === 'adiantado' ? 'Adiantado' : 'Remarcado'}</b>: {fmtQuando(r.de)} → {fmtQuando(r.para)}<span className="note"> · {r.por}{r.motivo ? ` · ${r.motivo}` : ''}</span></li>)}</ol></div>}
      </div>
      <div className="acts" style={{ marginBottom: 8 }}>
        <button className="btn sec2" onClick={remarcar}><Rot ic="calendario">Remarcar / adiantar</Rot></button>
        {c.status === 'ativo'
          ? <button className="btn sec2" onClick={() => void status('feito', 'Marcado como feito')}><Rot ic="check">Já foi feito</Rot></button>
          : <button className="btn sec2" onClick={() => void status('ativo', 'Compromisso reativado')}><Rot ic="sync">Reativar</Rot></button>}
      </div>
      <div className="acts2">
        <button className="btn sec2" onClick={editar}><Rot ic="lapis">Editar</Rot></button>
        {c.status === 'ativo'
          ? <button className="btn dan" onClick={() => void status('cancelado', 'Compromisso cancelado')}><Rot ic="x">Cancelar</Rot></button>
          : <button className="btn dan" onClick={async () => { fechar(); await excluirCompromisso(uid, c); toast('Compromisso excluído', () => restaurarCompromisso(uid, c)); }}><Rot ic="lixeira">Excluir</Rot></button>}
      </div>
    </Sheet>
  );
}

// ===== remarcar =====
function Remarcar({ c, fechar }: { c: Compromisso; fechar: () => void }) {
  const toast = useToast();
  const { quem } = usePrefs();
  const { uid } = useDia();
  const [data, setData] = useState(c.data);
  const [hora, setHora] = useState(c.hora);
  const [motivo, setMotivo] = useState('');
  const mudou = quando(c) !== quando({ data, hora });
  const tipo = tipoRemarcacao(quando(c), quando({ data, hora }));
  const salvar = async () => {
    if (!mudou) return toast('Escolha a nova data ou horário.');
    fechar();
    try { const r = await remarcarCompromisso(uid, c, data, hora, motivo, quem); toast(r.tipo === 'adiantado' ? 'Compromisso adiantado' : 'Compromisso remarcado'); }
    catch (e) { toast('Não foi possível remarcar: ' + (e as Error).message); }
  };
  return (
    <Sheet onClose={fechar} titulo="Remarcar">
      <h3>Remarcar “{c.titulo}”</h3>
      <div className="note">Hoje está para {fmtQuando(quando(c))}.</div>
      <div className="sec"><label className="l">Nova data e hora</label>
        <div className="row2">
          <input type="date" className="inp" aria-label="Nova data" value={data} onChange={e => setData(e.target.value)} />
          <input type="time" className="inp" aria-label="Nova hora" value={hora} onChange={e => setHora(e.target.value)} />
        </div>
        {mudou && <div className={'aviso ' + (tipo === 'adiantado' ? 'ok' : 'warn')} style={{ marginTop: 10 }}>Vai aparecer como <b>{tipo}</b>: {fmtQuando(quando(c))} → {fmtQuando(quando({ data, hora }))}</div>}
      </div>
      <div className="sec"><label className="l" htmlFor="agM">Motivo (opcional)</label>
        <input id="agM" className="inp" placeholder="Ex.: médico pediu para antecipar" value={motivo} onChange={e => setMotivo(e.target.value)} /></div>
      <div className="acts2">
        <button className="btn sec2" onClick={fechar}>Voltar</button>
        <button className="btn" onClick={() => void salvar()}><Rot ic="check">Confirmar</Rot></button>
      </div>
    </Sheet>
  );
}

// ===== resumo (aberto pela notificação): compromissos + confirmação de leitura + bom dia =====
export function Resumo({ tipo, data, fechar, abrirComp }: { tipo: 'semana' | 'dia'; data: string; fechar: () => void; abrirComp: (id: string) => void }) {
  const { compromissos } = useAgenda();
  const { quem, } = usePrefs();
  const { hoje } = useCasa();
  const toast = useToast();
  const hojeIso = isoDia(hoje);
  const ini = tipo === 'semana' ? inicioSemana(data) : data;
  const fim = tipo === 'semana' ? somaDias(ini, 6) : data;
  const chave = `${tipo}-${ini}`;
  const [lidos, setLidos] = useState<Record<string, string>>({});
  useEffect(() => onSnapshot(refLeitura(chave), s => setLidos((s.data() as Record<string, string>) ?? {})), [chave]);
  const grupos = agruparPorDia(compromissos.filter(c => c.status === 'ativo' && c.data >= ini && c.data <= fim));
  const msg = mensagemDoDia(tipo === 'dia' ? data : hojeIso >= ini && hojeIso <= fim ? hojeIso : ini);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(msg); toast('Mensagem copiada'); }
    catch { toast('Não deu para copiar automaticamente. Segure o texto para copiar.'); }
  };
  const total = grupos.reduce((s, [, cs]) => s + cs.length, 0);
  return (
    <Sheet onClose={fechar} titulo="Resumo">
      <h3>{tipo === 'semana' ? `Semana de ${fmtQuando(ini)} a ${fmtQuando(fim)}` : rotuloDia(data, hojeIso) === 'Hoje' ? 'Compromissos de hoje' : `Compromissos de ${rotuloDia(data, hojeIso)}`}</h3>
      <div className="note">{total ? `${total} ${total > 1 ? 'compromissos' : 'compromisso'}` : tipo === 'semana' ? 'Semana livre, sem compromissos marcados.' : 'Dia livre, sem compromissos marcados.'}</div>
      {grupos.map(([d, cs]) => (
        <div key={d} className="ag-res-dia">
          {tipo === 'semana' && <div className={'ag-dia-t' + (d === hojeIso ? ' hoje' : '')}>{rotuloDia(d, hojeIso)}</div>}
          {cs.map(c => <Item key={c.id} c={c} destaque={tipo === 'semana' && d === hojeIso} onClick={() => abrirComp(c.id)} />)}
        </div>
      ))}
      <div className="ag-bomdia">
        <div className="k"><Icone nome="brilho" tam={16} /> Mensagem do dia</div>
        <p>{msg}</p>
        <button className="btn sec2 sm" onClick={() => void copiar()}><Rot ic="documento">Copiar mensagem</Rot></button>
      </div>
      <div className="ag-lidos">
        {(['Diego', 'Eliane'] as const).map(p => <span key={p} className={lidos[p] ? 'ok' : ''}><span className={'who ' + corPessoa(p)} />{p}: {lidos[p] ? `leu às ${new Date(lidos[p]).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : 'ainda não leu'}</span>)}
      </div>
      <div className="acts2">
        <button className="btn sec2" onClick={fechar}>Fechar</button>
        <button className="btn" disabled={!!lidos[quem]} onClick={async () => { await confirmarLeitura(chave, quem); toast('Leitura confirmada'); fechar(); }}>
          <Rot ic="check">{lidos[quem] ? 'Você já confirmou' : 'Li e confirmo'}</Rot></button>
      </div>
    </Sheet>
  );
}
