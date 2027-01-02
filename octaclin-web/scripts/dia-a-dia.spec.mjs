import assert from 'node:assert/strict';
import test from 'node:test';
import { montarEventoCalendario } from '../lib/evento-calendario.ts';
import { contarVagas, espacosLivresDoDia, proximoHorarioLivre } from '../lib/horarios-livres.ts';
import { montarListaCompras } from '../lib/lista-compras.ts';
import { montarMensagemConfirmacao } from '../lib/mensagem-consulta.ts';
import { refeicaoDoMomento } from '../lib/refeicao-do-momento.ts';
import { montarSerieExame } from '../lib/serie-exame.ts';

// 2027-01-04 é segunda-feira.
const em = (dia, hora, minuto = 0) => new Date(2027, 0, dia, hora, minuto);
const expediente = [{ diaSemana: 1, horaInicio: '08:00', horaFim: '12:00' }, { diaSemana: 1, horaInicio: '14:00', horaFim: '18:00' }];

test('horários livres respeitam expediente, ocupação, duração e a hora atual', () => {
  const ocupados = [{ inicio: em(4, 9), fim: em(4, 10) }, { inicio: em(4, 14), fim: em(4, 17, 30) }];
  const livres = espacosLivresDoDia(em(4, 0), expediente, ocupados, 50, em(4, 7));
  // 17h30 às 18h existe, mas não cabe uma consulta de 50 minutos.
  assert.deepEqual(livres, [{ inicio: em(4, 8), fim: em(4, 9) }, { inicio: em(4, 10), fim: em(4, 12) }]);
  assert.equal(contarVagas(livres, 50), 3);
  assert.deepEqual(espacosLivresDoDia(em(4, 0), expediente, ocupados, 50, em(4, 10, 7)), [{ inicio: em(4, 10, 10), fim: em(4, 12) }]);
  assert.deepEqual(espacosLivresDoDia(em(5, 0), expediente, [], 50, em(4, 7)), []);
});

test('ocupações sobrepostas, fora de ordem ou que atravessam o dia não abrem horário falso', () => {
  const ocupados = [{ inicio: em(4, 9), fim: em(4, 9, 30) }, { inicio: em(3, 20), fim: em(4, 11) }, { inicio: em(4, 11), fim: em(5, 9) }];
  assert.deepEqual(espacosLivresDoDia(em(4, 0), expediente, ocupados, 30, em(4, 7)), []);
});

test('o próximo horário livre pula o dia cheio e para no limite de dias', () => {
  const cheio = [{ inicio: em(4, 0), fim: em(5, 0) }];
  assert.deepEqual(proximoHorarioLivre(expediente, [], 50, em(4, 7), 30), em(4, 8));
  assert.deepEqual(proximoHorarioLivre(expediente, cheio, 50, em(4, 7), 30), em(11, 8));
  assert.equal(proximoHorarioLivre(expediente, cheio, 50, em(4, 7), 7), undefined);
  assert.equal(proximoHorarioLivre([], [], 50, em(4, 7), 30), undefined);
});

test('a lista de compras soma o mesmo alimento, multiplica pelos dias e usa a troca escolhida', () => {
  const ovo = { descricao: 'Ovo cozido', quantidade: 1, unidade: 'unidade', porcaoGramas: 50 };
  const arroz = { descricao: 'Arroz', quantidade: 4, unidade: 'colher', porcaoGramas: 100 };
  const lista = montarListaCompras([
    { itens: [ovo, { ...arroz, escolhaAtualSubstituicaoId: 'troca', substituicoes: [{ id: 'troca', descricao: 'Batata', quantidade: 2, unidade: 'unidade', porcaoGramas: 120 }] }] },
    { itens: [{ ...ovo, descricao: ' ovo COZIDO ', quantidade: 2, porcaoGramas: 100 }, { ...arroz, descricao: 'Ábaco', unidade: 'g', porcaoGramas: 0 }] }
  ], 7);
  assert.deepEqual(lista, [
    { descricao: 'Ábaco', gramas: 0, medidas: [{ unidade: 'g', quantidade: 28 }] },
    { descricao: 'Batata', gramas: 840, medidas: [{ unidade: 'unidade', quantidade: 14 }] },
    { descricao: 'Ovo cozido', gramas: 1050, medidas: [{ unidade: 'unidade', quantidade: 21 }] }
  ]);
  assert.deepEqual(montarListaCompras([{ itens: [ovo, { ...ovo, unidade: 'fatia' }] }], 1)[0].medidas, [{ unidade: 'unidade', quantidade: 1 }, { unidade: 'fatia', quantidade: 1 }]);
  assert.deepEqual(montarListaCompras([], 7), []);
});

test('o evento do calendário não leva nada além do horário', () => {
  const evento = montarEventoCalendario('2027-01-04T17:00:00.000Z', '2027-01-04T17:50:00.000Z', new Date('2027-01-02T10:00:00.000Z'));
  assert.match(evento, /^BEGIN:VCALENDAR\r\n/);
  assert.match(evento, /\r\nDTSTART:20270104T170000Z\r\nDTEND:20270104T175000Z\r\nSUMMARY:Consulta\r\n/);
  assert.equal(evento.split('\r\n').find((linha) => linha.startsWith('UID')), 'UID:consulta-20270104T170000Z@octaclin');
  assert.doesNotMatch(evento, /LOCATION|URL|ATTENDEE|ORGANIZER/);
});

test('a mensagem de confirmação usa o fuso da consulta e não leva observação nem link', () => {
  const consulta = { pacienteNome: 'Ana Sintética', profissionalNome: 'Dra. Lia', inicioEm: '2027-01-05T02:00:00.000Z', timezone: 'America/Sao_Paulo', modalidade: 'presencial', local: 'Sala 2', observacoes: 'sigilo', linkTeleconsulta: 'https://sala' };
  assert.equal(montarMensagemConfirmacao(consulta), 'Olá, Ana!\nSua consulta com Dra. Lia é segunda-feira, 04/01, às 23:00.\nLocal: Sala 2.\nVocê confirma a presença?');
  assert.equal(montarMensagemConfirmacao({ ...consulta, modalidade: 'online', pacienteNome: undefined, profissionalNome: undefined }),
    'Olá!\nSua consulta é segunda-feira, 04/01, às 23:00.\nSerá online. O link da sala aparece no portal 1 hora antes.\nVocê confirma a presença?');
});

test('o gráfico de exame só usa números da mesma unidade', () => {
  const ponto = (coletadaEm, valor, unidade = 'mg/dL') => ({ coletadaEm, valor, unidade });
  assert.deepEqual(montarSerieExame([ponto('2027-01-02T10:00:00Z', '92,5'), ponto('2026-06-01', '101'), ponto('2026-03-01', '<5'), ponto('2026-01-01', '5,2', 'mmol/L')]), {
    pontos: [{ data: '2026-06-01', valor: 101 }, { data: '2027-01-02', valor: 92.5 }], unidade: 'mg/dL', casas: 1, foraDoGrafico: 2
  });
  // Milhar com ponto é ambíguo: fica de fora em vez de virar 150.
  for (const resultados of [[ponto('2026-06-01', '150.000'), ponto('2026-07-01', '250000')], [], [ponto('2026-06-01', '10')], [ponto('2026-06-01', 'não reagente'), ponto('2026-07-01', 'não reagente')], [ponto('2026-06-01', '10'), ponto('2026-07-01', '10', 'g/L')]]) {
    assert.equal(montarSerieExame(resultados), undefined);
  }
});

test('a refeição do momento vale até uma hora antes ou depois; fora disso, a próxima do dia', () => {
  const refeicoes = [{ id: 'cafe', horarioLocal: '07:30' }, { id: 'almoco', horarioLocal: '12:00:00' }, { id: 'sem-horario' }, { id: 'jantar', horarioLocal: '19:30' }];
  assert.deepEqual(refeicaoDoMomento(refeicoes, em(4, 11, 0)), { id: 'almoco', momento: 'agora' });
  assert.deepEqual(refeicaoDoMomento(refeicoes, em(4, 13, 0)), { id: 'almoco', momento: 'agora' });
  assert.deepEqual(refeicaoDoMomento(refeicoes, em(4, 13, 1)), { id: 'jantar', momento: 'proxima' });
  assert.deepEqual(refeicaoDoMomento(refeicoes, em(4, 5, 0)), { id: 'cafe', momento: 'proxima' });
  assert.equal(refeicaoDoMomento(refeicoes, em(4, 22, 0)), undefined);
  assert.equal(refeicaoDoMomento([{ id: 'x' }], em(4, 12, 0)), undefined);
});
