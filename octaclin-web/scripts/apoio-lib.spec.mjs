import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import test from 'node:test';
import { lerAjudaDietetica } from '../lib/ajuda-dietetica.ts';
import { classificarFalhaToken } from '../lib/classificar-falha-token.ts';
import { dataCivilDeHoje } from '../lib/data-civil.ts';
import { ErroApi, lancarErroApi } from '../lib/erro-api.ts';
import { copiarParaAreaDeTransferencia } from '../lib/copiar.ts';
import { descreverIdade } from '../lib/idade.ts';
import { linhaAlternativasIngrediente, nomeIngredienteReceita } from '../lib/ingredientes-receita-previa.ts';
import { fonteGestacional, motivoGestacional } from '../lib/linguagem-gestacional.ts';
import { novasPreferenciasApresentacaoPlano } from '../lib/preferencias-apresentacao-plano.ts';

/** O fuso só vale se for definido antes de o processo começar. */
function hojeEm(fuso, instante) {
  return execFileSync(process.execPath, ['--input-type=module', '-e',
    `import { dataCivilDeHoje } from ${JSON.stringify(new URL('../lib/data-civil.ts', import.meta.url).href)}; process.stdout.write(dataCivilDeHoje(new Date('${instante}')));`],
  { env: { ...process.env, TZ: fuso }, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
}

test('data de hoje segue o relógio de quem usa, e não o UTC', () => {
  // 22h do dia 31 em São Paulo já é dia 1º em UTC: vira o dia, o mês e o ano.
  assert.equal(hojeEm('America/Sao_Paulo', '2027-01-01T01:00:00Z'), '2026-12-31');
  assert.equal(hojeEm('America/Sao_Paulo', '2027-01-01T03:00:00Z'), '2027-01-01');
  assert.equal(hojeEm('Asia/Tokyo', '2026-12-31T15:00:00Z'), '2027-01-01');
});

test('data de hoje tem sempre dois dígitos no mês e no dia', () => {
  assert.equal(dataCivilDeHoje(new Date(2027, 2, 5, 12)), '2027-03-05');
});

test('link vencido, link desconhecido e serviço fora do ar são casos diferentes', () => {
  const comStatus = (status) => Object.assign(new Error('motivo'), { status });
  assert.deepEqual(classificarFalhaToken(comStatus(410), 'padrão'), { tipo: 'expirado', mensagem: 'motivo' });
  assert.deepEqual(classificarFalhaToken(comStatus(404), 'padrão'), { tipo: 'nao_encontrado', mensagem: 'motivo' });
  for (const status of [400, 429, 500, 503]) assert.equal(classificarFalhaToken(comStatus(status), 'padrão').tipo, 'indisponivel');
  assert.deepEqual(classificarFalhaToken('texto solto', 'padrão'), { tipo: 'indisponivel', mensagem: 'padrão' });
});

test('erro do servidor leva o código de atendimento até a tela', async () => {
  const resposta = new Response('Horário já ocupado.', { status: 409, headers: { 'x-request-id': 'codigo-sintetico' } });
  await assert.rejects(lancarErroApi(resposta), (erro) => {
    assert.ok(erro instanceof ErroApi);
    assert.deepEqual([erro.status, erro.message, erro.requestId], [409, 'Horário já ocupado.', 'codigo-sintetico']);
    return true;
  });
  await assert.rejects(lancarErroApi(new Response('', { status: 502 })), { message: 'Falha HTTP 502', requestId: undefined });
});

test('ingrediente da receita: descrição, depois catálogo com preparo, depois posição', () => {
  const fontes = [{ alimentoComposicaoId: 'a', descricao: 'Arroz', preparacao: 'cozido' }, { alimentoComposicaoId: 'b', descricao: '  ' }];
  assert.equal(nomeIngredienteReceita({ descricao: ' Azeite ' }, fontes, 1), 'Azeite');
  assert.equal(nomeIngredienteReceita({ alimentoComposicaoId: 'a' }, fontes, 1), 'Arroz · cozido');
  assert.equal(nomeIngredienteReceita({ alimentoComposicaoId: 'b' }, fontes, 3), 'Ingrediente 3');
  assert.equal(nomeIngredienteReceita({ alimentoComposicaoId: 'fora-da-lista' }, fontes, 2), 'Ingrediente 2');
});

test('alternativas mostram quantidade, gramas e quais o paciente vê', () => {
  assert.equal(linhaAlternativasIngrediente({ substituicoes: [] }, []), null);
  assert.equal(linhaAlternativasIngrediente({ substituicoes: [
    { descricao: 'Batata', quantidade: 1.5, unidade: 'unidade', porcaoGramas: 120, liberadaParaPaciente: true },
    { quantidade: 2, unidade: 'colher', porcaoGramas: 30.25, liberadaParaPaciente: false }
  ] }, []), 'Alternativas: Batata, 1,5 unidade · 120 g (liberada ao paciente); Alternativa 2, 2 colher · 30,25 g.');
});

test('motivo gestacional desconhecido nunca mostra o código interno', () => {
  assert.equal(motivoGestacional('idade_nao_informada'), 'Data de nascimento não disponível para conferir a idade.');
  assert.doesNotMatch(motivoGestacional('codigo_novo_do_servidor'), /codigo_novo/);
  assert.equal(fonteGestacional('outra'), 'Referência histórica');
});

test('mudar a apresentação do paciente não muda a do profissional', () => {
  const preferencias = novasPreferenciasApresentacaoPlano();
  preferencias.paciente.macros = false;
  assert.equal(preferencias.profissional.macros, true);
  assert.equal(novasPreferenciasApresentacaoPlano().paciente.macros, true);
});

test('ajuda dietética: conteúdo inválido fica indisponível, sem aproveitar parte', () => {
  const codigos = ['RDA', 'AI', 'UL', 'planejado', 'parcial', 'indisponibilidade', 'limites'];
  const ajuda = () => ({
    schemaVersao: 1, conteudoVersao: 'food06-ajuda-v1', autor: 'OctaClin', comparacoesHabilitadas: false,
    fontes: [{ id: 'nih-ods-nutrient-recommendations', titulo: 'Fonte', url: 'https://ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx', consultadaEm: '2026-10-01' }],
    topicos: codigos.map((codigo) => ({ codigo, titulo: codigo, texto: 'Texto sintético.' }))
  });
  assert.equal(lerAjudaDietetica(ajuda())?.topicos.length, 7);
  for (const estragar of [
    (a) => { a.fontes[0].url = 'https://example.test/'; },
    (a) => { a.fontes[0].consultadaEm = '2026-02-30'; },
    (a) => { a.topicos[1].codigo = 'RDA'; },
    (a) => { a.topicos.pop(); },
    (a) => { a.comparacoesHabilitadas = true; }
  ]) { const valor = ajuda(); estragar(valor); assert.equal(lerAjudaDietetica(valor), null); }
  assert.equal(lerAjudaDietetica(null), null);
});

test('idade vira em anos no aniversário, e em meses antes dos dois anos', () => {
  assert.equal(descreverIdade('1990-06-15', '2027-06-14'), '36 anos');
  assert.equal(descreverIdade('1990-06-15', '2027-06-15'), '37 anos');
  assert.equal(descreverIdade('1990-06-15T00:00:00.000Z', '2027-06-15'), '37 anos');
  assert.equal(descreverIdade('2026-12-01', '2027-01-02'), '1 mês');
  assert.equal(descreverIdade('2026-12-20', '2027-01-02'), 'menos de 1 mês');
  assert.equal(descreverIdade('2025-01-03', '2027-01-02'), '23 meses');
  assert.equal(descreverIdade('2025-01-02', '2027-01-02'), '2 anos');
  // Ausente, inválida ou no futuro: melhor não mostrar do que mostrar errado.
  for (const data of [undefined, '', 'sem data', '1990-02-31', '1990-13-01', '2027-02-01']) assert.equal(descreverIdade(data, '2027-01-02'), undefined, String(data));
});

test('copiar só diz que copiou quando o navegador copiou', async (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  t.after(() => Object.defineProperty(globalThis, 'navigator', original));
  const copiados = [];
  const com = (clipboard) => Object.defineProperty(globalThis, 'navigator', { value: { clipboard }, configurable: true });
  com({ writeText: async (texto) => { copiados.push(texto); } });
  assert.equal(await copiarParaAreaDeTransferencia('texto sintético'), true);
  assert.deepEqual(copiados, ['texto sintético']);
  com({ writeText: async () => { throw new Error('negado'); } });
  assert.equal(await copiarParaAreaDeTransferencia('texto sintético'), false);
  // Fora de HTTPS o navegador nem oferece a área de transferência.
  com(undefined);
  assert.equal(await copiarParaAreaDeTransferencia('texto sintético'), false);
});
