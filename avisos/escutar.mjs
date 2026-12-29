// Prontidão do robô: entre uma execução e outra, escuta o banco e envia ao Google assim que algo muda.
// Escuta as mesmas consultas de google.mjs. A primeira resposta de cada uma é só a situação atual, que a execução já trata.
const CAMPO = { compromissos: 'data', tarefas: 'data', cuidados: 'proxima' };
const JUNTA = 1500; // espera curta para juntar mudanças seguidas num envio só
const espera = ms => new Promise(r => setTimeout(r, ms));

/** Começa a escutar já (nada se perde durante o primeiro envio); depois, atender() envia a cada mudança até o horário dado. */
export function escutar({ casa, uids, hoje }) {
  let mudou = false, acorda = () => {};
  const avisa = () => { mudou = true; acorda(); };
  const falha = e => console.log(`Prontidão: ${e.message}`); // segue sem esta escuta; a próxima execução cobre
  const ouve = (consulta, vale) => { let primeira = true; return consulta.onSnapshot(s => { if (primeira) primeira = false; else if (vale(s)) avisa(); }, falha); };
  const paradas = [];
  for (const base of [casa, ...uids.map(u => casa.collection('pessoas').doc(u))])
    for (const [tipo, campo] of Object.entries(CAMPO)) paradas.push(ouve(base.collection(tipo).where(campo, '>=', hoje), () => true));
  // só pedido da pessoa interessa; o que o próprio robô grava aqui (ligado, erro) não
  for (const u of uids) paradas.push(ouve(casa.collection('pessoas').doc(u).collection('google').doc('conexao'), s => ['aguardando', 'desligando'].includes(s.data()?.estado)));
  return {
    async atender(ate, enviar) {
      while (Date.now() < ate) {
        if (!mudou) { let t; await Promise.race([new Promise(r => { acorda = r; }), new Promise(r => { t = setTimeout(r, ate - Date.now()); })]); clearTimeout(t); }
        if (!mudou) break;
        await espera(JUNTA);
        mudou = false;
        await enviar();
      }
      paradas.forEach(p => p());
    }
  };
}
