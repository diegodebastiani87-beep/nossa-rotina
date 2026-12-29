// Robô dos avisos da agenda do Lar em Dia. Roda no GitHub Actions a cada 5 minutos (.github/workflows/avisos-agenda.yml).
//  - segunda, a partir das 08:00: resumo da semana (com os de hoje em destaque) para os dois
//  - outros dias, a partir das 08:00: resumo do dia para os dois
//  - sem nada marcado (no dia ou, na segunda, na semana), não manda resumo
//  - 30 min antes de cada compromisso com horário: lembrete para quem acompanha
//  - compromisso "Só eu" (pessoas/{uid}/compromissos): resumo e lembrete só para quem criou
//  - Google Agenda: envia compromissos, tarefas e rotina (google.mjs); lembrete garantido no Google não é repetido aqui
//  - ESCUTAR=<segundos>: das 6h às 23h, fica de prontidão até completar esse tempo e envia ao Google assim que algo muda (escutar.mjs)
// Cada envio fica registrado em casas/{casa}/envios (resumos) ou no próprio compromisso (lembrete), para não repetir.
// Uso: CONTA_SERVICO='<json>' node enviar.mjs            (normal)
//      ... node enviar.mjs --teste                         (manda um aviso de teste para todos os aparelhos)
//      ... node enviar.mjs --simular "2026-12-07 08:01"    (mostra o que mandaria nesse horário, sem enviar)
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { sincronizar } from './google.mjs';
import { escutar } from './escutar.mjs';

const CASA = 'diego-eliane-2025-x7k9';
const SITE = 'https://diegodebastiani87-beep.github.io/nossa-rotina/v2/';
const FUSO = 'America/Sao_Paulo';
const HORA_RESUMO = '08:00', LIMITE_RESUMO = '12:00'; // se o robô atrasar, ainda manda até o meio-dia

const ESCUTAR = Number(process.env.ESCUTAR) || 0, INICIO = Date.now();

const args = process.argv.slice(2);
const TESTE = args.includes('--teste');
const iSim = args.indexOf('--simular');
const SIMULAR = iSim >= 0 ? args[iSim + 1] : null;

// ---------- datas no fuso de Brasília ----------
function agoraLocal() {
  if (SIMULAR) { const [d, h] = SIMULAR.split(' '); return { dia: d, hora: h, ms: Date.parse(`${d}T${h}:00-03:00`) }; }
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: FUSO, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date()).map(x => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}`, ms: Date.now() };
}
const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diaSemana = iso => new Date(iso + 'T12:00:00Z').getUTCDay(); // 0 = domingo
const msDe = (dia, hora) => Date.parse(`${dia}T${hora}:00-03:00`); // Brasília sem horário de verão
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const ddmm = iso => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
const linha = c => `${c.hora || 'dia todo'} · ${c.titulo} (${c.interessado}${c.so ? ', só você' : c.acompanha === 'Ambos' ? ', os dois' : ', ' + c.acompanha})`;
const ordenar = (a, b) => (a.data + (a.hora || '00:00')).localeCompare(b.data + (b.hora || '00:00'));

// ---------- Firebase ----------
const conta = process.env.CONTA_SERVICO;
if (!conta) { console.error('Falta o segredo CONTA_SERVICO (chave da conta de serviço do Firebase).'); process.exit(1); }
initializeApp({ credential: cert(JSON.parse(conta)) });
const db = getFirestore();
const casa = db.collection('casas').doc(CASA);

async function aparelhos(filtro = () => true) {
  const s = await casa.collection('dispositivos').get();
  return s.docs.map(d => ({ id: d.id, ...d.data() })).filter(filtro);
}

async function enviar(lista, msg) {
  if (!lista.length) { console.log('  (nenhum aparelho registrado)'); return 0; }
  if (SIMULAR) { console.log(`  → ${lista.map(a => a.pessoa).join(', ')}: ${msg.titulo} | ${msg.corpo.replace(/\n/g, ' / ')}`); return lista.length; }
  const r = await getMessaging().sendEach(lista.map(a => ({
    token: a.token,
    data: { titulo: msg.titulo, corpo: msg.corpo, url: SITE + msg.rota, tag: msg.tag },
    webpush: { headers: { Urgency: 'high', TTL: String(msg.ttl ?? 4 * 3600) } }
  })));
  let ok = 0;
  const falhas = [];
  await Promise.all(r.responses.map(async (x, i) => {
    if (x.success) { ok++; return; }
    const cod = x.error?.code ?? '';
    falhas.push({ pessoa: lista[i].pessoa, aparelho: lista[i].id, cod, msg: String(x.error?.message ?? '').slice(0, 300) });
    console.log(`  falhou para ${lista[i].pessoa}: ${cod}`);
    // aparelho desinstalado / registro vencido: remove para não tentar de novo
    if (cod.includes('registration-token-not-registered') || cod.includes('invalid-registration-token') || cod.includes('invalid-argument'))
      await casa.collection('dispositivos').doc(lista[i].id).delete();
  }));
  console.log(`  enviado para ${ok}/${lista.length} aparelho(s)`);
  // diagnóstico (o log do GitHub é privado): último resultado fica no banco
  await casa.collection('envios').doc('ultimo-resultado').set({ em: new Date().toISOString(), titulo: msg.titulo, ok, total: lista.length, falhas });
  return ok;
}

/** Marca o envio de forma atômica; devolve false se já tinha sido feito (evita duplicar se dois robôs rodarem juntos). */
async function marcar(chave) {
  if (SIMULAR) return true;
  try { await casa.collection('envios').doc(chave).create({ em: new Date().toISOString() }); return true; }
  catch (e) { if (String(e.code) === '6' || /already exists/i.test(e.message)) return false; throw e; }
}

// ---------- principal ----------
const agora = agoraLocal();
console.log(`Agora em Brasília: ${agora.dia} ${agora.hora}${SIMULAR ? ' (simulação)' : ''}`);

if (TESTE) {
  await enviar(await aparelhos(), { titulo: 'Teste do Lar em Dia', corpo: 'Se você está vendo isto, os avisos da agenda estão funcionando.', rota: `#agenda?resumo=dia&d=${agora.dia}`, tag: 'teste' });
  process.exit(0);
}

// Google Agenda (precisa de GOOGLE_ID, que é público, e do segredo GOOGLE_SEGREDO); se falhar, os avisos abaixo seguem normalmente
let avisadoNoGoogle = () => false, prontidao = null;
async function aoGoogle() {
  const n = agoraLocal();
  try {
    return await sincronizar({ casa, cliente: { id: process.env.GOOGLE_ID.trim(), segredo: process.env.GOOGLE_SEGREDO.trim() }, membros: (await casa.get()).data()?.membros ?? {},
      emailDaConta: async uid => (await getAuth().getUser(uid)).email ?? '', hoje: n.dia, agora: n.ms, site: SITE });
  } catch (e) { console.log(`Google Agenda: ${e.message}`); return () => false; }
}
if (process.env.GOOGLE_ID && process.env.GOOGLE_SEGREDO && !SIMULAR) {
  if (ESCUTAR && agora.hora >= '06:00' && agora.hora < '23:00') try {
    const emails = Object.keys((await casa.get()).data()?.membros ?? {});
    const uids = (await Promise.all(emails.map(e => getAuth().getUserByEmail(e).then(u => u.uid, () => '')))).filter(Boolean);
    prontidao = escutar({ casa, uids, hoje: agora.dia });
  } catch (e) { console.log(`Prontidão: ${e.message}`); }
  avisadoNoGoogle = await aoGoogle();
}

const fimSemana = somaDias(agora.dia, 7);
const ler = async (col, so) => (await col.where('data', '>=', agora.dia).where('data', '<=', fimSemana).get())
  .docs.map(d => ({ ...d.data(), id: d.id, ref: d.ref, ...(so ? { so: d.data().criadoPor || 'ninguém' } : {}) })).filter(c => c.status === 'ativo');
const pessoas = await casa.collection('pessoas').listDocuments();
const comps = (await Promise.all([ler(casa.collection('compromissos'), false), ...pessoas.map(p => ler(p.collection('compromissos'), true))])).flat().sort(ordenar);
/** O que esta pessoa pode ver: os da casa e os particulares dela. */
const visiveis = pessoa => comps.filter(c => !c.so || c.so === pessoa);

/** Texto do resumo com os compromissos dados; null se não há nada marcado. */
function resumo(lista, segunda, chave) {
  const hoje = lista.filter(c => c.data === agora.dia);
  let msg = null;
  if (segunda) {
    const semana = lista.filter(c => c.data <= somaDias(agora.dia, 6));
    const linhas = semana.slice(0, 6).map(c => (c.data === agora.dia ? '★ hoje ' : `${DIAS[diaSemana(c.data)]} ${ddmm(c.data)} `) + linha(c));
    if (semana.length) msg = {
      titulo: `Bom dia! Semana com ${semana.length} compromisso${semana.length > 1 ? 's' : ''}`,
      corpo: linhas.join('\n') + (semana.length > 6 ? `\n+ ${semana.length - 6}` : '') + (hoje.length ? '' : '\nHoje está livre.'),
      rota: `#agenda?resumo=semana&d=${agora.dia}`, tag: chave
    };
  } else {
    if (hoje.length) msg = {
      titulo: `Bom dia! Hoje: ${hoje.length} compromisso${hoje.length > 1 ? 's' : ''}`,
      corpo: hoje.slice(0, 5).map(linha).join('\n'),
      rota: `#agenda?resumo=dia&d=${agora.dia}`, tag: chave
    };
  }
  return msg;
}

// 1) resumo (semana na segunda, dia nos outros dias)
if (agora.hora >= HORA_RESUMO && agora.hora < LIMITE_RESUMO) {
  const segunda = diaSemana(agora.dia) === 1;
  const chave = (segunda ? 'semana-' : 'dia-') + agora.dia;
  if (await marcar(chave)) {
    const todos = await aparelhos();
    const msgs = [...new Set(todos.map(a => a.pessoa))].map(p => ({ p, msg: resumo(visiveis(p), segunda, chave) }));
    // sem nada particular, é o mesmo texto para os dois: um envio só
    const iguais = new Set(msgs.map(m => JSON.stringify(m.msg))).size <= 1;
    console.log(`Resumo ${chave}:${msgs.some(m => m.msg) ? '' : ' nada marcado, não envia'}`);
    for (const { p, msg } of iguais ? msgs.slice(0, 1) : msgs) if (msg) await enviar(iguais ? todos : todos.filter(a => a.pessoa === p), msg);
  }
}

// 2) lembretes 30 min antes (janela de 35 min para cobrir atraso do robô)
for (const c of comps) {
  if (!c.hora) continue;
  const falta = (msDe(c.data, c.hora) - agora.ms) / 60000;
  const alvo = `${c.data} ${c.hora}`;
  if (falta <= 0 || falta > 35 || c.lembrete === alvo) continue;
  console.log(`Lembrete (${alvo}, faltam ${Math.round(falta)} min)`); // quem tem o lembrete no Google não recebe este
  const lista = await aparelhos(a => (c.so ? a.pessoa === c.so : c.acompanha === 'Ambos' || a.pessoa === c.acompanha) && !avisadoNoGoogle(a.pessoa, 'a:' + c.id, alvo));
  if (lista.length) await enviar(lista, {
    titulo: `Em ${Math.max(1, Math.round(falta))} min: ${c.titulo}`,
    corpo: `${c.hora} · para ${c.interessado}${c.local ? ' · ' + c.local : ''}${!c.so && c.acompanha === 'Ambos' ? ' · os dois' : ''}`,
    rota: `#agenda?ver=${c.id}`, tag: 'lembrete-' + c.id, ttl: 3600
  });
  if (!SIMULAR) await c.ref.update({ lembrete: alvo });
}
console.log('Pronto.');

// 3) de prontidão até a próxima execução
if (prontidao) await prontidao.atender(INICIO + ESCUTAR * 1000, aoGoogle);
process.exit(0);
