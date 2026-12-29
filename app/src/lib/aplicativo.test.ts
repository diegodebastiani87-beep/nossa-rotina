import { expect, test } from 'vitest';
import { precisaInstalar } from './aplicativo';
test('pede para instalar só dentro do aplicativo e só se a versão for antiga', () => {
  expect(precisaInstalar(0, true, null)).toBe(false);
  expect(precisaInstalar(7, false, null)).toBe(false);
  expect(precisaInstalar(7, true, null)).toBe(true);
  expect(precisaInstalar(7, true, 6)).toBe(true);
  expect(precisaInstalar(7, true, 7)).toBe(false);
  expect(precisaInstalar(7, true, 8)).toBe(false);
});
