import { describe, expect, it } from 'vitest';
import type { Gasto } from '../types';
import type { Compromisso } from './agenda';
import { acharCuidado, aoRegistrar, custosDe, historicoPorData, idSeguinte, montarDia, proximaRepeticao, recalcular, somaCustos, somaPeriodo, txtIntervalo, txtQuando, type Cuidado, type Registro, type Tarefa } from './dia';

const c = { cada: 15, un: 'd' as const, ultima: '2026-12-12', base: '2026-12-12', proxima: '2026-12-27' };
const g = (id: string, valor: number, mais: Partial<Gasto> = {}) => ({ id, valor, registro: 'r1', tipoLancamento: 'gasto', grupoId: null, parcelaAtual: null, criadoEm: { seconds: Number(id.replace(/\D/g, '')) }, ...mais }) as Gasto;
const r = (id: string, data: string, revisao = false): Registro => ({ id, vis: 'casa', cuidado: 'c', data, revisao, por: 'Diego', criadoEm: '' });

describe('datas', () => {
  it('soma dias, meses e anos, com fim de mês e ano bissexto', () => {
    expect(somaPeriodo('2026-12-29', 15, 'd')).toBe('2027-01-13');
    expect(somaPeriodo('2027-01-31', 1, 'm')).toBe('2027-02-28');
    expect(somaPeriodo('2026-12-31', 6, 'm')).toBe('2027-06-30');
    expect(somaPeriodo('2028-02-29', 1, 'a')).toBe('2029-02-28');
    expect(somaPeriodo('2026-12-10', 1, 'm')).toBe('2027-01-10');
  });
  it('repetição: sempre depois de hoje, e volta ao dia original', () => {
    expect(proximaRepeticao({ data: '2027-01-03', repete: 'a' }, '2026-12-29')).toBe('2028-01-03');
    expect(proximaRepeticao({ data: '2026-10-05', repete: 'm' }, '2026-12-29')).toBe('2027-01-05');
    expect(proximaRepeticao({ data: '2026-12-29', repete: 's' }, '2026-12-29')).toBe('2027-01-05');
    expect(proximaRepeticao({ data: '2027-02-28', ancora: '2027-01-31', repete: 'm' }, '2027-02-28')).toBe('2027-03-31');
  });
  it('id da próxima é o mesmo nos dois celulares e não cresce', () => expect(idSeguinte(idSeguinte('abc', '2027-01-05'), '2027-02-05')).toBe('abc_2027-02-05'));
  it('textos', () => {
    expect([txtQuando('2026-12-29', '2026-12-29'), txtQuando('2026-12-27', '2026-12-29'), txtQuando('2027-01-03', '2026-12-29')]).toEqual(['hoje', 'há 2 dias', 'em 5 dias (03/01/2027)']);
    expect([txtIntervalo({ cada: 1, un: 'm' }), txtIntervalo({ cada: 15, un: 'd' })]).toEqual(['1 mês', '15 dias']);
  });
});

describe('cuidado', () => {
  it('registrar agenda o próximo sozinho', () => expect(aoRegistrar(c, '2026-12-29')).toMatchObject({ ultima: '2026-12-29', proxima: '2027-01-13' }));
  it('com outro intervalo', () => expect(aoRegistrar(c, '2026-12-29', 1, 'm')).toMatchObject({ cada: 1, un: 'm', proxima: '2027-01-29' }));
  it('registro antigo não mexe no próximo, nem se houve revisão depois', () => {
    expect(aoRegistrar(c, '2026-12-01')).toBeNull();
    expect(aoRegistrar({ ...c, base: '2026-12-27' }, '2026-12-20')).toBeNull();
  });
  it('excluir um registro volta ao anterior', () => {
    expect(recalcular({ ...c, ultima: '2026-12-29', base: '2026-12-29' }, [r('a', '2026-12-12'), r('b', '2026-11-27')])).toMatchObject({ ultima: '2026-12-12', proxima: '2026-12-27' });
    expect(recalcular(c, [r('a', '2026-12-12'), r('b', '2026-12-20', true)])).toMatchObject({ ultima: '2026-12-12', base: '2026-12-20', proxima: '2027-01-04' });
    expect(recalcular(c, [])).toMatchObject({ cada: 15, ultima: '', base: '', proxima: '' });
  });
});

describe('custos', () => {
  it('soma três custos do mesmo registro e ignora os outros', () => {
    const l = custosDe([g('g3', 20), g('g1', 50), g('g2', 25), g('g9', 99, { registro: 'r2' }), g('g8', 7, { registro: undefined })], 'r1');
    expect(l.map(x => x.v)).toEqual([50, 25, 20]);
    expect(somaCustos(l)).toBe(95);
  });
  it('parcelado vira uma linha pelo total; estorno desconta', () => {
    const p = { grupoId: 'x', parcelaTotal: 3 };
    const l = custosDe([g('g1', 33.33, { ...p, parcelaAtual: 1 }), g('g2', 33.33, { ...p, parcelaAtual: 2 }), g('g3', 33.34, { ...p, parcelaAtual: 3 }), g('g4', 10, { tipoLancamento: 'reembolso' })], 'r1');
    expect(l.map(x => x.v)).toEqual([100, -10]);
    expect(somaCustos(l)).toBe(90);
  });
  it('histórico agrupado por data, do mais novo', () => {
    const h = historicoPorData([r('r0', '2026-11-27'), r('r1', '2026-12-12'), r('r3', '2026-12-20', true)], [g('g1', 50), g('g2', 25)]);
    expect(h.map(x => [x.data, x.total, x.soRevisao])).toEqual([['2026-12-20', 0, true], ['2026-12-12', 75, false], ['2026-11-27', 0, false]]);
  });
});

describe('acharCuidado', () => {
  const l = [{ nome: 'Corte de grama' }, { nome: 'Corte de cabelo' }, { nome: 'Limpeza da calha' }, { nome: 'Troca de óleo' }] as Cuidado[];
  it('reconhece pelo local', () => {
    expect(acharCuidado(l, 'Barbearia Central')?.nome).toBe('Corte de cabelo');
    expect(acharCuidado(l, 'corte de GRAMA')?.nome).toBe('Corte de grama');
    expect(acharCuidado(l, 'Calhas do Zé')?.nome).toBe('Limpeza da calha');
  });
  it('não inventa', () => {
    for (const t of ['', 'Posto Tigrão', 'Corte e costura', 'Supermercado', 'Gramado Turismo', 'Limpeza dental']) expect(acharCuidado(l, t)).toBeUndefined();
  });
});

describe('montarDia', () => {
  const H = '2026-12-29';
  const t = (id: string, data: string, mais: Partial<Tarefa> = {}) => ({ id, vis: 'eu', titulo: id, data, hora: '', repete: '', feito: false, ...mais }) as Tarefa;
  const a = (id: string, data: string, status = 'ativo') => ({ id, titulo: id, data, hora: '09:00', status }) as Compromisso;
  const cui = { ...c, id: 'c', vis: 'casa', nome: 'Grama', lembrete: 'Grama' } as Cuidado;
  const ids = (l: { id: string }[]) => l.map(x => x.id);
  it('separa atrasado, hoje, feitos e próximos', () => {
    const l = montarDia({
      tarefas: [t('velha', '2026-12-28'), t('dia', H), t('cedo', H, { hora: '08:00' }), t('ok', '2026-12-20', { feito: true, feitoEm: H }), t('okOntem', H, { feito: true, feitoEm: '2026-12-28' }), t('sete', '2027-01-05'), t('oito', '2027-01-06')],
      cuidados: [cui], registros: [r('r1', H), r('r0', '2026-12-12')], compromissos: [a('passou', '2026-12-28'), a('hoje', H), a('fez', H, 'feito'), a('canc', H, 'cancelado')]
    }, H);
    expect(ids(l.atrasado)).toEqual(['cc', 'tvelha']);
    expect(ids(l.hoje)).toEqual(['tcedo', 'ahoje', 'tdia']);
    expect(ids(l.feitos).sort()).toEqual(['afez', 'rc', 'tok']);
    expect(ids(l.proximos)).toEqual(['tsete']);
  });
  it('sem data: todo dia até fazer, nunca atrasado, na ordem em que foi criado', () => {
    const x = { tarefas: [t('tomada', '', { criadoEm: '2026-12-02' }), t('porta', '', { criadoEm: '2026-12-01' })], cuidados: [{ ...cui, ultima: '', base: '', proxima: '', criadoEm: '2026-12-03' }], registros: [], compromissos: [] };
    for (const d of [H, '2027-03-10']) { const l = montarDia(x, d); expect(ids(l.semData)).toEqual(['tporta', 'ttomada', 'cc']); expect([l.atrasado, l.hoje, l.proximos]).toEqual([[], [], []]); }
    expect(aoRegistrar(x.cuidados[0], H)).toMatchObject({ ultima: H, proxima: '2027-01-13' });
  });
  it('registro de um cuidado particular não se mistura com o da casa', () =>
    expect(montarDia({ tarefas: [], cuidados: [{ ...cui, proxima: '2027-02-01' }], registros: [{ ...r('x', H), vis: 'eu' }], compromissos: [] }, H).feitos).toEqual([]));
});
