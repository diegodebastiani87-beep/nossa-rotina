import { describe, expect, it } from 'vitest';
import { chaveApelido } from './aviso-banco';

describe('chaveApelido', () => {
  it('trata variações do mesmo nome do aviso como o mesmo lugar', () => {
    expect(chaveApelido('ZP*Santos')).toBe('zpsantos');
    expect(chaveApelido('ZP *SANTOS')).toBe('zpsantos');
    expect(chaveApelido('zp*santos ')).toBe('zpsantos');
  });
  it('ignora acentos e pontuação', () => {
    expect(chaveApelido('Padaria São João')).toBe(chaveApelido('PADARIA SAO JOAO'));
  });
  it('nome diferente dá chave diferente', () => {
    expect(chaveApelido('ZP*Santos')).not.toBe(chaveApelido('Santos Sistemas de Segurança'));
  });
});
