import { useEffect, useMemo, useRef, useState } from 'react';
import { gravarRegistro, prepararRegistro, useDia } from '../data/dia';
import { adicionarGastos, salvarApelido, useCasa } from '../data/store';
import { brl, fmtData, hojeISO, idxCurto, idxYm, ymIdx } from '../lib/datas';
import { calcularMesFatura, dividirEmParcelas, gerarParcelas } from '../lib/fatura';
import { buscarDuplicata, buscarSugestoes, momento, normalizarChave, parcelasPorMes, type Estabelecimento } from '../lib/consultas';
import { acharCuidado, custosDe, somaCustos, type Unidade } from '../lib/dia';
import { ehReembolso, FORMAS_PAGAMENTO, PESSOAS, type FormaPagamento, type Gasto, type Pessoa } from '../types';
import { plural } from '../lib/mercado';
import { prepararConclusao } from '../data/mercado';
import { useConcluirMercado } from './Mercado';
import { Seg, useToast } from '../ui/base';
import { Icone, PessoaRot, Rot } from '../ui/icones';
import { GraficoParcelas } from './Parcelas';
import { usePrefs } from '../data/preferencias';
import { CartaoMini } from '../ui/cartao';
import { acharApelido, cartaoDoAviso, chaveApelido, fecharApp, nomeBonito, type DadosBanco } from '../lib/aviso-banco';

export type PresetLancar = 'parcelado' | 'estorno' | null;

/** Despesa aberta a partir de um cuidado: ele é registrado junto, quando a despesa é salva. */
export interface CuidadoLancar { id: string; data: string; cada: number; un: Unidade }

export function Lancar({ aoSalvar, preset = null, aviso = null, fecharAoSalvar = false, cuidado, aoConcluirCuidado, mercado = false, aoConcluirMercado }: {
  /** Pode devolver como voltar atrás, para o "Desfazer" do aviso. */
  aoSalvar: () => void | (() => void); preset?: PresetLancar; aviso?: DadosBanco | null; fecharAoSalvar?: boolean; cuidado?: CuidadoLancar; aoConcluirCuidado?: () => void;
  /** Compra da lista de mercado: a lista é concluída junto, quando a despesa é salva. */
  mercado?: boolean; aoConcluirMercado?: () => void;
}) {
  const { categorias, cartoes, gastos, estabelecimentos, faturaAtual, apelidos, carregado, mercado: lista, mercadoUsos } = useCasa();
  const pegos = mercado ? lista.filter(i => i.ok).length : 0;
  const concluirMercado = useConcluirMercado();
  const toast = useToast();
  const prefs = usePrefs();
  const dia = useDia();
  const cui = cuidado && dia.cuidados.find(x => x.id === cuidado.id);
  const regDoDia = cui && dia.registros.find(r => r.cuidado === cui.id && r.vis === cui.vis && r.data === cuidado.data && !r.revisao);
  const custosDoDia = regDoDia ? custosDe(gastos, regDoDia.id) : [];
  // última despesa deste cuidado: traz o local e a forma de pagamento de sempre
  const [antes] = useState(() => { if (!cui) return undefined; const ids = new Set(dia.registros.filter(r => r.cuidado === cui.id).map(r => r.id)); return regDoDia && custosDoDia.length ? undefined : gastos.filter(g => g.registro && ids.has(g.registro) && !ehReembolso(g)).sort((a, b) => b.data.localeCompare(a.data) || momento(a) - momento(b))[0]; });
  const [quem, setQuem] = useState<Pessoa>(prefs.quem);
  const [centavos, setCentavos] = useState(aviso ? Math.round(aviso.valor * 100) : 0);
  const [desc, setDesc] = useState(aviso ? nomeBonito(aviso.local) : antes?.descricao ?? '');
  const [categoria, setCategoria] = useState(cui && categorias.some(x => x.nome === cui.categoria) ? cui.categoria : '');
  const [sub, setSub] = useState(cui?.subcategoria ?? '');
  const [obs, setObs] = useState('');
  const [verObs, setVerObs] = useState(!!cui);
  const [pag, setPag] = useState<FormaPagamento>(aviso?.debito ? 'Cartão Débito' : antes?.formaPagamento ?? 'Cartão Crédito');
  const [cartao, setCartao] = useState(antes?.cartao ?? '');
  const [dataSimples, setDataSimples] = useState(aviso?.data || cuidado?.data || hojeISO());
  const [dataCompra, setDataCompra] = useState(aviso?.data || cuidado?.data || hojeISO());
  const [mesManual, setMesManual] = useState<number | null>(null);
  const [parcelado, setParcelado] = useState(preset === 'parcelado');
  const [nTxt, setNTxt] = useState('');
  const [modoValor, setModoValor] = useState<'total' | 'parcela'>('total');
  const [andamento, setAndamento] = useState(false);
  const [k, setK] = useState(2);
  const [reemb, setReemb] = useState(preset === 'estorno');
  const [dup, setDup] = useState<Gasto | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [sugIdx, setSugIdx] = useState(-1);
  const [sugAberta, setSugAberta] = useState(false);
  const nRef = useRef<HTMLInputElement>(null);
  const [doAviso, setDoAviso] = useState(!!aviso);
  const avisoAplicado = useRef(false);
  const catManual = useRef(!!cui);
  const [ligar, setLigar] = useState(true);
  const outroCusto = useRef(false);

  // "Quem gastou" vem marcado com quem está usando o app (com o login Google, será o dono da conta).
  // Dá para trocar no lançamento; depois de salvar volta para quem está usando.
  useEffect(() => { setQuem(prefs.quem); }, [prefs.quem]);
  useEffect(() => { if (categorias.length) setCategoria(atual => atual || categorias[0].nome); }, [categorias, categoria]);
  // compra do mercado: já vem em Supermercado (espera as categorias carregarem, para quando o widget abre o app do zero; depois da escolha padrão acima, para valer esta)
  const mercadoAplicado = useRef(false);
  useEffect(() => {
    if (!mercado || mercadoAplicado.current || !categorias.length) return;
    mercadoAplicado.current = true;
    const m = categorias.find(x => x.subs.includes('Supermercado')) ?? categorias.find(x => /^alimenta/i.test(x.nome));
    if (m) { catManual.current = true; setCategoria(m.nome); setSub(m.subs.includes('Supermercado') ? 'Supermercado' : ''); }
  }, [mercado, categorias]);
  useEffect(() => { if (cartoes.length) setCartao(atual => cartoes.some(c => c.nome === atual) ? atual : cartoes[0].nome); }, [cartoes, cartao]);

  const cred = pag === 'Cartão Crédito';
  const nNum = parseInt(nTxt);
  const n = cred && !reemb && parcelado && nNum >= 2 && nNum <= 99 ? nNum : 1;
  const nInvalido = parcelado && nTxt !== '' && !(nNum >= 2 && nNum <= 99);
  const c = cartoes.find(x => x.nome === cartao);
  const mesAuto = ymIdx(calcularMesFatura(dataCompra || hojeISO(), c));
  const prim = mesManual ?? mesAuto;
  const v = centavos / 100;
  const total = modoValor === 'parcela' && n > 1 ? Math.round(v * n * 100) / 100 : v;
  const kEf = andamento && n > 1 ? Math.min(k, n) : 1;
  const vps = n > 1 ? dividirEmParcelas(total, n) : [total];
  const ultimo = prim + (n - kEf);
  const subs = categorias.find(x => x.nome === categoria)?.subs ?? [];
  // locais já usados pela chave do nome ("Santos Sistemas de Segurança", "SANTOS SISTEMAS DE SEGURANÇA" → o mesmo); empate fica com o mais usado
  const porChave = useMemo(() => {
    const m = new Map<string, Estabelecimento>();
    for (const e of estabelecimentos.values()) { const k = chaveApelido(e.nome); const j = m.get(k); if (k && (!j || e.count > j.count)) m.set(k, e); }
    return m;
  }, [estabelecimentos]);
  const sugestoes = useMemo(() => buscarSugestoes(estabelecimentos, desc), [estabelecimentos, desc]);
  // o local parece ser de um cuidado (ex.: barbearia → corte de cabelo): oferece registrar junto
  const dataLanc = cred ? dataCompra : dataSimples;
  const achado = !cuidado && !reemb && !andamento && desc.trim() && dataLanc <= hojeISO() ? acharCuidado(dia.cuidados, desc) : undefined;
  const compromisso = useMemo(() => parcelasPorMes(gastos), [gastos]);

  // aviso do banco: escolhe o cartão e, se o local já foi usado antes, traz a categoria de sempre
  // (espera os lançamentos carregarem: sem eles não há "categoria de sempre" para sugerir)
  useEffect(() => {
    if (!aviso || avisoAplicado.current || !cartoes.length || !carregado) return;
    avisoAplicado.current = true;
    const cc = cartaoDoAviso(cartoes, aviso, prefs.quem);
    if (cc && !aviso.debito) setCartao(cc.nome);
    // nome lembrado (ex.: "ZP*Santos" já foi lançado como "Santos Sistemas de Segurança") vale mais que a busca aproximada;
    // a categoria vem do efeito abaixo, que olha o nome escolhido
    const apelido = acharApelido(apelidos, aviso.local)?.nome;
    const e = apelido ? null : porChave.get(chaveApelido(aviso.local)) ?? buscarSugestoes(estabelecimentos, aviso.local)[0];
    if (apelido) setDesc(apelido); else if (e) setDesc(e.nome);
  }, [aviso, cartoes, estabelecimentos, porChave, carregado, prefs.quem, apelidos]);

  // nome igual a um local já usado → traz a categoria de sempre (até a pessoa escolher outra categoria)
  useEffect(() => {
    if (catManual.current) return;
    const e = porChave.get(chaveApelido(desc));
    if (e?.categoria && categorias.some(x => x.nome === e.categoria)) { setCategoria(e.categoria); setSub(e.subcategoria ?? ''); }
  }, [desc, porChave, categorias]);

  // guarda o nome escolhido para o nome do aviso; se voltou ao nome do banco, esquece o apelido
  const lembrarNome = (local: string, nome: string) => {
    const chave = chaveApelido(local);
    if (!chave) return;
    const novo = chaveApelido(nome) === chave ? '' : nome;
    if ((apelidos[chave]?.nome ?? '') === novo) return;
    salvarApelido(chave, novo ? { nome: novo, original: local } : null).catch(() => { /* só a memória do nome; o lançamento já foi salvo */ });
  };

  const aplicar = (e: Estabelecimento) => {
    setDesc(e.nome); setSugAberta(false);
    if (e.categoria && categorias.some(x => x.nome === e.categoria)) { setCategoria(e.categoria); setSub(e.subcategoria ?? ''); }
    if (e.formaPagamento) { setPag(e.formaPagamento); if (e.cartao && cartoes.some(x => x.nome === e.cartao)) setCartao(e.cartao); }
    if (e.valorMedio && !centavos) setCentavos(Math.round(e.valorMedio * 100));
  };

  const limpar = () => {
    setCentavos(0); setDesc(''); setObs(''); setVerObs(false); setSub(''); setParcelado(false); setNTxt(''); setModoValor('total');
    setAndamento(false); setReemb(false); setMesManual(null); setDup(null); setQuem(prefs.quem); setDoAviso(false); catManual.current = false; setLigar(true);
  };

  const concluirCuidado = () => aoConcluirCuidado?.();
  const semCusto = async () => {
    if (!cui) return;
    try {
      const j = prepararRegistro(dia.uid, cui, cuidado, dia.registros, prefs.quem);
      const desfazer = await gravarRegistro(j);
      concluirCuidado(); toast(j.proxima ? `Registrado. ${cui.lembrete}: ${fmtData(j.proxima)}` : 'Registrado no histórico', desfazer);
    } catch (e) { toast('Não foi possível salvar: ' + (e as Error).message); }
  };

  const semLancar = async () => {
    try { const desfazer = await concluirMercado(); if (fecharAoSalvar) return fecharApp('Compra concluída'); aoConcluirMercado?.(); toast('Compra concluída', desfazer); }
    catch (e) { toast('Não foi possível salvar: ' + (e as Error).message); }
  };

  const salvar = async (forcar = false) => {
    if (!desc.trim()) return toast('Informe o local.');
    if (!(total > 0)) return toast('Informe o valor.');
    if (cred && !c) return toast('Cadastre um cartão em Ajustes → Cartões.');
    if (parcelado && cred && !reemb && n === 1) { nRef.current?.focus(); return toast('Digite o número de parcelas (2 a 99).'); }
    const data = cred ? dataCompra : dataSimples;
    if (!forcar) { const d = buscarDuplicata(gastos, data, total, desc, cred ? cartao : null, reemb); if (d) { setDup(d); return; } }
    const base = { usuario: quem, data, descricao: desc.trim(), categoria: categoria || 'Outros', subcategoria: sub, observacao: obs.trim(), formaPagamento: pag };
    const novos = cred
      ? reemb
        ? [{ ...base, cartao, valor: total, mesFatura: idxYm(prim), parcelaAtual: null, parcelaTotal: null, valorTotalCompra: null, grupoId: null, tipoLancamento: 'reembolso' as const }]
        : gerarParcelas({ ...base, cartao, tipoLancamento: 'gasto' }, { total, n, primeiroMes: idxYm(prim), desdeParcela: kEf })
      : [{ ...base, cartao: null, valor: total, mesFatura: data.slice(0, 7), parcelaAtual: null, parcelaTotal: null, valorTotalCompra: null, grupoId: null, tipoLancamento: 'gasto' as const }];
    setSalvando(true);
    try {
      // cuidado e despesa entram no mesmo lote: ou grava os dois, ou nenhum
      const alvo = cui ?? (ligar ? achado : undefined);
      const j = alvo && prepararRegistro(dia.uid, alvo, cui ? cuidado : { data, cada: alvo.cada, un: alvo.un }, dia.registros, prefs.quem);
      // a lista de mercado também entra no lote: sai do carrinho só se a despesa for gravada
      const m = pegos ? prepararConclusao(lista, mercadoUsos) : undefined;
      const desfazer = await adicionarGastos(j ? novos.map(x => ({ ...x, registro: j.registro })) : novos, { faz: b => { j?.faz(b); m?.faz(b); }, desfaz: b => { j?.desfaz(b); m?.desfaz(b); } });
      if (aviso && doAviso) lembrarNome(aviso.local, desc.trim());
      const outro = quem === 'Diego' ? 'Eliane' : 'Diego';
      const semNet = navigator.onLine === false;
      const msg = semNet ? (reemb ? 'Estorno guardado' : novos.length > 1 ? `${novos.length} parcelas guardadas` : 'Gasto guardado') + '. Sem internet: sobe sozinho quando a conexão voltar.'
        : reemb ? 'Estorno lançado' : novos.length > 1 ? `${novos.length} parcelas criadas. ${outro} já vê.` : `Gasto lançado. ${outro} já vê.`;
      limpar();
      const volta = aoSalvar();
      toast(msg + (alvo && j?.proxima ? ` ${alvo.lembrete}: ${fmtData(j.proxima)}.` : ''), volta ? async () => { await desfazer(); volta(); } : desfazer);
      if (cui) {
        if (!outroCusto.current) return concluirCuidado();
        // próximo custo do mesmo registro: mantém quem pagou, a categoria e a forma de pagamento
        setQuem(quem); setSub(sub); setVerObs(true); window.scrollTo({ top: 0 });
        return;
      }
      if (mercado && !fecharAoSalvar) return aoConcluirMercado?.();
      if (fecharAoSalvar) fecharApp(msg);
    } catch (e) { toast('Não foi possível salvar: ' + (e as Error).message); }
    finally { setSalvando(false); }
  };

  const hojeV = compromisso.get(faturaAtual) ?? 0;
  const extra = new Map<number, number>();
  if (n > 1) for (let i = kEf - 1; i < n; i++) extra.set(prim + (i - (kEf - 1)), vps[i]);

  return (
    <div className="card">
      {cui && <div className="aviso-banco md-cuidado"><Icone nome="check" tam={18} /><span>
        <b>{cui.nome}</b>, feito em {fmtData(cuidado.data)}. {regDoDia ? 'Já registrado.' : 'A tarefa é registrada quando você salvar a despesa.'}
        {custosDoDia.map(({ g, v }) => <span key={g.id} className="md-custo"><span>{g.observacao || g.descricao}</span><span className="num">{brl(v)}</span></span>)}
        {custosDoDia.length > 0 && <span className="md-custo"><b>Total até agora</b><b className="num">{brl(somaCustos(custosDoDia))}</b></span>}
        {cui.vis === 'eu' && <small style={{ display: 'block', marginTop: 4 }}>A tarefa é só sua, mas a despesa aparece em Gastos para {prefs.quem === 'Diego' ? 'Eliane' : 'Diego'}: local, valor, categoria e detalhes.</small>}
        <button type="button" className="linkbtn" onClick={() => { if (regDoDia) concluirCuidado(); else void semCusto(); }}>{regDoDia ? 'Concluir sem outro custo' : 'Não teve custo, só registrar'}</button>
      </span></div>}
      {pegos > 0 && <div className="aviso-banco md-cuidado"><Icone nome="carrinho" tam={18} /><span>
        <b>Compra do mercado</b>, {plural(pegos)} no carrinho. A lista é concluída quando você salvar a despesa.
        <br /><button type="button" className="linkbtn" onClick={() => void semLancar()}>Concluir sem lançar o gasto</button></span></div>}
      {doAviso && <div className="aviso-banco"><Icone nome="sino" tam={18} /><span>Preenchido pelo aviso do banco. Confira a categoria e salve. Se trocar o nome do local, da próxima vez ele já vem assim.</span></div>}
      <div className="sec">
        <div className="sec-t"><span className="n">1</span>Quem gastou</div>
        <Seg className="tog" valor={quem} opcoes={PESSOAS.map(p => [p, <PessoaRot key={p} p={p} tam={22} />])} onChange={setQuem} />
      </div>
      <div className="sec">
        <div className="sec-t"><span className="n">2</span>Quanto</div>
        <input className="inp valor num" inputMode="numeric" autoComplete="off" aria-label="Valor" value={brl(centavos / 100)}
          onChange={e => setCentavos(Number(e.target.value.replace(/\D/g, '').slice(0, 11)) || 0)} />
        {n > 1 && <div style={{ display: 'flex', justifyContent: 'center', marginTop: 8 }}>
          <Seg className="minitog" valor={modoValor} opcoes={[['total', 'Valor total'], ['parcela', 'Valor de cada parcela']]}
            onChange={m => { setCentavos(m === 'parcela' ? Math.round(centavos / n) : centavos * n); setModoValor(m); }} />
        </div>}
      </div>
      <div className="sec">
        <div className="sec-t"><span className="n">3</span>Onde foi</div>
        <label className="l" htmlFor="desc">Local / Estabelecimento</label>
        <div className="campo-sug">
          <input className="inp" id="desc" autoComplete="off" placeholder="Ex: Havan, Posto Tigrão, Super Viza" value={desc}
            onChange={e => { setDesc(e.target.value); setSugAberta(true); setSugIdx(-1); }} onFocus={() => setSugAberta(true)} onBlur={() => setTimeout(() => setSugAberta(false), 150)}
            onKeyDown={e => {
              if (!sugAberta || !sugestoes.length) return;
              if (e.key === 'ArrowDown') { e.preventDefault(); setSugIdx(i => Math.min(i + 1, sugestoes.length - 1)); }
              else if (e.key === 'ArrowUp') { e.preventDefault(); setSugIdx(i => Math.max(i - 1, -1)); }
              else if (e.key === 'Enter' && sugIdx >= 0) { e.preventDefault(); aplicar(sugestoes[sugIdx]); }
              else if (e.key === 'Escape') setSugAberta(false);
            }} />
          {sugAberta && sugestoes.length > 0 && normalizarChave(desc) !== normalizarChave(sugestoes[0].nome) && (
            <div className="sugestoes">{sugestoes.map((s, i) => (
              <button key={s.nome} type="button" className={i === sugIdx ? 'on' : ''} onMouseDown={e => { e.preventDefault(); aplicar(s); }}>
                <span><b>{s.nome}</b><small>{[s.categoria, s.subcategoria, s.formaPagamento, s.cartao].filter(Boolean).join(' · ')}</small></span><em>{s.count}x</em>
              </button>))}</div>
          )}
        </div>
        <div className="row2 st" style={{ marginTop: 12 }}>
          <div><label className="l" htmlFor="cat">Categoria</label><select className="inp" id="cat" value={categoria} onChange={e => { catManual.current = true; setCategoria(e.target.value); setSub(''); }}>{categorias.map(x => <option key={x.nome}>{x.nome}</option>)}</select></div>
          <div><label className="l" htmlFor="sub">Subcategoria</label><select className="inp" id="sub" value={sub} onChange={e => setSub(e.target.value)}><option value="">—</option>{subs.map(s => <option key={s}>{s}</option>)}</select></div>
        </div>
        <button type="button" className="linkbtn" aria-expanded={verObs} onClick={() => setVerObs(!verObs)}>{verObs ? '− Ocultar detalhes' : '+ Adicionar detalhes (opcional)'}</button>
        {verObs && <div style={{ marginTop: 8 }}><label className="l" htmlFor="obs">Detalhes (o que foi)</label><input className="inp" id="obs" autoFocus={!cui} value={obs} onChange={e => setObs(e.target.value)} placeholder={cui ? 'Ex: Óleo 2T, Combustível' : 'Ex: Abastecimento Carro, Presente para o fulano'} /></div>}
      </div>
      <div className="sec">
        <div className="sec-t"><span className="n">4</span>Como pagou</div>
        <Seg className="tog" valor={pag} opcoes={FORMAS_PAGAMENTO.map(f => [f.valor, <Rot key={f.valor} ic={f.icone}>{f.curto}</Rot>])} onChange={setPag} />
      </div>
      {!cred && (
        <div className="sec"><div className="sec-t"><span className="n">5</span>Quando</div>
          <input type="date" className="inp" aria-label="Data" value={dataSimples} onChange={e => setDataSimples(e.target.value)} /></div>
      )}
      {cred && (
        <div className="credito">
          <div><label className="l">Cartão</label>
            {cartoes.length ? <div className="cc-pick">{cartoes.map(x => <CartaoMini key={x.nome} nome={x.nome} banco={x.banco} linha={`fecha ${x.fechamento} · vence ${x.vencimento}`} selecionado={x.nome === cartao} onClick={() => { setCartao(x.nome); setMesManual(null); }} />)}</div>
              : <div className="note">Cadastre um cartão em Ajustes → Cartões.</div>}</div>
          <div className="row2 st">
            <div><label className="l" htmlFor="dc">Data da compra</label><input type="date" className="inp" id="dc" value={dataCompra} onChange={e => { setDataCompra(e.target.value); setMesManual(null); }} /></div>
            <div><label className="l">{reemb ? 'Desconta na fatura de' : '1ª parcela cai na fatura de'}</label>
              <div className="mesadj"><button type="button" onClick={() => setMesManual(prim - 1)} aria-label="Mês anterior"><Icone nome="esq" tam={18} /></button>
                <div className="m">{idxCurto(prim)}<small>{mesManual != null && mesManual !== mesAuto ? <span className="tag warn">ajustado</span> : 'pelo fechamento do cartão'}</small></div>
                <button type="button" onClick={() => setMesManual(prim + 1)} aria-label="Próximo mês"><Icone nome="dir" tam={18} /></button></div></div>
          </div>
          {!reemb && <div>
            <label className="l">Forma</label>
            <Seg className="tog" valor={parcelado ? 'p' : 'v'} opcoes={[['v', 'À vista'], ['p', <Rot key="p" ic="parcelas">Parcelado</Rot>]]} onChange={x => { setParcelado(x === 'p'); if (x !== 'p' && modoValor === 'parcela') { setCentavos(centavos * n); setModoValor('total'); } }} />
            {parcelado && <div className="parc-in">
              <label className="l" htmlFor="nParc" style={{ margin: 0 }}>Número de parcelas</label>
              <input ref={nRef} id="nParc" autoFocus className={'inp num' + (nInvalido ? ' erro' : '')} type="number" min={2} max={99} inputMode="numeric" placeholder="Ex: 17" value={nTxt} onChange={e => setNTxt(e.target.value)} />
              <span className="hint">de 2 a 99</span></div>}
          </div>}
          {n > 1 && <div>
            <label className="switch"><input type="checkbox" checked={andamento} onChange={e => setAndamento(e.target.checked)} /><span className="sw" />Compra que já está sendo paga</label>
            {andamento && <div className="indent">
              <div className="stepper"><span>A próxima fatura traz a parcela</span>
                <div className="box"><button type="button" onClick={() => setK(Math.max(1, kEf - 1))}>−</button><input type="number" value={kEf} onChange={e => setK(Number(e.target.value) || 1)} aria-label="Parcela atual" /><button type="button" onClick={() => setK(Math.min(n, kEf + 1))}>+</button></div>
                <span>de <b>{n}</b></span></div>
              <div className="note">Entram só as parcelas <b>{kEf} a {n}</b> ({n - kEf + 1} lançamentos). As {kEf - 1} já pagas ficam de fora para não mexer em faturas passadas.</div>
            </div>}
          </div>}
          <div><label className="switch"><input type="checkbox" checked={reemb} onChange={e => setReemb(e.target.checked)} /><span className="sw" />É um estorno / reembolso</label></div>
          {c && total > 0 && (
            <div className="prev" aria-live="polite">
              {reemb ? <div className="prev-h"><div className="big num" style={{ color: 'var(--success)' }}>{brl(total)}</div><div className="side2">Descontado da fatura de <b>{idxCurto(prim)}</b></div></div>
                : n === 1 ? <div className="prev-h"><div className="big num">{brl(total)} <span>à vista</span></div><div className="side2">Cai na fatura de <b>{idxCurto(prim)}</b></div></div>
                : <>
                  <div className="prev-h"><div className="big num">{n}x {brl(vps[0])}</div><div className="side2">Total <b className="num">{brl(total)}</b><br />{idxCurto(prim)} → <b>{idxCurto(ultimo)}</b></div></div>
                  <LinhaDoTempo prim={prim} ultimo={ultimo} k={kEf} n={n} vps={vps} />
                  <div className="note">
                    {modoValor === 'parcela' && <>Total: <b>{n} × {brl(vps[0])} = {brl(total)}</b>.<br /></>}
                    {vps[n - 1] !== vps[0] && <>A última parcela fica em <b>{brl(vps[n - 1])}</b> para fechar o total exato.<br /></>}
                    {c.nome} fecha dia {c.fechamento} e vence dia {c.vencimento}.
                  </div>
                  <div className="impacto">
                    <div className="note" style={{ marginBottom: 10 }}>Parcelas de todos os cartões na fatura de {idxCurto(faturaAtual)}: <b className="num">{brl(hojeV)}</b> → <b className="num">{brl(hojeV + (extra.get(faturaAtual) ?? 0))}</b></div>
                    <GraficoParcelas inicio={faturaAtual} extra={extra} altura={80} />
                  </div>
                </>}
            </div>
          )}
        </div>
      )}
      {dup && (
        <div className="aviso warn" style={{ marginBottom: 12 }}>
          <span className="ic-in warn"><Icone nome="alerta" tam={16} /></span> Já existe <b>{dup.descricao}</b> de <b>{brl(dup.valorTotalCompra ?? dup.valor)}</b> nesta data, lançado por {dup.usuario}. Confira antes de lançar de novo.
          <div className="acts2" style={{ marginTop: 10 }}><button className="btn sec2 sm" onClick={() => setDup(null)}>Cancelar</button><button className="btn sm" onClick={() => { setDup(null); void salvar(true); }}>Lançar mesmo assim</button></div>
        </div>
      )}
      {achado && <div className="sec"><label className="switch"><input type="checkbox" checked={ligar} onChange={e => setLigar(e.target.checked)} /><span className="sw" />Registrar também: {achado.nome}</label></div>}
      <button className="btn" disabled={salvando} onClick={() => { outroCusto.current = false; void salvar(); }}>
        {salvando ? 'Salvando…' : !cred ? 'Adicionar gasto' : reemb ? 'Lançar estorno' : n > 1 ? `Lançar ${n - kEf + 1} parcelas` : 'Adicionar gasto'}
      </button>
      {cui && <button className="btn sec2" style={{ marginTop: 8 }} disabled={salvando} onClick={() => { outroCusto.current = true; void salvar(); }}>Salvar e lançar outro custo</button>}
    </div>
  );
}

function LinhaDoTempo({ prim, ultimo, k, n, vps }: { prim: number; ultimo: number; k: number; n: number; vps: number[] }) {
  const anos = new Map<number, Map<number, number>>();
  for (let i = k - 1; i < n; i++) { const m = prim + (i - (k - 1)); const a = Math.floor(m / 12); if (!anos.has(a)) anos.set(a, new Map()); anos.get(a)!.set(m % 12, i + 1); }
  return (
    <div className="tl">
      <div className="tl-ano"><span /><div className="tl-cells">{'JFMAMJJASOND'.split('').map((x, i) => <span key={i} className="tl-m">{x}</span>)}</div></div>
      {[...anos.entries()].map(([a, ms]) => (
        <div key={a} className="tl-ano"><span>{a}</span><div className="tl-cells">
          {Array.from({ length: 12 }, (_, m) => { const p = ms.get(m), i = a * 12 + m;
            return p ? <div key={m} className={'cell p' + (i === prim ? ' first' : '') + (i === ultimo ? ' last' : '')} title={`${idxCurto(i)} · parcela ${p}/${n} · ${brl(vps[p - 1])}`}>{p}</div> : <div key={m} className="cell" />; })}
        </div></div>
      ))}
    </div>
  );
}
