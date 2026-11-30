import { describe, expect, it } from 'vitest';
import { juntarNomes, paraQuem, agruparPorDia, inicioSemana, mensagemDoDia, recebeLembrete, rotuloDia, selo, tipoRemarcacao, type Compromisso } from './agenda';

const base: Compromisso = { id: 'x', titulo: 'Pediatra', data: '2026-12-03', hora: '14:00', interessado: 'Maria', acompanha: 'Diego', status: 'ativo', criadoPor: 'Eliane', criadoEm: '2026-11-01T10:00:00Z' };

describe('agenda', () => {
  it('antes da data original é adiantado; depois é remarcado', () => {
    expect(tipoRemarcacao('2026-12-03 14:00', '2026-12-01 09:00')).toBe('adiantado');
    expect(tipoRemarcacao('2026-12-03 14:00', '2026-12-03 16:00')).toBe('remarcado');
  });
  it('etiqueta: novo nos 3 primeiros dias; remarcado mostra a data original', () => {
    const agora = Date.parse('2026-11-02T10:00:00Z');
    expect(selo(base, agora)).toEqual({ tipo: 'novo' });
    expect(selo(base, Date.parse('2026-11-20T10:00:00Z'))).toBeNull();
    const r = { ...base, historico: [{ de: '2026-12-05 10:00', para: '2026-12-03 14:00', tipo: 'adiantado' as const, por: 'Eliane', em: '' }] };
    expect(selo(r, agora)).toEqual({ tipo: 'adiantado', de: '2026-12-05 10:00' });
  });
  it('semana começa na segunda', () => {
    expect(inicioSemana('2026-12-03')).toBe('2026-11-30'); // quinta → segunda
    expect(inicioSemana('2026-12-06')).toBe('2026-11-30'); // domingo
    expect(inicioSemana('2026-11-30')).toBe('2026-11-30');
  });
  it('rótulos de dia', () => {
    expect(rotuloDia('2026-11-30', '2026-11-30')).toBe('Hoje');
    expect(rotuloDia('2026-12-01', '2026-11-30')).toBe('Amanhã');
    expect(rotuloDia('2026-12-04', '2026-11-30')).toBe('Sexta, 4 dez');
  });
  it('agrupa por dia em ordem de horário (dia todo primeiro)', () => {
    const g = agruparPorDia([{ ...base, id: 'b', hora: '18:00' }, { ...base, id: 'a', hora: '' }, { ...base, id: 'c', data: '2026-12-01' }]);
    expect(g.map(([d, cs]) => d + ':' + cs.map(c => c.id).join(''))).toEqual(['2026-12-01:c', '2026-12-03:ab']);
  });
  it('mensagem do dia é a mesma para o mesmo dia e muda entre dias', () => {
    expect(mensagemDoDia('2026-12-01')).toBe(mensagemDoDia('2026-12-01'));
    expect(mensagemDoDia('2026-12-01')).not.toBe(mensagemDoDia('2026-12-02'));
  });
  it('lembrete vai para quem acompanha', () => {
    expect(recebeLembrete({ acompanha: 'Diego' }, 'Diego')).toBe(true);
    expect(recebeLembrete({ acompanha: 'Diego' }, 'Eliane')).toBe(false);
    expect(recebeLembrete({ acompanha: 'Ambos' }, 'Eliane')).toBe(true);
  });
  it('várias pessoas por compromisso', () => {
    expect(juntarNomes(['Maria Fernanda'])).toBe('Maria Fernanda');
    expect(juntarNomes(['Maria Fernanda', 'João Guilherme'])).toBe('Maria Fernanda e João Guilherme');
    expect(juntarNomes(['Diego', 'Maria Fernanda', 'João Guilherme'])).toBe('Diego, Maria Fernanda e João Guilherme');
    expect(paraQuem({ interessado: 'Maria' })).toEqual(['Maria']);
    expect(paraQuem({ interessado: 'A e B', interessados: ['A', 'B'] })).toEqual(['A', 'B']);
  });
});
