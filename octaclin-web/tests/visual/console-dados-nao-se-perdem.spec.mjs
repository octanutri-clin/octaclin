import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const pacienteId = 'cdn-paciente-sintetico';
const instante = '2026-10-14T12:00:00.000Z';
const profissionais = [
  { id: 'cdn-prof-a', tenantId: 'cdn-tenant', usuarioId: 'cdn-u-a', nome: 'Profissional A Sintético', especialidade: 'Nutrição', criadoEm: instante },
  { id: 'cdn-prof-b', tenantId: 'cdn-tenant', usuarioId: 'cdn-u-b', nome: 'Profissional B Sintético', especialidade: 'Nutrição', criadoEm: instante }
];
const pacientes = [
  { id: pacienteId, tenantId: 'cdn-tenant', profissionalResponsavelId: 'cdn-prof-a', nome: 'Paciente Um Sintético', statusAdesao: 'aderente', criadoEm: instante },
  { id: 'cdn-paciente-dois', tenantId: 'cdn-tenant', profissionalResponsavelId: 'cdn-prof-a', nome: 'Paciente Dois Sintético', statusAdesao: 'aderente', criadoEm: instante }
];
const permissoesConsole = [
  'console.acessar', 'pacientes.listar', 'pacientes.ler', 'pacientes.gerenciar', 'profissionais.ler',
  'planos_alimentares.ler', 'planos_alimentares.gerenciar', 'agenda.consultas.ler', 'agenda.consultas.criar',
  'comunicacoes.ler', 'comunicacoes.gerenciar', 'materiais.ler'
];

const planoId = 'cdn-plano';
const rascunho = { id: 'cdn-rascunho', numero: 1, status: 'rascunho', rascunhoRevisao: 1, objetivos: 'Objetivo sintético', criadoEm: instante, atualizadoEm: instante, refeicoes: [{ id: 'cdn-refeicao', nome: 'Lanche sintético', ordem: 0, horarioLocal: '15:00', itens: [] }], ativacaoRefeicoes: [], ativacaoEdicao: [], ativoParaPaciente: true, ativacaoRevisao: 1 };
const plano = { id: planoId, pacienteId, profissionalId: 'cdn-prof-a', titulo: 'Plano sintético', criadoEm: instante, atualizadoEm: instante, ativoParaPaciente: true, ativacaoRevisao: 1, draft: rascunho, historico: [] };
const respostasPlano = {
  [`GET /api/pacientes/${pacienteId}/planos-alimentares`]: { itens: [plano], total: 1, pagina: 1, limite: 25 },
  [`GET /api/pacientes/${pacienteId}/planos-alimentares/${planoId}`]: plano
};
const urlPlano = `/pacientes/${pacienteId}?aba=plano_alimentar`;

/**
 * Responde a tudo com listas vazias. `falhas` guarda os caminhos que devem
 * responder 500: o teste tira o caminho do conjunto para simular a volta do servidor.
 */
async function preparar(context, { papel = 'Professional', respostas = {} } = {}) {
  const falhas = new Set();
  const gravacoes = [];
  const destino = papel === 'Patient' ? '/portal' : '/pacientes';
  await context.addCookies(
    Object.entries({
      octaclin_access_token: 'synthetic', octaclin_refresh_token: 'synthetic', octaclin_papel: papel,
      octaclin_destino_inicial: encodeURIComponent(destino)
    }).map(([name, value]) => ({ name, value, domain: 'localhost', path: '/' }))
  );
  await context.route('**/api/**', async (route) => {
    const requisicao = route.request();
    const url = new URL(requisicao.url());
    const caminho = url.pathname;
    if (falhas.has(caminho) || falhas.has(`${caminho}${url.search}`)) {
      await route.fulfill({ status: 500, json: { statusCode: 500, message: 'Internal server error' } });
      return;
    }
    if (requisicao.method() !== 'GET') gravacoes.push({ metodo: requisicao.method(), caminho, corpo: requisicao.postDataJSON?.() });
    const resposta = respostas[`${requisicao.method()} ${caminho}`] ?? respostas[caminho];
    if (resposta !== undefined) {
      await route.fulfill({ json: typeof resposta === 'function' ? resposta(url, requisicao) : resposta });
      return;
    }
    let corpo = { itens: [], total: 0, pagina: 1, limite: 25 };
    if (caminho === '/api/auth/session') corpo = { autenticado: true, tenantSlug: 'cdn-sintetico', email: 'sintetico@example.test', papel, permissoes: permissoesConsole, destinoInicial: destino, expiraEm: '2030-01-01T12:00:00Z' };
    else if (caminho.endsWith('/prontuario')) corpo = { paciente: pacientes[0], resumo: { consultas: 0, formulariosPendentes: 0, respostas: 0, checkinsRapidos: 0, mensagens: 0, evolucoes: 0, tarefasPendentes: 0, indicadoresRecentes: [], leituraClinica: { deltaUltimaAvaliacao: [], deltaDesdeInicio: [], condutasVencendo: [] } }, linhaDoTempo: [] };
    else if (caminho.endsWith('/prioridade-acompanhamento')) corpo = { pacienteId, apurado: false, valorCalculado: { score: 0, faixa: 'baixa', fatores: [] }, valorEfetivo: { faixa: 'baixa', origem: 'calculado' } };
    else if (caminho.endsWith('/avaliacoes-antropometricas')) corpo = { avaliacoes: [], deltaUltimas: [] };
    else if (caminho.endsWith('/gestacoes')) corpo = { itens: [], proximoCursor: null };
    else if (caminho.endsWith('/acompanhamento-pediatrico')) corpo = { itens: [], registrosExaminados: 0, itensExibidos: 0, temMaisHistorico: false };
    else if (/\/(consultas-recentes|exames-laboratoriais|documentos|condutas-terapeuticas|evolucoes|evolucoes-fotograficas|evolucoes-fotograficas\/consentimentos|uploads)$/.test(caminho)) corpo = [];
    else if (caminho === '/api/profissionais') corpo = { itens: profissionais, total: profissionais.length };
    else if (caminho === '/api/pacientes') corpo = { itens: pacientes, total: pacientes.length };
    else if (['/api/agenda/consultas', '/api/agenda/feed', '/api/agenda/pacotes', '/api/agenda/tipos-atendimento', '/api/agenda/expediente', '/api/materiais', '/api/comunicacoes/canais', '/api/comunicacoes/templates', '/api/comunicacoes/mensagens'].includes(caminho)) corpo = [];
    else if (caminho === '/api/agenda/followups/padrao') corpo = { ativo: false, etapas: [], configurado: false };
    else if (caminho === '/api/comunicacoes/portal-paciente') corpo = { itens: [], pagina: 0, temMais: false };
    else if (caminho === '/api/agenda/agendamento-publico') corpo = null;
    else if (caminho === '/api/agenda/google/status') corpo = { conectado: false };
    else if (caminho === '/api/notificacoes') corpo = { naoLidas: 0, itens: [], resumos: [] };
    else if (caminho === '/api/portal/paciente') corpo = { paciente: { id: pacienteId, nome: 'Paciente Um Sintético', statusAdesao: 'aderente' }, perfil: { profissionalResponsavelId: 'cdn-prof-a', preferenciasContato: {} }, resumo: { consultasProximas: 0, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 }, consultasProximas: [], formulariosPendentes: [], formulariosRespondidos: [], mensagensRecentes: [], notificacoesPaciente: [], planoAlimentar: null, linhaDoTempo: [], lgpd: { versaoAtual: '1', documentosLegais: [], consentimentos: [], solicitacoes: [] } };
    else if (caminho === '/api/portal/paciente/receitas') corpo = [];
    else if (caminho.endsWith('/preferencias/receitas')) corpo = { email: false, whatsapp: false, push: false };
    await route.fulfill({ json: corpo });
  });
  return { falhas, gravacoes };
}

async function semViolacoesAxe(page, seletor) {
  const resultado = await new AxeBuilder({ page }).include(seletor).analyze();
  expect(resultado.violations.map((violacao) => violacao.id)).toEqual([]);
}

test.describe('Expediente que não carregou', () => {
  const faixa = (horaInicio, horaFim) => [{ id: `faixa-${horaInicio}`, diaSemana: 2, horaInicio, horaFim }];

  test('troca de profissional com falha não deixa salvar o horário do anterior', async ({ context, page }) => {
    const { falhas, gravacoes } = await preparar(context, {
      papel: 'SuperAdmin',
      respostas: {
        'GET /api/agenda/expediente': (url) => (url.searchParams.get('profissionalId') === 'cdn-prof-b' ? faixa('14:00', '18:00') : faixa('09:00', '12:00')),
        'PUT /api/agenda/expediente': (_url, requisicao) => requisicao.postDataJSON().faixas
      }
    });
    falhas.add('/api/agenda/expediente?profissionalId=cdn-prof-b');
    await page.goto('/agenda');

    await expect(page.locator('#faixa-inicio-0')).toHaveValue('09:00');
    await page.locator('#expediente-profissional').selectOption('cdn-prof-b');

    const secao = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Expediente semanal' }) }).last();
    await expect(secao.getByRole('alert')).toContainText('Não foi possível carregar o expediente');
    await expect(secao.getByRole('button', { name: 'Salvar expediente' })).toHaveCount(0);
    await expect(secao.getByRole('button', { name: 'Adicionar faixa' })).toHaveCount(0);
    await expect(secao.getByLabel('Início', { exact: true })).toHaveCount(0);
    await semViolacoesAxe(page, 'section:has(> #expediente-semanal-titulo)');

    falhas.clear();
    await secao.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(secao.getByLabel('Início', { exact: true })).toHaveValue('14:00');
    await secao.getByRole('button', { name: 'Salvar expediente' }).click();
    await expect.poll(() => gravacoes.filter((item) => item.caminho === '/api/agenda/expediente').map((item) => item.corpo)).toEqual([
      { profissionalId: 'cdn-prof-b', faixas: [{ diaSemana: 2, horaInicio: '14:00', horaFim: '18:00' }] }
    ]);
  });

  test('falha na primeira carga não oferece um expediente vazio para salvar', async ({ context, page }) => {
    const { falhas } = await preparar(context);
    falhas.add('/api/agenda/expediente');
    await page.goto('/agenda');
    const secao = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Expediente semanal' }) }).last();
    await expect(secao.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
    await expect(secao.getByRole('button', { name: 'Salvar expediente' })).toHaveCount(0);
  });

  test('salvar que falha mantém o que foi digitado', async ({ context, page }) => {
    const { falhas } = await preparar(context, { respostas: { 'GET /api/agenda/expediente': faixa('09:00', '12:00') } });
    await page.goto('/agenda');
    const inicio = page.locator('#faixa-inicio-0');
    await expect(inicio).toHaveValue('09:00');
    await inicio.fill('10:30');
    falhas.add('/api/agenda/expediente');
    await page.getByRole('button', { name: 'Salvar expediente' }).click();
    await expect(page.getByText('Não foi possível salvar o expediente.')).toBeVisible();
    await expect(inicio).toHaveValue('10:30');
    await expect(page.getByRole('button', { name: 'Salvar expediente' })).toBeEnabled();
  });
});

test.describe('Data sugerida à noite', () => {
  test.use({ timezoneId: 'America/Sao_Paulo' });

  test('antropometria e exames abrem com a data do dia, não a de amanhã', async ({ context, page }) => {
    await preparar(context);
    // 22h30 de 14/10 em Brasília; em UTC já é dia 15.
    await page.clock.setFixedTime(new Date('2026-10-15T01:30:00.000Z'));
    await page.goto(`/pacientes/${pacienteId}?aba=exames_laboratoriais`);
    await expect(page.getByLabel('Data da coleta')).toHaveValue('2026-10-14');
    await page.goto(`/pacientes/${pacienteId}?aba=antropometria`);
    await expect(page.getByLabel('Data', { exact: true })).toHaveValue('2026-10-14');
  });
});

/** Cada tela: caminho que falha, endereço e o texto de lista vazia que não pode aparecer. */
const telas = [
  { nome: 'exames', falha: `/api/pacientes/${pacienteId}/exames-laboratoriais`, url: `/pacientes/${pacienteId}?aba=exames_laboratoriais`, vazio: 'Nenhuma coleta registrada' },
  { nome: 'antropometria', falha: `/api/pacientes/${pacienteId}/avaliacoes-antropometricas`, url: `/pacientes/${pacienteId}?aba=antropometria`, vazio: /^Nenhuma avaliação registrada\./ },
  { nome: 'gestações', falha: `/api/pacientes/${pacienteId}/gestacoes`, url: `/pacientes/${pacienteId}?aba=antropometria`, vazio: /^Nenhuma gestação registrada/ },
  { nome: 'pediatria', falha: `/api/pacientes/${pacienteId}/acompanhamento-pediatrico`, url: `/pacientes/${pacienteId}?aba=antropometria`, vazio: /^Nenhuma avaliação pediátrica/ },
  { nome: 'documentos', falha: `/api/pacientes/${pacienteId}/documentos`, url: `/pacientes/${pacienteId}?aba=documentos`, vazio: 'Nenhum documento emitido para este paciente.' },
  { nome: 'condutas', falha: `/api/pacientes/${pacienteId}/condutas-terapeuticas`, url: `/pacientes/${pacienteId}?aba=condutas_terapeuticas`, vazio: 'Nenhuma conduta registrada' },
  { nome: 'fotos', falha: `/api/pacientes/${pacienteId}/evolucoes-fotograficas`, url: `/pacientes/${pacienteId}?aba=evolucao_fotografica`, vazio: /^Nenhum(a)? / },
  { nome: 'biblioteca de condutas', falha: '/api/biblioteca-condutas', url: `/pacientes/${pacienteId}?aba=condutas_terapeuticas`, vazio: 'Nenhum item salvo' },
  { nome: 'modelos de evolução', falha: '/api/evolucoes/modelos', url: `/pacientes/${pacienteId}?aba=evolucoes`, vazio: 'Nenhum modelo salvo' },
  { nome: 'modelos de plano', falha: '/api/planos-alimentares/modelos?pagina=1&limite=100', url: urlPlano, respostas: respostasPlano, vazio: 'Nenhum modelo salvo' },
  { nome: 'receitas prontas', falha: '/api/planos-alimentares/receitas/consulta', url: urlPlano, respostas: respostasPlano, vazio: 'Nenhum item salvo' },
  { nome: 'tipos de atendimento', falha: '/api/agenda/tipos-atendimento', url: '/agenda', vazio: 'Nenhum tipo de atendimento' },
  { nome: 'respostas do portal', falha: '/api/comunicacoes/portal-paciente', url: '/comunicacoes', vazio: 'Nenhuma resposta aguardando a clínica.' },
  { nome: 'receitas no portal', papel: 'Patient', falha: '/api/portal/paciente/receitas', url: '/portal/receitas', vazio: 'Nenhuma receita foi compartilhada com você.' }
];

test.describe('Falha de carga não parece lista vazia', () => {
  for (const tela of telas) {
    test(`${tela.nome}: mostra a falha, oferece tentar de novo e só então diz que está vazio`, async ({ context, page }) => {
      const { falhas } = await preparar(context, { papel: tela.papel, respostas: tela.respostas });
      falhas.add(tela.falha);
      await page.goto(tela.url);

      const alerta = page.getByRole('alert').filter({ hasText: /Não foi possível/ }).first();
      await expect(alerta).toBeVisible({ timeout: 30_000 });
      const vazio = page.getByText(tela.vazio);
      await expect(vazio).toHaveCount(0);
      await expect(page.getByText('Internal server error')).toHaveCount(0);

      falhas.clear();
      await alerta.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(vazio.first()).toBeAttached();
      await expect(page.getByRole('alert').filter({ hasText: /Não foi possível/ })).toHaveCount(0);
    });
  }

  test('modelos de texto do documento: mostra a falha e recupera', async ({ context, page }) => {
    const { falhas } = await preparar(context);
    falhas.add('/api/evolucoes/modelos?pagina=1&limite=100&tipo=relatorio_alta');
    await page.goto(`/pacientes/${pacienteId}?aba=documentos`);
    await page.getByRole('combobox', { name: 'Tipo', exact: true }).selectOption('relatorio_alta');
    const modelos = page.getByRole('region', { name: 'Modelos de texto clínico' });
    await expect(modelos.getByRole('alert')).toContainText('Não foi possível carregar os modelos.');
    await expect(modelos.getByText('Nenhum modelo salvo')).toHaveCount(0);
    falhas.clear();
    await modelos.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(modelos.getByText('Nenhum modelo salvo')).toBeAttached();
    await expect(modelos.getByRole('alert')).toHaveCount(0);
  });

  test('portal: sem ler as preferências, não oferece as caixas desmarcadas', async ({ context, page }) => {
    const { falhas } = await preparar(context, {
      papel: 'Patient', respostas: { 'GET /api/portal/paciente/preferencias/receitas': { email: true, whatsapp: true, push: false } }
    });
    falhas.add('/api/portal/paciente/preferencias/receitas');
    await page.goto('/portal/receitas');
    const alerta = page.getByRole('alert').filter({ hasText: /Não foi possível/ });
    await expect(alerta).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel(/^Receber avisos/)).toHaveCount(0);
    falhas.clear();
    await alerta.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByLabel('Receber avisos por e-mail')).toBeChecked();
    await expect(page.getByLabel('Receber avisos por WhatsApp')).toBeChecked();
  });

  test('pacotes: a falha ao trocar de paciente não deixa os pacotes do anterior', async ({ context, page }) => {
    const pacote = (id, titulo) => ({ id, pacienteId, titulo, sessoesContratadas: 10, sessoesConsumidas: 1, sessoesReservadas: 0, sessoesDisponiveis: 9, valorTotalCentavos: 100000, statusPagamento: 'pago', vencido: false, criadoEm: instante });
    const { falhas } = await preparar(context, {
      respostas: { 'GET /api/agenda/pacotes': (url) => (url.searchParams.get('pacienteId') === pacienteId ? [pacote('pacote-um', 'Pacote do primeiro')] : [pacote('pacote-dois', 'Pacote do segundo')]) }
    });
    falhas.add('/api/agenda/pacotes?pacienteId=cdn-paciente-dois');
    await page.goto('/agenda');
    const seletor = page.getByRole('combobox', { name: 'Paciente', exact: true }).last();
    await seletor.selectOption(pacienteId);
    await expect(page.getByText('Pacote do primeiro')).toBeVisible();

    await seletor.selectOption('cdn-paciente-dois');
    const alerta = page.getByRole('alert').filter({ hasText: 'Não foi possível carregar os pacotes' });
    await expect(alerta).toBeVisible();
    await expect(page.getByText('Pacote do primeiro')).toHaveCount(0);
    await expect(page.getByText('Nenhum pacote para este paciente.')).toHaveCount(0);

    falhas.clear();
    await alerta.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Pacote do segundo')).toBeVisible();
    await expect(alerta).toHaveCount(0);
  });

  test('pacotes: a resposta atrasada do paciente anterior não entra na tela do atual', async ({ context, page }) => {
    const pacote = (id, titulo) => ({ id, pacienteId, titulo, sessoesContratadas: 10, sessoesConsumidas: 1, sessoesReservadas: 0, sessoesDisponiveis: 9, valorTotalCentavos: 100000, statusPagamento: 'pago', vencido: false, criadoEm: instante });
    await preparar(context);
    let soltar;
    const espera = new Promise((resolver) => { soltar = resolver; });
    await context.route('**/api/agenda/pacotes?pacienteId=*', async (route) => {
      const primeiro = new URL(route.request().url()).searchParams.get('pacienteId') === pacienteId;
      if (primeiro) await espera;
      await route.fulfill({ json: [primeiro ? pacote('pacote-um', 'Pacote do primeiro') : pacote('pacote-dois', 'Pacote do segundo')] }).catch(() => undefined);
    });
    await page.goto('/agenda');
    const seletor = page.getByRole('combobox', { name: 'Paciente', exact: true }).last();
    await seletor.selectOption(pacienteId);
    await seletor.selectOption('cdn-paciente-dois');
    await expect(page.getByText('Pacote do segundo')).toBeVisible();
    soltar();
    await page.waitForTimeout(500);
    await expect(page.getByText('Pacote do segundo')).toBeVisible();
    await expect(page.getByText('Pacote do primeiro')).toHaveCount(0);
  });
});
