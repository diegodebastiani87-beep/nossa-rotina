import { describe, expect, it } from 'vitest';
import { acharApelido, chaveApelido } from './aviso-banco';

describe('acharApelido', () => {
  const ap = {
    zpsantos: { nome: 'Santos Sistemas de Segurança', original: 'ZP*Santos' },
    shopeeshopeedvonline: { nome: 'Shopee', original: 'Shopee*SHOPEE*DVONLINE' }
  };
  it('acha pelo mesmo nome do aviso', () => {
    expect(acharApelido(ap, 'ZP *SANTOS')?.nome).toBe('Santos Sistemas de Segurança');
  });
  it('mesma loja com outro vendedor usa o nome lembrado', () => {
    expect(acharApelido(ap, 'Shopee*SHOPEE*Boracomp')?.nome).toBe('Shopee');
  });
  it('não confunde outro lugar pago pelo mesmo intermediário', () => {
    expect(acharApelido(ap, 'ZP*Padaria')).toBeUndefined();
  });
});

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
