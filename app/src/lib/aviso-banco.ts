// Dados que o APK manda quando a pessoa toca no aviso "Lançar R$ X?" (lidos da notificação do banco).
// Vêm no endereço: #lancar?v=58.38&l=RESTAURANTE&b=inter&c=Inter&f=4159&t=credito&d=2026-11-27
import type { Cartao, FormaPagamento } from '../types';
import { bancoDoNome } from '../ui/icones';

export interface DadosBanco { id: string; valor: number; local: string; banco: string; dica: string; final: string; debito: boolean; data: string; /** compra da lista de mercado paga sem cartão: não veio do banco, e o valor pode ainda ser 0 */ pag?: FormaPagamento }

export function lerDadosBanco(hash: string): DadosBanco | null {
  const i = hash.indexOf('?');
  if (!hash.replace(/^#/, '').startsWith('lancar') || i < 0) return null;
  const q = new URLSearchParams(hash.slice(i + 1));
  const valor = Number(q.get('v'));
  if (!(valor > 0)) return null;
  const d = q.get('d') ?? '';
  return {
    id: q.get('i') || `${valor}-${d}-${(q.get('l') ?? '').trim()}`, // sem id: aplicativo anterior ao "Para lançar"
    valor, local: (q.get('l') ?? '').trim(), banco: q.get('b') ?? '', dica: q.get('c') ?? '', final: (q.get('f') ?? '').replace(/\D/g, ''),
    debito: q.get('t') === 'debito', data: /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : ''
  };
}

/** "RESTAURANTE NO PONTO" → "Restaurante No Ponto" (só quando vem tudo em maiúsculas). */
export function nomeBonito(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s.toLocaleLowerCase('pt-BR').replace(/(^|[\s/-])(\p{L})/gu, (_, a: string, b: string) => a + b.toLocaleUpperCase('pt-BR'));
}

/** Chave do nome que chega no aviso: "ZP *SANTOS" e "Zp*Santos" viram "zpsantos" (o mesmo lugar). */
export function chaveApelido(local: string): string {
  return local.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 80);
}

/** "Shopee*SHOPEE*Boracomp" → "shopeeshopee": a loja sem o vendedor do fim (só com 3 ou mais partes, para "ZP*Santos" não virar só "zp"). */
function chaveLoja(local: string): string {
  const partes = local.split('*').map(p => p.trim()).filter(Boolean);
  if (partes.length < 3) return '';
  const k = chaveApelido(partes.slice(0, -1).join(' '));
  return k.length >= 5 ? k : '';
}

/** Nome lembrado para o local do aviso: o mesmo nome exato, ou a mesma loja com outro vendedor. */
export function acharApelido<T extends { nome: string; original: string }>(apelidos: Record<string, T>, local: string): T | undefined {
  const exato = apelidos[chaveApelido(local)];
  if (exato) return exato;
  const loja = chaveLoja(local);
  return loja ? Object.values(apelidos).find(a => chaveLoja(a.original) === loja) : undefined;
}

/** Escolhe o cartão cadastrado que combina com o aviso (final do cartão, banco, nome citado; empate → o de quem está usando). */
export function cartaoDoAviso(cartoes: Cartao[], d: DadosBanco, quem: string): Cartao | undefined {
  const bancoDe = (c: Cartao) => c.banco || bancoDoNome(c.nome)?.id || '';
  const alvo = d.banco || bancoDoNome(d.dica)?.id || '';
  let lista = d.final ? cartoes.filter(c => c.nome.includes(d.final)) : [];
  if (!lista.length && alvo) lista = cartoes.filter(c => bancoDe(c) === alvo);
  if (!lista.length) return undefined;
  return lista.find(c => c.nome.toLowerCase().includes(quem.toLowerCase())) ?? lista[0];
}

/** Aberto pelo aviso do banco ou pelo widget: depois de salvar, o app fecha e volta para onde a pessoa estava. */
export function pedeFechar(hash: string): boolean {
  const i = hash.indexOf('?');
  if (!hash.replace(/^#/, '').startsWith('lancar') || i < 0) return false;
  const q = new URLSearchParams(hash.slice(i + 1));
  return q.get('fechar') === '1' || q.has('v');
}

/** Veio do aviso do banco ou do widget: o app vai para o fundo e volta para onde a pessoa estava (se o Android não deixar, fica no Início). */
export function fecharApp(msg: string) {
  const voltar = location.href.split('#')[0] + '#inicio';
  location.hash = 'inicio';
  setTimeout(() => { location.href = enderecoFechar(msg, voltar); }, 60);
}

/** Pede ao app Android para ir para o fundo (FecharApp.java); se não houver app, volta ao Início. */
export function enderecoFechar(msg: string, voltar: string): string {
  return 'intent://fechar?m=' + encodeURIComponent(msg) + '#Intent;scheme=laremdia;package=br.laremdia.app;S.browser_fallback_url=' + encodeURIComponent(voltar) + ';end';
}
