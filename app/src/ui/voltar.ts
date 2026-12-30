import { useEffect, useRef } from 'react';

// O voltar do celular fecha a janela aberta, em vez de trocar a tela de baixo.
// Cada janela aberta ocupa um passo no histórico ({ janela: n }, com o mesmo endereço). Voltar gasta o passo e fecha a de cima;
// fechar pelo próprio app devolve o passo. O acerto espera um instante, para uma janela dar lugar a outra sem mexer no histórico.
const abertas: { fechar: () => void }[] = [];
let nosso = false, t: ReturnType<typeof setTimeout> | undefined, ligado = false;
const passo = () => Number((history.state as { janela?: number } | null)?.janela) || 0;

function acertar() {
  if (nosso) return; // o voltar que nós pedimos ainda não chegou; ele chama o acerto de novo
  const p = passo(), n = abertas.length;
  if (p > n) { nosso = true; history.go(n - p); }
  else for (let k = p + 1; k <= n; k++) history.pushState({ janela: k }, '');
}
const depois = () => { clearTimeout(t); t = setTimeout(acertar, 30); };
function aoVoltar() {
  if (nosso) nosso = false;
  else for (const j of abertas.slice(passo()).reverse()) j.fechar();
  depois(); // se a janela não quis fechar, ganha o passo de volta
}

export function useVoltarFecha(fechar: () => void) {
  const f = useRef(fechar); f.current = fechar;
  useEffect(() => {
    if (!ligado) {
      ligado = true; window.addEventListener('popstate', aoVoltar);
      if (passo()) history.replaceState(null, ''); // a página recarregou com uma janela aberta
    }
    const j = { fechar: () => f.current() };
    abertas.push(j); depois();
    return () => { abertas.splice(abertas.indexOf(j), 1); depois(); };
  }, []);
}
