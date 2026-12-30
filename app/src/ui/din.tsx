import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { usePrefs } from '../data/preferencias';
import { brl } from '../lib/datas';

/** Valor em dinheiro que obedece ao olho do topo: desfocado por padrão, e um toque nele mostra só esse valor.
    Toda tela de consulta usa este componente, nunca brl() direto. Porcentagem fica fora dele, sempre visível.
    Formulários e detalhes que a pessoa abriu usam brl(). txt: outro jeito de escrever o valor ("2,5 mil"). */
export function Din({ v, txt }: { v: number; txt?: string }) {
  const { oculto, vez } = usePrefs();
  const [ver, setVer] = useState(false);
  useEffect(() => setVer(false), [oculto, vez]);
  const t = txt ?? brl(v);
  if (!oculto) return <>{t}</>;
  // o valor pode estar dentro de uma linha ou cartão que também abre algo: o toque vale só para ele
  const alternar = (e: MouseEvent | KeyboardEvent) => { e.preventDefault(); e.stopPropagation(); setVer(!ver); };
  return (
    <span className={'din-oc' + (ver ? ' visto' : '')} role="button" tabIndex={0} aria-label={ver ? t : 'Valor oculto, toque para ver'}
      onClick={alternar} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') alternar(e); }}><span>{t}</span></span>
  );
}
