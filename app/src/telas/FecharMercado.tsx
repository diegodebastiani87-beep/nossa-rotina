import { plural } from '../lib/mercado';
import type { FormaPagamento } from '../types';
import { Sheet } from '../ui/base';
import { Icone } from '../ui/icones';

const FORMAS: [FormaPagamento, string, string][] = [['Cartão Crédito', 'Crédito', 'cartao'], ['Cartão Débito', 'Débito', 'banco'], ['Dinheiro/PIX', 'PIX ou dinheiro', 'pix'], ['Vale Alimentação', 'Vale', 'talher']];

/** Concluir a compra: só pergunta como foi pago. Cartão: o banco avisa e o gasto entra por lá. PIX, dinheiro e vale: segue para o Novo gasto. */
export function FecharMercado({ pegos, faltou, escolher, fechar }: { pegos: number; faltou: number; escolher: (pag: FormaPagamento) => void; fechar: () => void }) {
  return (
    <Sheet onClose={fechar} titulo="Concluir compra">
      <h3>Como você pagou?</h3>
      <div className="note">{plural(pegos)} no carrinho.{faltou > 0 && ` ${faltou === 1 ? 'O que faltou continua' : `Os ${faltou} que faltaram continuam`} na lista.`}</div>
      <div className="mf-pag">{FORMAS.map(([v, t, ic]) => <button key={v} type="button" onClick={() => escolher(v)}><Icone nome={ic} tam={20} />{t}</button>)}</div>
      <div className="note">No cartão, a compra termina aqui e o gasto entra pelo aviso do banco. Nos outros, abre o lançamento.</div>
    </Sheet>
  );
}
