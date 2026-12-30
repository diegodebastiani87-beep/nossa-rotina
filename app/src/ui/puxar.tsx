import { useEffect, useRef, useState } from 'react';
import { atualizarAgora, emUso } from '../atualizar';
import { useToast } from './base';
import { Icone } from './icones';

const SOLTAR = 64, MAX = 96;

/** A partir daqui dá para puxar? Só no topo da página, sem nada aberto ou sendo preenchido, e fora do que já tem arraste próprio. */
function podePuxar(alvo: EventTarget | null) {
  if (window.scrollY > 0 || emUso() || !(alvo instanceof Element) || alvo.closest('.mk-al')) return false;
  for (let e: Element | null = alvo; e && e !== document.documentElement; e = e.parentElement) if (e !== document.body && e.scrollTop > 0) return false;
  return true;
}

/** Puxar a tela para baixo busca a versão nova e recarrega. O app instalado nem sempre tem esse gesto do navegador, então ele é do app
    (o do navegador fica desligado em visual.css, para não acontecerem os dois). */
export function Puxar() {
  const [d, setD] = useState(0);
  const [indo, setIndo] = useState(false);
  const toast = useToast();
  const avisar = useRef(toast); avisar.current = toast;

  useEffect(() => {
    let ini: { x: number; y: number } | null = null, puxando = false, dist = 0, ocupado = false;
    const largar = () => { ini = null; puxando = false; dist = 0; };
    const comeca = (e: TouchEvent) => {
      largar();
      if (!ocupado && e.touches.length === 1 && podePuxar(e.target)) ini = { x: e.touches[0].clientX, y: e.touches[0].clientY };
      else if (!ocupado) setD(0);
    };
    const move = (e: TouchEvent) => {
      if (!ini) return;
      if (e.touches.length > 1) { largar(); setD(0); return; }
      const dx = e.touches[0].clientX - ini.x, dy = e.touches[0].clientY - ini.y;
      if (!puxando) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (dy <= Math.abs(dx)) { ini = null; return; } // rolando para baixo ou deslizando de lado
        puxando = true;
      }
      if (e.cancelable) e.preventDefault();
      dist = Math.max(0, Math.min(MAX, dy * 0.5));
      setD(dist);
    };
    const solta = () => {
      const vai = puxando && dist >= SOLTAR;
      largar();
      if (ocupado) return;
      if (!vai) { setD(0); return; }
      ocupado = true; setIndo(true); setD(SOLTAR);
      void atualizarAgora().then(ok => {
        if (ok) return; // recarregando: o sinal fica na tela até a página nova entrar
        ocupado = false; setIndo(false); setD(0);
        avisar.current('Não deu para atualizar agora. Confira a internet.');
      });
    };
    const cancela = () => { largar(); if (!ocupado) setD(0); };
    window.addEventListener('touchstart', comeca, { passive: true });
    window.addEventListener('touchmove', move, { passive: false });
    window.addEventListener('touchend', solta);
    window.addEventListener('touchcancel', cancela);
    return () => { window.removeEventListener('touchstart', comeca); window.removeEventListener('touchmove', move); window.removeEventListener('touchend', solta); window.removeEventListener('touchcancel', cancela); };
  }, []);

  return (
    <div className={'puxar' + (indo ? ' indo' : '') + (d >= SOLTAR ? ' pronto' : '') + (d > 0 && !indo ? ' mexendo' : '')} role="status" aria-label={indo ? 'Atualizando' : undefined}
      style={{ transform: `translate(-50%, ${d - 48}px)`, opacity: Math.min(1, d / 40) }}>
      <span style={indo ? undefined : { transform: `rotate(${d * 3}deg)` }}><Icone nome="sync" tam={20} traco={2} /></span>
    </div>
  );
}
