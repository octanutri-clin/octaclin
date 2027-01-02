import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { instante, pacienteId, pacientes, preparar } from './fixtures-console-sintetico.mjs';

// Segunda-feira, 4 de janeiro de 2027. Tudo aqui é sintético.
const AGORA = new Date(2027, 0, 4, 10, 0);

async function semViolacoesAxe(page, seletor) {
  const resultado = await new AxeBuilder({ page }).include(seletor).analyze();
  expect(resultado.violations.map((violacao) => `${violacao.id}: ${violacao.nodes.map((no) => no.html).join(' ')}`)).toEqual([]);
}

const resumoDashboard = {
  contexto: { periodo: 'hoje', inicioEm: instante, fimEm: instante }, selecaoObrigatoria: false,
  indicadores: { consultasHoje: 0, proximas: 0, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 0, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 0, tarefasVencidas: 0, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0 },
  atendimentos: [], semRetorno: [], pendenciasReagendamento: [], tarefasVencidas: [], formulariosPendentes: [], solicitacoesPendentes: [], comunicacoes: [], alertas: []
};
const portal = {
  paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} },
  resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [],
  mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] }
};
const sessao = (permissoes, papel = 'Professional') => ({
  autenticado: true, tenantSlug: 'cdn-sintetico', email: 'sintetico@example.test', papel, destinoInicial: '/dashboard', expiraEm: '2099-12-31T12:00:00.000Z',
  permissoes: ['console.acessar', ...permissoes]
});

test('aniversariantes: procura só quando pedem, em todas as páginas da lista', async ({ context, page }) => {
  const todos = Array.from({ length: 130 }, (_, indice) => ({
    ...pacientes[0], id: `an-${indice}`, nome: `Paciente ${indice} Sintético`,
    dataNascimento: indice === 5 ? '1990-01-04' : indice === 120 ? '2000-01-09' : indice === 7 ? undefined : '1985-06-15'
  }));
  const pedidos = [];
  await preparar(context, { respostas: {
    'GET /api/auth/session': sessao(['dashboard.ler', 'pacientes.listar', 'pacientes.ler']),
    'GET /api/dashboard/clinico': resumoDashboard,
    'GET /api/pacientes': (url) => {
      pedidos.push(url.search);
      const pagina = Number(url.searchParams.get('pagina'));
      const limite = Number(url.searchParams.get('limite'));
      return { itens: todos.slice((pagina - 1) * limite, pagina * limite), total: todos.length };
    }
  } });
  await page.clock.setFixedTime(AGORA);
  await page.goto('/dashboard');
  const secao = page.getByRole('region', { name: 'Aniversariantes da semana' });
  await expect(secao).toBeVisible();
  const antes = pedidos.length;
  await secao.getByRole('button', { name: 'Ver aniversariantes' }).click();
  await expect(secao.getByRole('listitem')).toHaveText([/Paciente 5 Sintético.*hoje, faz 37 anos/i, /Paciente 120 Sintético.*sábado, 09\/01, faz 27 anos/i]);
  await expect(secao).toContainText('1 ficha está sem data de nascimento');
  expect(pedidos.length - antes).toBe(2);
  await semViolacoesAxe(page, 'section[aria-labelledby="aniversariantes-titulo"]');
});

test('pacientes: o título da coluna ordena a página aberta e avisa quando há outras', async ({ context, page, isMobile }) => {
  test.skip(isMobile, 'No celular a lista vira cartões, sem título de coluna.');
  const lista = [['Zélia', 'baixa', 'aderente'], ['ana', 'alta', 'risco'], ['Élcio', undefined, 'novo'], ['Bruno', 'media', 'inativo']].map(([nome, faixa, statusAdesao], indice) => ({
    ...pacientes[0], id: `ord-${indice}`, nome: `${nome} Sintético`, statusAdesao, prioridadeAcompanhamento: faixa ? { faixa, origem: 'calculado', scoreCalculado: 1, calculadoEm: instante } : null
  }));
  await preparar(context, { respostas: { 'GET /api/pacientes': { itens: lista, total: 40 } } });
  await page.goto('/pacientes');
  const nomes = async () => (await page.getByTestId('linha-paciente').allInnerTexts()).map((texto) => texto.match(/\S+ Sintético/)[0].split(' ')[0]);
  await expect.poll(nomes).toEqual(['Zélia', 'ana', 'Élcio', 'Bruno']);
  await page.getByRole('button', { name: 'Paciente (ordenar)' }).click();
  await expect.poll(nomes).toEqual(['ana', 'Bruno', 'Élcio', 'Zélia']);
  await expect(page.getByText('A ordem vale só para os 4 pacientes desta página.')).toBeVisible();
  await page.getByRole('button', { name: 'Prioridade (ordenar)' }).click();
  await page.getByRole('button', { name: 'Prioridade (em ordem crescente)' }).click();
  await expect.poll(nomes).toEqual(['ana', 'Bruno', 'Zélia', 'Élcio']);
  await page.getByRole('button', { name: 'Prioridade (em ordem decrescente)' }).click();
  await expect.poll(nomes).toEqual(['Zélia', 'ana', 'Élcio', 'Bruno']);
  await expect(page.getByText(/A ordem vale só/)).toHaveCount(0);
});

test('recebimentos: seis meses em gráfico e em tabela, com o mesmo valor', async ({ context, page }) => {
  const pedidos = [];
  const recebimentos = (url) => {
    const inicio = new Date(url.searchParams.get('inicioEm'));
    pedidos.push(url.searchParams.get('inicioEm'));
    const mes = inicio.getMonth() + 1;
    const performance = { totalConsultas: mes, concluidas: mes, faltas: mes === 12 ? 3 : 0, canceladas: 0, taxaComparecimentoPercentual: 100, taxaFaltaPercentual: 0, taxaCancelamentoPercentual: 0, ticketMedioRecebidoCentavos: 0 };
    const base = { recebidoCentavos: mes * 100_000, pendenteCentavos: 0, pacotesRecebidoCentavos: 50, pacotesPendenteCentavos: 0, consultas: mes, isentas: 0, performance };
    return { ...base, inicioEm: url.searchParams.get('inicioEm'), fimEm: url.searchParams.get('fimEm'), comparacaoPeriodoAnterior: { ...base, inicioEm: instante, fimEm: instante }, porProfissional: [] };
  };
  await preparar(context, { respostas: { 'GET /api/auth/session': sessao(['agenda.ler', 'agenda.financeiro.ler', 'pacientes.listar']), 'GET /api/agenda/financeiro/recebimentos': recebimentos } });
  await page.clock.setFixedTime(AGORA);
  await page.goto('/agenda?financeiro=1');
  const abrir = page.getByRole('button', { name: 'Ver os últimos 6 meses' });
  await expect(abrir).toBeVisible();
  await page.waitForLoadState('networkidle');
  const antes = pedidos.length;
  await abrir.click();
  const recebido = page.getByRole('figure', { name: 'Recebido (R$)' });
  await expect(recebido.getByRole('listitem')).toHaveCount(6);
  expect(pedidos.length - antes).toBe(6);
  await expect(recebido.getByRole('listitem').nth(4)).toContainText(/dezembro de 2026: R\$\s12\.000,50/);
  await expect(page.getByRole('figure', { name: 'Faltas' }).getByRole('listitem').nth(4)).toContainText('dezembro de 2026: 3');
  await page.getByText('Ver em tabela').click();
  await expect(page.getByRole('row', { name: /dezembro de 2026 12 3 R\$\s12\.000,50/ })).toBeVisible();
  await expect(page.getByRole('row', { name: /janeiro de 2027 \(em andamento\)/ })).toBeVisible();
  const limites = await recebido.boundingBox();
  expect(limites.x + limites.width, 'o gráfico cabe na tela').toBeLessThanOrEqual(page.viewportSize().width);
  await semViolacoesAxe(page, '#financeiro-agenda');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});

test('automações: busca sem acento e filtro de situação', async ({ context, page }) => {
  const regra = (id, nome, ativa) => ({ id, tenantId: 'cdn-tenant', profissionalId: 'cdn-prof-a', nome, gatilho: { tipo: 'questionario.respondido' }, condicoes: [], acoes: [{ tipo: 'notificar_profissional' }], ativa, criadoEm: instante });
  const regras = [regra('r1', 'Avaliação recebida', true), regra('r2', 'Lembrete de retorno', false), regra('r3', 'Lembrete de avaliação', true)];
  await preparar(context, { respostas: {
    'GET /api/auth/session': sessao(['automacoes.ler', 'automacoes.gerenciar', 'pacientes.listar', 'profissionais.ler']),
    'GET /api/automacoes/regras': regras, 'GET /api/automacoes/avaliacoes': [], 'GET /api/comunicacoes/canais': [], 'GET /api/comunicacoes/templates': []
  } });
  await page.goto('/automacoes');
  const lista = page.getByLabel('Regras cadastradas', { exact: true });
  await expect(lista).toContainText('Lembrete de retorno');
  await page.getByLabel('Buscar regra').fill('RECEBIDA avaliacao');
  await expect(lista.locator('strong.truncate')).toHaveText(['Avaliação recebida']);
  await expect(page.getByText('1 de 3 regras')).toBeVisible();
  await page.getByLabel('Situação da regra').selectOption('inativas');
  await expect(lista).toContainText('Nenhuma regra com essa busca.');
  await page.getByLabel('Buscar regra').fill('');
  await expect(lista.locator('strong.truncate')).toHaveText(['Lembrete de retorno']);
});

test.describe('Ajuda e novidades', () => {
  test('a clínica abre pelo menu da conta, lê os dois guias e vê o que mudou', async ({ context, page }) => {
    await preparar(context);
    await page.goto('/pacientes');
    await page.getByRole('button', { name: /Abrir menu da conta/ }).click();
    await page.getByRole('menuitem', { name: 'Ajuda' }).click();
    await expect(page.getByRole('heading', { name: 'Guia rápido da clínica' })).toBeVisible();
    await page.getByRole('link', { name: '4. Marque a consulta' }).click();
    await expect(page.getByRole('heading', { name: '4. Marque a consulta' })).toBeInViewport();
    const imagem = page.getByRole('img', { name: /Agenda da semana com duas consultas/ });
    await imagem.scrollIntoViewIfNeeded();
    await expect.poll(() => imagem.evaluate((elemento) => elemento.naturalWidth)).toBeGreaterThan(0);
    await semViolacoesAxe(page, 'main');
    await page.getByRole('tab', { name: 'Guia do paciente' }).click();
    await expect(page.getByRole('heading', { name: 'Guia rápido do paciente' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByRole('link', { name: 'O que mudou' }).click();
    await expect(page.getByRole('heading', { name: '2 de janeiro de 2027' })).toBeVisible();
    await expect(page.getByText(/^Agenda: resumo do dia/)).toBeVisible();
    await expect(page.getByText(/modo cozinha/)).toHaveCount(0);
    await semViolacoesAxe(page, 'main');
  });

  test('o paciente vê só o guia e as novidades dele', async ({ context, page }) => {
    await preparar(context, { papel: 'Patient', respostas: { 'GET /api/auth/session': sessao([], 'Patient'), 'GET /api/portal/paciente': portal } });
    await page.goto('/portal/mais');
    await page.getByRole('link', { name: 'Ajuda' }).click();
    await expect(page.getByRole('heading', { name: 'Guia rápido do paciente' })).toBeVisible();
    await expect(page.getByText('Guia da clínica')).toHaveCount(0);
    await page.getByRole('link', { name: 'O que mudou' }).click();
    await expect(page.getByText(/modo cozinha/)).toBeVisible();
    await expect(page.getByText(/^Agenda: resumo do dia/)).toHaveCount(0);
  });

  test('a explicação aparece na primeira visita, some com "Entendi" e não volta', async ({ context, page }) => {
    const { gravacoes } = await preparar(context, { papel: 'Patient', respostas: {
      'GET /api/portal/paciente': portal, 'GET /api/portal/paciente/conversa': { status: 'sem_conversa', mensagens: [] }
    } });
    await page.goto('/portal/mensagens');
    const explicacao = page.getByRole('complementary', { name: 'Sobre esta tela' });
    await expect(explicacao).toContainText('A resposta não é imediata');
    await semViolacoesAxe(page, 'aside[aria-label="Sobre esta tela"]');
    await explicacao.getByRole('button', { name: 'Entendi' }).click();
    await expect(explicacao).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(explicacao).toHaveCount(0);
    await page.goto('/portal/agenda');
    await expect(explicacao).toContainText('próximas consultas');
    expect(await page.evaluate(() => ({ ...localStorage }))).toMatchObject({ 'octaclin:portal:telas-explicadas': 'mensagens' });
    expect(JSON.stringify(gravacoes)).not.toContain(pacienteId);
  });
});
