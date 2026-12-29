// Envio do Lar em Dia para o Google Agenda. Só num sentido: o que muda no Google não volta para o app.
//  - cada pessoa autoriza uma vez, em Ajustes > Conta; o robô troca o código por uma autorização permanente e a guarda
//    cifrada em casas/{casa}/google/{uid}, que as regras do banco não abrem para ninguém
//  - compromisso: na agenda de quem criou, com a outra pessoa como convidada; "Só eu", sem convidado
//  - tarefa com data e próxima data da rotina: uma cópia na agenda de cada pessoa que pode ver
//  - o que tem hora leva lembrete do Google; o robô só deixa de avisar depois de conferir esse lembrete no Google
// Não há tabela de "o que já foi enviado": cada evento leva a chave do item, e o robô compara o que há com o que deveria haver.
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const API = process.env.GOOGLE_API ?? 'https://www.googleapis.com/calendar/v3';
const OAUTH = process.env.GOOGLE_OAUTH ?? 'https://oauth2.googleapis.com';
export const ANTES = 30; // minutos
const FOLGA = 45;        // marcado mais em cima da hora que isto: o celular pode não receber a tempo, quem avisa é o Lar em Dia
const TZ = 'America/Sao_Paulo';
const PESSOAS = ['Diego', 'Eliane'];
const outra = p => PESSOAS.find(x => x !== p);
const sha = s => createHash('sha1').update(s).digest('hex');
const mais = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const ms = (data, hora) => Date.parse(`${data}T${hora}:00-03:00`);

// ---------- do item do app para o evento ----------
function regra(t) {
  if (t.repete === 's') return ['RRULE:FREQ=WEEKLY'];
  const [, m, d] = (t.ancora || t.data).split('-').map(Number);
  // dia que não existe em todo mês (29 a 31): vale o último que existir, como no app
  if (t.repete === 'm') return [d > 28 ? `RRULE:FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: d - 27 }, (_, i) => 28 + i).join(',')};BYSETPOS=-1` : 'RRULE:FREQ=MONTHLY'];
  return [m === 2 && d === 29 ? 'RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=28,29;BYSETPOS=-1' : 'RRULE:FREQ=YEARLY'];
}

/** O que deve existir no Google para este documento do banco (null = nada). uid = dono, quando é "Só eu". */
export function itemDe(tipo, x, hoje) {
  const base = { ref: x.ref, uid: x.uid ?? '', hora: '', texto: [] };
  if (tipo === 'compromissos') {
    if (x.status === 'cancelado' || (x.status === 'feito' && x.data > hoje)) return null;
    return { ...base, chave: 'a:' + x.id, data: x.data, hora: x.hora || '', titulo: x.titulo, minutos: 60, local: x.local || '', criadoPor: x.criadoPor, convida: !x.uid, ver: 'agenda?ver=' + x.id,
      texto: [`Para: ${x.interessado}`, !x.uid && `Quem acompanha: ${x.acompanha === 'Ambos' ? 'os dois' : x.acompanha}`, x.obs], avisa: p => !!x.uid || x.acompanha === 'Ambos' || x.acompanha === p };
  }
  if (tipo === 'tarefas') {
    if (!x.data || (x.feito && x.data > hoje)) return null;
    return { ...base, chave: 't:' + x.id, data: x.data, hora: x.hora || '', titulo: x.titulo, minutos: 30, ver: 'agenda', repete: !x.feito && x.repete ? regra(x) : undefined, avisa: () => !x.feito };
  }
  if (!x.proxima) return null;
  return { ...base, chave: `c:${x.id}:${x.proxima}`, data: x.proxima, titulo: x.revisao && x.ultima ? x.lembrete : x.nome, ver: 'agenda', avisa: () => false };
}

export function evento(i, pessoa, { site, convidado }) {
  const quando = i.hora
    ? { start: { dateTime: `${i.data}T${i.hora}:00-03:00`, timeZone: TZ }, end: { dateTime: new Date(ms(i.data, i.hora) + i.minutos * 6e4 - 3 * 36e5).toISOString().slice(0, 19) + '-03:00', timeZone: TZ } }
    : { start: { date: i.data }, end: { date: mais(i.data, 1) } };
  const e = {
    summary: i.titulo, location: i.local || '', ...quando, ...(i.repete ? { recurrence: i.repete } : {}),
    description: [...i.texto.filter(Boolean), `Lar em Dia: ${site}#${i.ver}`].join('\n'),
    transparency: i.hora ? 'opaque' : 'transparent',
    visibility: i.uid ? 'private' : 'default', // se a agenda for compartilhada, o "Só eu" aparece apenas como ocupado
    ...(convidado ? { attendees: [{ email: convidado }], guestsCanModify: false } : {})
  };
  const avisa = !!i.hora && i.avisa(pessoa);
  return { e, avisa, marca: sha(JSON.stringify([e, avisa])) };
}
const idDo = (pessoa, chave) => 'lard' + sha(pessoa + chave);
const temAviso = e => !!e?.reminders?.overrides?.some(r => r.method === 'popup');
const mesmaHora = (a, b) => (b.date ? a?.date === b.date : !!a?.dateTime && Date.parse(a.dateTime) === Date.parse(b.dateTime));

// ---------- autorização ----------
const cifra = (segredo, t) => { const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', createHash('sha256').update(segredo).digest(), iv); const d = Buffer.concat([c.update(t, 'utf8'), c.final()]); return [iv, c.getAuthTag(), d].map(b => b.toString('base64')).join('.'); };
const decifra = (segredo, t) => { const [iv, tag, d] = t.split('.').map(x => Buffer.from(x, 'base64')); const c = createDecipheriv('aes-256-gcm', createHash('sha256').update(segredo).digest(), iv); c.setAuthTag(tag); return Buffer.concat([c.update(d), c.final()]).toString('utf8'); };
class Recusa extends Error { constructor(status, motivo) { super(`Google respondeu ${status}: ${motivo}`); this.status = status; this.motivo = motivo; } }

async function pedir(url, op = {}) {
  const r = await fetch(url, { ...op, signal: AbortSignal.timeout(15000) });
  const j = r.status === 204 ? {} : await r.json().catch(() => ({}));
  if (!r.ok) throw new Recusa(r.status, typeof j.error === 'string' ? j.error : j.error?.errors?.[0]?.reason ?? j.error?.status ?? '');
  return j;
}
const autoriza = (caminho, campos) => pedir(OAUTH + caminho, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(campos) });

function agendaDe(token) {
  const faz = (method, caminho, corpo, q = {}) => pedir(`${API}/calendars/primary/events${caminho}?${new URLSearchParams(q)}`, { method, headers: { authorization: 'Bearer ' + token, ...(corpo ? { 'content-type': 'application/json' } : {}) }, ...(corpo ? { body: JSON.stringify(corpo) } : {}) });
  return {
    async lista(desde) {
      const l = []; let conta = '', pageToken;
      do {
        const r = await faz('GET', '', null, { privateExtendedProperty: 'laremdia=1', timeMin: `${desde}T00:00:00-03:00`, maxResults: '2500', ...(pageToken ? { pageToken } : {}) });
        l.push(...(r.items ?? [])); conta = r.summary ?? conta; pageToken = r.nextPageToken;
      } while (pageToken);
      return { l, conta };
    },
    le: id => faz('GET', '/' + id), cria: (e, su) => faz('POST', '', e, { sendUpdates: su }), troca: (id, e, su) => faz('PUT', '/' + id, e, { sendUpdates: su }),
    muda: (id, e) => faz('PATCH', '/' + id, e, { sendUpdates: 'none' }),
    apaga: (id, su) => faz('DELETE', '/' + id, null, { sendUpdates: su }).catch(e => { if (e.status !== 404 && e.status !== 410) throw e; })
  };
}

/**
 * Deixa o Google igual ao app. Devolve avisado(pessoa, 'a:id', 'data hora'): se o lembrete do Google daquela pessoa está garantido.
 * Uma falha no Google nunca impede os avisos do Lar em Dia: na dúvida, quem avisa é o Lar em Dia.
 */
export async function sincronizar({ casa, cliente, membros, emailDaConta, hoje, agora, site }) {
  const pessoas = {}; // pessoa -> ligação
  const avisado = (p, chave, quando) => pessoas[p]?.certos?.[chave] === quando;
  if (!cliente?.id || !cliente?.segredo) return avisado;
  const de = p => Object.keys(membros).find(e => membros[e] === p);

  for (const d of await casa.collection('pessoas').listDocuments()) {
    const st = d.collection('google').doc('conexao'), cofre = casa.collection('google').doc(d.id);
    const pedido = (await st.get()).data();
    if (!pedido) continue;
    try {
      if (pedido.estado === 'aguardando' && pedido.codigo) {
        const pessoa = membros[(await emailDaConta(d.id)).toLowerCase()];
        if (!pessoa) throw new Error('conta fora da lista da casa');
        try {
          const t = await autoriza('/token', { grant_type: 'authorization_code', code: pedido.codigo, redirect_uri: pedido.retorno, client_id: cliente.id, client_secret: cliente.segredo });
          if (!t.refresh_token || !/calendar\.events/.test(t.scope ?? '')) throw new Recusa(400, 'sem_permissao');
          await cofre.set({ pessoa, token: cifra(cliente.segredo, t.refresh_token), certos: {}, convites: {} });
          await st.set({ estado: 'ligado', em: new Date().toISOString() });
        } catch (e) {
          if (!(e instanceof Recusa) || e.status >= 500) throw e; // rede ou Google fora do ar: tenta na próxima
          console.log(`Google Agenda: autorização recusada (${e.motivo})`);
          await st.set({ estado: 'erro', motivo: e.motivo === 'sem_permissao' ? 'permissao' : 'codigo', em: new Date().toISOString() });
          continue;
        }
      }
      const g = (await cofre.get()).data();
      if (!g) continue;
      const c = pessoas[g.pessoa] = { uid: d.id, st, cofre, certos: g.certos ?? {}, convites: g.convites ?? {}, antes: JSON.stringify([g.certos ?? {}, g.convites ?? {}]), estado: pedido.estado };
      if (pedido.estado === 'erro') continue;
      let acesso;
      try { acesso = (await autoriza('/token', { grant_type: 'refresh_token', refresh_token: decifra(cliente.segredo, g.token), client_id: cliente.id, client_secret: cliente.segredo })).access_token; }
      catch (e) {
        if (e instanceof Recusa && e.motivo !== 'invalid_grant') throw e;
        if (!(e instanceof Recusa) && !/auth|decrypt/i.test(e.message)) throw e;
        if (pedido.estado === 'desligando') { await cofre.delete(); await st.delete(); delete pessoas[g.pessoa]; continue; }
        c.estado = 'erro';
        await st.set({ estado: 'erro', motivo: 'caiu', em: new Date().toISOString() });
        continue;
      }
      const api = agendaDe(acesso), { l, conta } = await api.lista(hoje);
      c.conta = conta; c.tem = new Map(l.filter(e => e.status !== 'cancelled').map(e => [e.extendedProperties.private.chave, e])); c.usados = new Set();
      c.api = api; // só depois da leitura: sem ela, não dá para saber o que já existe
      if (pedido.estado === 'desligando') {
        for (const e of l) await c.api.apaga(e.id, 'none');
        await autoriza('/revoke', { token: decifra(cliente.segredo, g.token) }).catch(() => {});
        await cofre.delete(); await st.delete(); delete pessoas[g.pessoa];
        console.log('Google Agenda: desligado a pedido');
      }
    } catch (e) { console.log(`Google Agenda: ${e.message}`); }
  }
  const on = PESSOAS.filter(p => pessoas[p]?.api);
  if (!on.length) return avisado;

  // ---------- o que deveria estar lá ----------
  const caminho = (ref, uid) => (uid ? casa.collection('pessoas').doc(uid) : casa).collection(ref);
  const uids = ['', ...on.map(p => pessoas[p].uid)], campo = { compromissos: 'data', tarefas: 'data', cuidados: 'proxima' };
  const itens = (await Promise.all(uids.flatMap(uid => Object.keys(campo).map(async tipo =>
    (await caminho(tipo, uid).where(campo[tipo], '>=', hoje).get()).docs.map(d => itemDe(tipo, { ...d.data(), id: d.id, uid, ref: `${tipo}/${d.id}` }, hoje)))))).flat().filter(Boolean);

  let feitos = 0, falhas = 0;
  const publico = i => (i.uid ? on.filter(p => pessoas[p].uid === i.uid) : on);
  const emailDe = p => pessoas[p]?.conta || de(p);

  /** Cria ou acerta um evento; soAcerta = não cria se não existir. */
  async function grava(p, i, convidado, soAcerta) {
    const c = pessoas[p], tem = c.tem.get(i.chave);
    c.usados.add(i.chave);
    if (!tem && soAcerta) return null;
    const { e, avisa, marca } = evento(i, p, { site, convidado }), id = tem?.id ?? idDo(p, i.chave);
    let atual = tem;
    if (!tem || tem.extendedProperties.private.marca !== marca || tem.summary !== e.summary || !mesmaHora(tem.start, e.start)) {
      const cedo = i.hora && (ms(i.data, i.hora) - agora) / 6e4 > FOLGA;
      const lembra = avisa && (cedo || i.repete);
      const corpo = { ...e, id, status: 'confirmed', extendedProperties: { private: { laremdia: '1', chave: i.chave, ref: i.ref, uid: i.uid, marca } },
        // prazo que a pessoa mudou direto no Google continua valendo
        reminders: lembra ? (temAviso(tem) ? tem.reminders : { useDefault: false, overrides: [{ method: 'popup', minutes: ANTES }] }) : { useDefault: false, overrides: [] } };
      if (convidado) { const ja = tem?.attendees?.find(a => a.email?.toLowerCase() === convidado.toLowerCase()); if (ja && mesmaHora(tem.start, e.start)) corpo.attendees = [ja]; }
      const su = convidado || tem?.attendees?.length ? (pessoas[outra(p)]?.api ? 'externalOnly' : 'all') : 'none';
      if (tem) atual = await c.api.troca(id, corpo, su);
      else try { atual = await c.api.cria(corpo, su); }
        catch (x) { if (x.status !== 409) throw x; atual = await c.api.troca(id, corpo, su); } // já existiu (apagado no Google ou data passada)
      feitos++;
    }
    if (i.hora) { if (avisa && temAviso(atual)) c.certos[i.chave] = `${i.data} ${i.hora}`; else delete c.certos[i.chave]; }
    return { id, marca };
  }

  /** Na agenda da pessoa convidada que também autorizou: aceita o convite e põe o lembrete dela. */
  async function convidada(p, i, id, marca) {
    const c = pessoas[p], cont = marca + i.avisa(p);
    if (c.convites[i.chave] === cont) return;
    const cedo = i.hora && (ms(i.data, i.hora) - agora) / 6e4 > FOLGA, lembra = cedo && i.avisa(p);
    const e = await c.api.le(id), eu = e.attendees?.find(a => a.self);
    if (!eu) throw new Error('convite ainda não chegou');
    const r = await c.api.muda(id, { reminders: { useDefault: false, overrides: lembra ? [{ method: 'popup', minutes: ANTES }] : [] },
      attendees: e.attendees.map(a => (a.self && a.responseStatus === 'needsAction' ? { ...a, responseStatus: 'accepted' } : a)) });
    if (lembra && temAviso(r) && eu.responseStatus !== 'declined') c.certos[i.chave] = `${i.data} ${i.hora}`; else delete c.certos[i.chave];
    c.convites[i.chave] = cont; feitos++;
  }

  const tenta = async (f, onde) => { try { await f(); } catch (e) { falhas++; onde.forEach(p => { pessoas[p].falhou = true; }); if (falhas < 4) console.log(`Google Agenda: ${e.message}`); } };
  const parar = () => falhas > 8;

  async function envia(i, soAcerta) {
    const quem = publico(i);
    if (!i.convida) { for (const p of quem) await tenta(() => grava(p, i, '', soAcerta), [p]); return; }
    const autor = i.criadoPor;
    // autorização de quem criou caiu: o evento continua na agenda dela, então não cria outro
    if (pessoas[autor] && !pessoas[autor].api) { quem.forEach(p => pessoas[p].usados.add(i.chave)); return; }
    const org = quem.find(p => pessoas[p].tem.has(i.chave)) ?? (quem.includes(autor) ? autor : quem[0]), conv = outra(org);
    await tenta(async () => {
      const r = await grava(org, i, emailDe(conv) ?? '', soAcerta);
      if (r && pessoas[conv]?.api) await tenta(() => convidada(conv, i, r.id, r.marca), [conv]);
    }, [org]);
  }
  for (const i of itens) { if (parar()) break; await envia(i, false); }

  // ---------- o que está lá e não estava na busca acima: atrasado que se repete, feito, excluído, virou "Só eu"… ----------
  for (const p of on) for (const [chave, e] of pessoas[p].tem) {
    if (parar()) break;
    const c = pessoas[p], { ref, uid } = e.extendedProperties.private, dia = e.start.date ?? new Date(Date.parse(e.start.dateTime) - 3 * 36e5).toISOString().slice(0, 10);
    if (c.usados.has(chave) || (dia < hoje && !e.recurrence)) continue;
    await tenta(async () => {
      const [tipo, id] = ref.split('/'), d = await caminho(tipo, uid).doc(id).get(), x = d.data();
      const i = x && (!uid || uid === c.uid) ? itemDe(tipo, { ...x, id, uid, ref }, hoje) : null;
      if (i?.chave === chave) return envia(i, true);
      if (x && tipo === 'cuidados' && dia === hoje && (x.ultima === hoje || x.base === hoje)) return; // feito hoje: fica como histórico
      await c.api.apaga(e.id, e.attendees?.length ? (pessoas[outra(p)]?.api ? 'externalOnly' : 'all') : 'none');
      delete c.certos[chave]; feitos++;
    }, [p]);
  }

  for (const p of on) {
    const c = pessoas[p];
    for (const [k, q] of Object.entries(c.certos)) if (q < hoje) delete c.certos[k];
    const vivos = new Set(itens.map(i => i.chave)); // convites de itens que saíram
    for (const k of Object.keys(c.convites)) if (!vivos.has(k)) { delete c.convites[k]; delete c.certos[k]; }
    if (JSON.stringify([c.certos, c.convites]) !== c.antes) await c.cofre.update({ certos: c.certos, convites: c.convites });
  }
  if (feitos || falhas) console.log(`Google Agenda: ${feitos} mudança(s) enviada(s)${falhas ? `, ${falhas} falha(s)` : ''}`);
  return avisado;
}
