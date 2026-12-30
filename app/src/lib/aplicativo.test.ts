import { expect, test, vi } from 'vitest';
import { enderecoWidget, ligarWidgetSozinho, precisaInstalar } from './aplicativo';
test('pede para instalar só dentro do aplicativo e só se a versão for antiga', () => {
  expect(precisaInstalar(0, true, null)).toBe(false);
  expect(precisaInstalar(7, false, null)).toBe(false);
  expect(precisaInstalar(7, true, null)).toBe(true);
  expect(precisaInstalar(7, true, 6)).toBe(true);
  expect(precisaInstalar(7, true, 7)).toBe(false);
  expect(precisaInstalar(7, true, 8)).toBe(false);
});
test('widget se liga sozinho no primeiro toque, uma vez só e só quando o aplicativo pediu', () => {
  const guardado = new Map<string, string>(), alvo = new EventTarget(), abrir = vi.fn();
  vi.stubGlobal('window', alvo);
  vi.stubGlobal('sessionStorage', { getItem: (k: string) => guardado.get(k) ?? null, removeItem: (k: string) => guardado.delete(k) });
  const toque = () => alvo.dispatchEvent(new Event('click'));
  let login: string | undefined;
  ligarWidgetSozinho(() => login, 'Diego', abrir); login = 'a/b+c'; toque();
  expect(abrir).not.toHaveBeenCalled();
  guardado.set('lar-em-dia:ligar-widget', '1'); login = undefined;
  ligarWidgetSozinho(() => login, 'Diego', abrir); toque();
  expect(abrir).not.toHaveBeenCalled(); // login ainda carregando: espera o próximo toque
  login = 'a/b+c'; toque(); toque();
  expect(abrir).toHaveBeenCalledTimes(1);
  expect(abrir).toHaveBeenCalledWith(enderecoWidget('a/b+c', 'Diego'));
  expect(enderecoWidget('a/b+c', 'Diego')).toContain('package=br.laremdia.app;S.t=a%2Fb%2Bc;S.q=Diego;end');
  vi.unstubAllGlobals();
});
