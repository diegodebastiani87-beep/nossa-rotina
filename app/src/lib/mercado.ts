import { ehReembolso, type Categoria, type Gasto } from '../types';
// Lista de mercado: regras puras (sem banco nem tela). A lista mora no documento da casa, campo "mercado",
// para o widget do Android ler tudo num pedido só; "mercadoUsos" conta o que já foi comprado, para as sugestões.
import type { Pessoa } from '../types';

export interface ItemMercado { id: string; n: string; q: number | null; un: string; obs: string; por: Pessoa; ed?: Pessoa; ok: boolean; ord: number }
export type Usos = Record<string, { n: string; c: number }>;
export const UNIDADES_MERCADO: [string, string][] = [['', 'unidade'], ['kg', 'kg'], ['g', 'g'], ['L', 'litro'], ['ml', 'ml'], ['cx', 'caixa'], ['pct', 'pacote'], ['dz', 'dúzia']];

const sem = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim().replace(/\s+/g, ' ');
/** Chave do produto: sem acento e no singular (ovo = Ovos, limões = Limão). */
export const chaveProduto = (s: string) => sem(s).split(' ').map(w => w.replace(/oes$/, 'ao').replace(/ns$/, 'm').replace(/([aeiou])s$/, '$1')).join(' ');
/** Nome do campo em mercadoUsos (só letras, números e _). */
export const campoUso = (n: string) => chaveProduto(n).replace(/[^a-z0-9]+/g, '_');

export const CATALOGO = [
  'Abacate,Abacaxi,Abobrinha,Abóbora,Alface,Alho,Banana,Batata,Batata-doce,Berinjela,Beterraba,Brócolis,Cebola,Cebolinha,Cenoura,Chuchu,Couve,Couve-flor,Gengibre,Goiaba,Kiwi,Laranja,Limão,Maçã,Mamão,Manga,Maracujá,Melancia,Melão,Mandioca,Morango,Ovos,Pepino,Pera,Pêssego,Pimentão,Repolho,Rúcula,Salsinha,Tangerina,Tomate,Tomate cereja,Uva,Vagem',
  'Bisnaguinha,Bolo pronto,Cuca,Pão de forma,Pão de hambúrguer,Pão francês,Pão integral,Pão de alho,Torrada',
  'Bacon,Bife,Carne moída,Carne para churrasco,Costela,Coxa e sobrecoxa,Filé de peixe,Frango inteiro,Linguiça,Peito de frango,Picanha,Salsicha',
  'Creme de leite,Iogurte,Leite,Leite condensado,Leite sem lactose,Manteiga,Margarina,Mortadela,Nata,Presunto,Queijo colonial,Queijo mussarela,Queijo ralado,Requeijão,Salame',
  'Achocolatado,Açúcar,Amendoim,Arroz,Aveia,Azeite,Azeitona,Atum,Biscoito,Bolacha recheada,Bolacha salgada,Café,Caldo de galinha,Canela,Chá,Chocolate,Coco ralado,Erva-mate,Ervilha,Extrato de tomate,Farinha de mandioca,Farinha de milho,Farinha de trigo,Feijão,Fermento,Gelatina,Geleia,Granola,Ketchup,Lentilha,Macarrão,Maionese,Massa de lasanha,Mel,Milho verde,Molho de tomate,Mostarda,Óleo,Orégano,Pimenta,Pipoca,Polvilho,Sal,Salgadinho,Sardinha,Vinagre',
  'Batata frita congelada,Hambúrguer,Lasanha congelada,Nuggets,Pão de queijo,Pizza,Polpa de fruta,Sorvete',
  'Água com gás,Água mineral,Água de coco,Cerveja,Energético,Refrigerante,Suco,Vinho',
  'Água sanitária,Álcool,Amaciante,Desinfetante,Detergente,Esponja,Inseticida,Lã de aço,Limpador multiuso,Limpa-vidros,Pano de chão,Sabão em pó,Sabão líquido,Saco de lixo,Tira-manchas',
  'Absorvente,Algodão,Condicionador,Cotonete,Creme dental,Desodorante,Escova de dente,Fio dental,Fralda,Lenço umedecido,Papel higiênico,Protetor solar,Sabonete,Shampoo',
  'Areia para gato,Carvão,Filtro de café,Fósforo,Guardanapo,Lâmpada,Papel alumínio,Papel-toalha,Pilha,Plástico-filme,Ração,Vela'
].flatMap(l => l.split(','));
const BASICOS = ['Leite', 'Pão francês', 'Banana', 'Ovos', 'Café', 'Arroz', 'Tomate', 'Papel higiênico', 'Queijo mussarela', 'Detergente'];

/** O que veio do banco, em ordem. Item pela metade (apagado por um enquanto o outro marcava) fica de fora. */
export function lerMercado(d: unknown): ItemMercado[] {
  return Object.entries((d ?? {}) as Record<string, Partial<ItemMercado>>)
    .filter(([, i]) => typeof i?.n === 'string' && i.n)
    .map(([id, i]) => ({ id, n: i.n!, q: typeof i.q === 'number' && i.q > 0 ? i.q : null, un: i.un ?? '', obs: i.obs ?? '', por: i.por ?? 'Diego', ...(i.ed ? { ed: i.ed } : {}), ok: !!i.ok, ord: i.ord ?? 0 }))
    .sort((a, b) => a.ord - b.ord || a.id.localeCompare(b.id));
}

/** Quem adicionou ou, se alguém mudou quantidade, nome ou observação depois, quem editou por último. Marcar e trocar a ordem não contam. */
export const quemMexeu = (i: Pick<ItemMercado, 'por' | 'ed'>) => i.ed ?? i.por;
export const txtQuem = (i: Pick<ItemMercado, 'por' | 'ed'>) => `${i.por} adicionou${i.ed ? (i.ed === i.por ? ' e editou' : ` · ${i.ed} editou`) : ''}`;

export const txtQtd = (i: Pick<ItemMercado, 'q' | 'un'>) => (i.q ? i.q.toLocaleString('pt-BR') + ' ' + (i.un || 'un') : '');
export const plural = (n: number) => (n === 1 ? '1 item' : n + ' itens');
/** De quanto em quanto o − e o + mudam. */
export const passo = (un: string) => (un === 'g' || un === 'ml' ? 50 : 1);
export function somarQtd({ q, un }: Pick<ItemMercado, 'q' | 'un'>, sinal: 1 | -1): Pick<ItemMercado, 'q' | 'un'> {
  if (!q) return sinal > 0 ? { q: 2, un } : { q: null, un: '' };
  const n = q + sinal * passo(un);
  return n <= 0 || (n === 1 && !un && sinal < 0) ? { q: null, un: '' } : { q: n, un };
}

/** "2 leite", "leite 2", "arroz 5kg", "1,5 kg de carne" → nome e quantidade. */
export function lerTexto(texto: string): { n: string; q: number | null; un: string } {
  const t = texto.trim().replace(/\s+/g, ' ');
  const u = '(kg|g|l|lt|litros?|ml|un|cx|caixas?|pct|pacotes?|dz|d[uú]zias?)', num = '(\\d+(?:[.,]\\d+)?)';
  let q: string, un: string | undefined, n: string;
  const antes = t.match(new RegExp(`^${num} ?(?:${u} )?(?:de )?(.+)$`, 'i'));
  const depois = t.match(new RegExp(`^(.+?) ${num} ?${u}?$`, 'i'));
  if (antes && /[a-zà-ú]/i.test(antes[3])) [, q, un, n] = antes;
  else if (depois) [, n, q, un] = depois;
  else return { n: t, q: null, un: '' };
  const x = (un ?? '').toLowerCase(), v = parseFloat(q.replace(',', '.'));
  return { n, q: v > 0 ? v : null, un: /^l/.test(x) ? 'L' : /^c/.test(x) ? 'cx' : /^p/.test(x) ? 'pct' : /^d/.test(x) ? 'dz' : x === 'un' ? '' : x };
}

/** Todos os nomes conhecidos: o que a casa já comprou vale mais que o catálogo. */
function conhecidos(usos: Usos) {
  const m = new Map<string, { n: string; c: number }>();
  for (const n of CATALOGO) m.set(chaveProduto(n), { n, c: 0 });
  for (const u of Object.values(usos)) if (u?.n) { const k = chaveProduto(u.n); m.set(k, { n: m.get(k)?.n ?? u.n, c: u.c }); }
  return m;
}
/** Nome como aparece na lista: o já conhecido ou o digitado, com a primeira letra maiúscula. */
export const nomeProduto = (n: string, usos: Usos) => conhecidos(usos).get(chaveProduto(n))?.n ?? n.trim()[0].toUpperCase() + n.trim().slice(1);

export function sugerir(texto: string, usos: Usos, max = 5): string[] {
  const b = sem(texto), k = chaveProduto(texto);
  if (!b) return [];
  const nota = (ch: string, n: string) => { const s = sem(n); return ch === k ? 0 : s.startsWith(b) || ch.startsWith(k) ? 1 : (' ' + s.replace(/-/g, ' ')).includes(' ' + b) ? 2 : b.length > 2 && s.includes(b) ? 3 : 9; };
  return [...conhecidos(usos)].map(([ch, p]) => ({ ...p, nota: nota(ch, p.n) })).filter(p => p.nota < 9)
    .sort((a, z) => a.nota - z.nota || z.c - a.c || a.n.localeCompare(z.n)).slice(0, max).map(p => p.n);
}
/** Atalhos com o campo vazio: o que a casa mais compra; sem histórico ainda, alguns básicos. */
export function costumam(usos: Usos, itens: ItemMercado[], max = 7): { daCasa: boolean; nomes: string[] } {
  const tem = new Set(itens.map(i => chaveProduto(i.n))), l = Object.values(usos).filter(u => u?.n).sort((a, b) => b.c - a.c).map(u => u.n);
  const daCasa = l.length >= 5;
  return { daCasa, nomes: (daCasa ? l : BASICOS).filter(n => !tem.has(chaveProduto(n))).slice(0, max) };
}
export const acharItem = (itens: ItemMercado[], n: string) => itens.find(i => chaveProduto(i.n) === chaveProduto(n));

/** Categoria em que a compra do mercado é lançada: a que tem "Supermercado"; sem ela, a de alimentação. */
export function categoriaMercado(cats: Categoria[]): { nome: string; sub: string } | undefined {
  const c = cats.find(x => x.subs.includes('Supermercado')) ?? cats.find(x => /^alimenta/i.test(x.nome));
  return c && { nome: c.nome, sub: c.subs.includes('Supermercado') ? 'Supermercado' : '' };
}
/** Compras de mercado já lançadas, da mais nova para a mais antiga. */
export const comprasMercado = (gastos: Gasto[], cat?: { nome: string; sub: string }) =>
  !cat ? [] : gastos.filter(g => !ehReembolso(g) && g.categoria === cat.nome && (g.subcategoria ?? '') === cat.sub).sort((a, b) => b.data.localeCompare(a.data));
