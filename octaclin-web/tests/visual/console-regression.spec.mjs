import AxeBuilder from '@axe-core/playwright';
import { detalheGestacao, episodioId } from './fixtures-gestacoes.mjs';
import { ZIP_SINTETICO } from './zip-sintetico.mjs';
import { expect, test } from '@playwright/test';

const credenciais = {
  apiUrl: process.env.E2E_API_URL ?? 'http://localhost:3001',
  tenantSlug: process.env.E2E_TENANT_SLUG ?? 'clinica-carla',
  email: process.env.E2E_EMAIL ?? 'admin@octaclin.local',
  senha: process.env.E2E_SENHA ?? 'OctaClin@123'
};
const webUrl = process.env.E2E_WEB_URL ?? 'http://localhost:3000';

const rotas = [
  { caminho: '/dashboard', titulo: 'Hoje' },
  { caminho: '/operacoes', titulo: 'Confiabilidade OctaClin' },
  { caminho: '/pacientes', titulo: 'Pacientes' },
  { caminho: '/profissionais', titulo: 'Profissionais' },
  { caminho: '/questionarios', titulo: 'Editor de Questionários' },
  { caminho: '/comunicacoes', titulo: 'Comunicações' },
  { caminho: '/automacoes', titulo: 'Automações' },
  { caminho: '/ia', titulo: 'Sugestões assistidas' },
  { caminho: '/mobile', titulo: 'Confiabilidade OctaClin' },
  { caminho: '/gamificacao', titulo: 'Metas e adesão' }
];

const rotulosMenu = [
  'Hoje',
  'Formulários',
  'Comunicações',
  'Agenda',
  'Automações',
  'IA assistida',
  'Metas e adesão',
  'Operações',
  'Pacientes',
  'Profissionais'
];
const rotulosForaMenuDiario = ['Mobile'];
const permissoesConsoleCompleto = [
  'console.acessar',
  'dashboard.ler',
  'questionarios.ler',
  'comunicacoes.mensagens.ler',
  'agenda.consultas.ler',
  'agenda.consultas.criar',
  'automacoes.gerenciar',
  'ia.executar',
  'mobile.operar',
  'gamificacao.gerenciar',
  'operacoes.auditoria.ler',
  'pacientes.listar',
  'pacientes.gerenciar',
  'profissionais.ler'
];

async function login(page) {
  let payloadLogin;
  let autenticado = false;

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: autenticado ? 200 : 401,
      contentType: 'application/json',
      body: JSON.stringify(
        autenticado
          ? {
              autenticado: true,
              apiUrl: credenciais.apiUrl,
              tenantSlug: credenciais.tenantSlug,
              email: credenciais.email,
              expiraEm: '2026-07-27T15:00:00.000Z',
              papel: 'SuperAdmin',
              permissoes: ['operacoes.auditoria.ler'],
              destinoInicial: '/operacoes'
            }
          : { autenticado: false }
      )
    });
  });

  await page.route('**/api/dashboard/clinico**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        contexto: { periodo: 'hoje', inicioEm: '2026-07-22T00:00:00.000Z', fimEm: '2026-07-22T23:59:59.999Z', profissionalId: 'profissional-1', profissionalNome: 'Dra. Carla' },
        indicadores: { consultasHoje: 1, proximas: 1, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 1, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 1, tarefasVencidas: 1, solicitacoesPendentes: 1, comunicacoesEmAlerta: 1, pacientesRiscoAlto: 1 },
        atendimentos: [{ id: 'consulta-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', inicioEm: '2026-07-22T13:00:00.000Z', fimEm: '2026-07-22T14:00:00.000Z', status: 'agendada' }],
        semRetorno: [{ pacienteId: 'paciente-2', profissionalId: 'profissional-1', pacienteNome: 'Bruno Lima', nivelRisco: 'alto', prioridadeAcompanhamento: { faixa: 'alta', origem: 'calculado', scoreCalculado: 82, calculadoEm: '2026-07-21T10:00:00.000Z' }, diasSemRetorno: 31, faixa: '30' }],
        tarefasVencidas: [{ id: 'tarefa-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', titulo: 'Revisar plano alimentar', prioridade: 'alta', vencimentoEm: '2026-07-21T12:00:00.000Z' }],
        formulariosPendentes: [{ id: 'envio-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', questionarioId: 'questionario-1', respondidoEm: '2026-07-21T10:00:00.000Z' }],
        solicitacoesPendentes: [{ id: 'solicitacao-1', profissionalId: 'profissional-1', solicitanteNome: 'Marina Reis', inicioEm: '2026-07-23T14:00:00.000Z', fimEm: '2026-07-23T14:30:00.000Z', expiraEm: '2026-07-23T12:00:00.000Z' }],
        comunicacoes: [{ id: 'mensagem-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', status: 'recebido', criadoEm: '2026-07-22T10:00:00.000Z' }],
        alertas: [{ id: 'tarefa_vencida:profissional-1:tarefa-1', tipo: 'tarefa_vencida', prioridade: 1, recursoId: 'tarefa-1', pacienteId: 'paciente-1', ocorridoEm: '2026-07-21T12:00:00.000Z', ocultavel: true }],
        selecaoObrigatoria: false
      })
    });
  });
  await page.route('**/api/auth/login', async (route) => {
    payloadLogin = route.request().postDataJSON();
    autenticado = true;
    await page.context().addCookies([
      { name: 'octaclin_access_token', value: 'fake', url: webUrl },
      { name: 'octaclin_refresh_token', value: 'fake', url: webUrl },
      { name: 'octaclin_papel', value: 'SuperAdmin', url: webUrl },
      { name: 'octaclin_destino_inicial', value: encodeURIComponent('/operacoes'), url: webUrl }
    ]);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        apiUrl: credenciais.apiUrl,
        tenantSlug: credenciais.tenantSlug,
        email: credenciais.email,
        expiraEmSegundos: 900,
        papel: 'SuperAdmin',
        permissoes: permissoesConsoleCompleto,
        destinoInicial: '/operacoes'
      })
    });
  });

  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Acesso OctaClin' })).toBeVisible();

  const campos = page.locator('input');
  await expect(campos).toHaveCount(2);
  await expect(page.getByText('API', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Tenant', { exact: true })).toHaveCount(0);
  await campos.nth(0).fill(credenciais.email);
  await campos.nth(1).fill(credenciais.senha);

  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page).toHaveURL(/\/operacoes$/);
  expect(payloadLogin).toEqual({ email: credenciais.email, senha: credenciais.senha });
}

async function prepararSessaoConsoleMockada(page) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', url: webUrl },
    { name: 'octaclin_refresh_token', value: 'fake', url: webUrl },
    { name: 'octaclin_papel', value: 'SuperAdmin', url: webUrl },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/operacoes'), url: webUrl }
  ]);

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autenticado: true,
        apiUrl: credenciais.apiUrl,
        tenantSlug: credenciais.tenantSlug,
        email: credenciais.email,
        expiraEm: '2026-07-27T15:00:00.000Z',
        papel: 'SuperAdmin',
        permissoes: permissoesConsoleCompleto,
        destinoInicial: '/operacoes'
      })
    });
  });
}

function dataFuturaIso(dias) {
  return new Date(Date.now() + dias * 24 * 60 * 60 * 1000).toISOString();
}

function dataFutura(dias) {
  return dataFuturaIso(dias).slice(0, 10);
}

async function assertSemOverflowHorizontal(page) {
  const medidas = await page.evaluate(() => ({
    larguraDocumento: document.documentElement.scrollWidth,
    larguraViewport: document.documentElement.clientWidth
  }));

  expect(medidas.larguraDocumento).toBeLessThanOrEqual(medidas.larguraViewport + 1);
}

/**
 * Rastreia os caminhos de API distintos (sem origem nem query string)
 * atingidos por `page` a partir da chamada. Conta endpoints unicos, e nao
 * requests brutos: em `next dev` o React StrictMode disparo efeitos em
 * dobro de proposito, o que inflaria uma contagem bruta sem refletir nada
 * sobre a arquitetura da pagina. O orcamento de performance da Fase 260
 * (sub-meta 1) e sobre quantos endpoints distintos uma tela precisa, nao
 * sobre quantas vezes o dev server decide chamar cada um.
 */
function rastrearCaminhosApi(page) {
  const caminhos = new Set();
  page.on('request', (requisicao) => {
    const url = new URL(requisicao.url());
    if (url.pathname.startsWith('/api/')) caminhos.add(url.pathname);
  });
  return caminhos;
}

async function prepararOperacoesMockadas(page) {
  let requisitouCsvLgpd = false;
  let aplicouPlanoAssinatura = false;
  let programouRetencao = false;
  let atualizouFlags = false;

  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'SuperAdmin', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/operacoes'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autenticado: true,
        apiUrl: 'http://localhost:3001',
        tenantSlug: 'clinica-carla',
        email: 'admin@octaclin.local',
        expiraEm: '2026-07-22T15:00:00.000Z',
        papel: 'SuperAdmin',
        permissoes: ['operacoes.auditoria.ler'],
        destinoInicial: '/operacoes'
      })
    });
  });
  await page.route('**/api/operacoes/resumo', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        outbox: { pendente: 1, processando: 0, processado: 12, falhou: 0 },
        mobile: { sincronizado: 3, erro: 0 }
      })
    });
  });
  await page.route('**/api/operacoes/alertas', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'critico',
        geradoEm: '2026-07-23T13:00:00.000Z',
        resumo: { total: 2, criticos: 1, atencao: 1, informativos: 0 },
        itens: [
          {
            id: 'fila.outbox.pendente.atrasado',
            severidade: 'critico',
            origem: 'fila',
            titulo: 'Outbox com eventos pendentes atrasados',
            mensagem: 'Existem eventos pendentes acima da janela operacional esperada.',
            acaoSugerida: 'Verificar Redis, processador de outbox e central de falhas.',
            metrica: 'outbox_pendente_atrasado',
            valor: 4
          },
          {
            id: 'integracao.comunicacoes.falhas',
            severidade: 'atencao',
            origem: 'integracao',
            titulo: 'Falhas de comunicação aguardam tratamento',
            mensagem: 'Existem falhas reprocessaveis ou pendentes na central de comunicações.',
            acaoSugerida: 'Abrir /operacoes/comunicacoes/falhas.',
            valor: 1
          }
        ]
      })
    });
  });
  await page.route('**/api/operacoes/rollout', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        status: 'ok',
        decisaoSugerida: 'promover',
        geradoEm: '2026-08-13T18:00:00.000Z',
        release: { commit: 'abc123def456', servicoId: 'configurado', ambiente: 'production', papelProcesso: 'all' },
        health: { status: 'ok', checks: { backend: 'ok', banco: 'ok', migracoes: 'ok', redis: 'ok' } },
        telemetria: {
          processo: { iniciadoEm: '2026-08-13T17:00:00.000Z', uptimeSegundos: 3600 },
          http: { total: 240, sucesso: 238, errosCliente: 2, errosServidor: 0, taxaErro5xx: 0, duracaoMediaMs: 120, duracaoP95Ms: 430, amostrasDuracao: 240, porRota: [] },
          tracesRecentes: [
            { requestId: 'req-sintetico-1', horario: '2026-08-13T18:00:00.000Z', metodo: 'GET', rota: '/health/pronto', statusCode: 200, duracaoMs: 32, resultado: 'sucesso' }
          ]
        },
        filas: [
          { nome: 'notificacoes', status: 'ok', esperando: 2, ativas: 1, atrasadas: 0, falharam: 0, pausada: false },
          { nome: 'google_calendar', status: 'ok', esperando: 0, ativas: 0, atrasadas: 0, falharam: 0, pausada: false },
          { nome: 'automacoes', status: 'ok', esperando: 1, ativas: 0, atrasadas: 0, falharam: 0, pausada: false }
        ],
        flags: { configuracaoValida: true, flags: [{ chave: 'ia.clinica', habilitada: false, origem: 'padrao' }, { chave: 'mobile.sync', habilitada: false, origem: 'padrao' }] }
      })
    });
  });
  await page.route('**/api/operacoes/tenants', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [{ id: '00000000-0000-4000-8000-000000000002', nome: 'Clinica Piloto', slug: 'clinica-piloto', status: 'ativo', cicloVidaStatus: 'ativo', planoId: 'profissional', assinaturaStatus: 'ativa', criadoEm: '2026-08-13T12:00:00.000Z', atualizadoEm: '2026-08-13T12:00:00.000Z' }],
        total: 1
      })
    });
  });
  await page.route('**/api/operacoes/feature-flags/**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configuracaoValida: true, flags: [{ chave: 'ia.clinica', habilitada: false, origem: 'padrao' }, { chave: 'mobile.sync', habilitada: false, origem: 'padrao' }] }) });
  });
  await page.route('**/api/operacoes/feature-flags', async (route) => {
    atualizouFlags = route.request().method() === 'POST';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configuracaoValida: true, flags: [{ chave: 'ia.clinica', habilitada: true, origem: 'tenant' }, { chave: 'mobile.sync', habilitada: false, origem: 'tenant' }] }) });
  });
  await page.route('**/api/operacoes/outbox/falhas**', async (route) => {
    const paginada = route.request().url().includes('/paginada');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(paginada ? { itens: [], total: 0, pagina: 1, limite: 25 } : [])
    });
  });
  await page.route('**/api/operacoes/comunicacoes/falhas**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'mensagem:mensagem-email-1',
            origem: 'mensagem',
            canal: 'email',
            tipo: 'agenda.consulta.lembrete',
            referenciaId: 'mensagem-email-1',
            erro: 'SMTP indisponível',
            criadoEm: '2026-07-22T12:00:00.000Z',
            reprocessavel: true,
            resumo: 'ana@example.com'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 25,
        resumo: { total: 1, email: 1, whatsapp: 0, googleCalendar: 0, outbox: 0, outras: 0, reprocessaveis: 1 }
      })
    });
  });
  await page.route('**/api/operacoes/mobile/sincronizacoes**', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });
  await page.route('**/api/operacoes/auditoria**', async (route) => {
    const paginada = route.request().url().includes('/paginada');
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(paginada ? { itens: [], total: 0, pagina: 1, limite: 25 } : [])
    });
  });
  await page.route('**/api/operacoes/assinaturas/solicitacoes**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            tenantId: 'clinica-carla',
            acao: 'upgrade',
            status: aplicouPlanoAssinatura ? 'concluida' : 'pendente',
            planoAtualId: 'profissional',
            planoAtual: 'Profissional',
            planoDesejado: 'clinica',
            observacao: 'Mais usuários administrativos.',
            solicitadoPorUsuarioId: 'cliente-1',
            solicitadoEm: '2026-07-22T10:00:00.000Z',
            ...(aplicouPlanoAssinatura
              ? {
                  planoAplicadoId: 'clinica',
                  resolvidoPorUsuarioId: 'admin-1',
                  resolvidoEm: '2026-07-22T12:00:00.000Z'
                }
              : {})
          }
        ],
        total: 1,
        pagina: 1,
        limite: 25
      })
    });
  });
  await page.route('**/api/operacoes/assinaturas/plano', async (route) => {
    aplicouPlanoAssinatura = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tenantId: 'clinica-carla',
        planoId: 'clinica',
        plano: 'Clínica',
        status: 'ativa',
        origem: 'operacao_manual',
        atualizadoPorUsuarioId: 'admin-1',
        atualizadoEm: '2026-07-22T12:00:00.000Z'
      })
    });
  });
  await page.route('**/api/operacoes/lgpd/solicitacoes**', async (route) => {
    const url = route.request().url();
    if (url.includes('/LGPD-123/exportar.csv')) {
      requisitouCsvLgpd = true;
      await route.fulfill({
        status: 200,
        contentType: 'text/csv; charset=utf-8',
        body: '"protocolo","pacienteId","tipo","status","criadoEm","responsavelId","detalhes"\n"LGPD-123","paciente-1","retificacao","recebida","2026-07-22T10:00:00.000Z","","Atualizar telefone cadastrado."\n'
      });
      return;
    }

    if (url.endsWith('/LGPD-123/resposta')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          protocolo: 'LGPD-123',
          pacienteId: 'paciente-1',
          status: 'em_tratamento',
          assuntoEmail: 'Atualização da solicitação LGPD LGPD-123',
          corpoEmail: 'Olá,\\n\\nSeu pedido LGPD LGPD-123 está em tratamento.\\n\\nProtocolo: LGPD-123.\\n\\nEquipe OctaClin',
          textoWhatsapp: 'Seu pedido LGPD LGPD-123 está em tratamento. Protocolo: LGPD-123.',
          canaisSugeridos: ['email', 'whatsapp'],
          geradoEm: '2026-07-22T12:00:00.000Z'
        })
      });
      return;
    }

    if (url.endsWith('/LGPD-123')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          protocolo: 'LGPD-123',
          pacienteId: 'paciente-1',
          usuarioPacienteId: 'usuario-paciente-1',
          tipo: 'retificacao',
          status: 'em_tratamento',
          detalhes: 'Atualizar telefone cadastrado.',
          abertoEm: '2026-07-22T10:00:00.000Z',
          atualizadoEm: '2026-07-22T11:00:00.000Z',
          responsavelId: 'usuario-admin-1',
          ultimaTratativa: 'Validando cadastro.',
          historico: [
            {
              id: 'consentimento-1',
              tipo: 'solicitacao_lgpd_retificacao',
              status: 'recebida',
              detalhes: 'Atualizar telefone cadastrado.',
              criadoEm: '2026-07-22T10:00:00.000Z'
            },
            {
              id: 'tratativa-1',
              tipo: 'tratativa_lgpd',
              status: 'em_tratamento',
              detalhes: 'Validando cadastro.',
              responsavelId: 'usuario-admin-1',
              criadoEm: '2026-07-22T11:00:00.000Z'
            }
          ]
        })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            protocolo: 'LGPD-123',
            pacienteId: 'paciente-1',
            usuarioPacienteId: 'usuario-paciente-1',
            tipo: 'retificacao',
            status: 'recebida',
            detalhes: 'Atualizar telefone cadastrado.',
            abertoEm: '2026-07-22T10:00:00.000Z',
            atualizadoEm: '2026-07-22T10:00:00.000Z'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 25
      })
    });
  });
  await page.route('**/api/operacoes/lgpd/solicitacoes/LGPD-123/status**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        protocolo: 'LGPD-123',
        pacienteId: 'paciente-1',
        usuarioPacienteId: 'usuario-paciente-1',
        tipo: 'retificacao',
        status: 'em_tratamento',
        detalhes: 'Atualizar telefone cadastrado.',
        abertoEm: '2026-07-22T10:00:00.000Z',
        atualizadoEm: '2026-07-22T11:00:00.000Z',
        responsavelId: 'usuario-admin-1',
        ultimaTratativa: 'Em atendimento.'
      })
    });
  });
  await page.route(/\/api\/operacoes\/lgpd\/eventos-google(\?|$)/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ aguardando: 0, total: 0, depoisDe: null, proxima: null, itens: [] }) })
  );

  await page.route('**/api/operacoes/lgpd/retencao', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        versao: '2026-10',
        geradoEm: '2026-07-23T12:00:00.000Z',
        politicas: [
          {
            id: 'auditoria_operacional',
            rotulo: 'Auditoria operacional',
            entidade: 'user_action_logs',
            campoData: 'criadoEm',
            diasRetencao: 3650,
            acao: 'arquivar_exportar',
            baseLegal: 'Obrigacao legal e exercicio regular de direitos',
            descricao: 'Logs sensiveis são preservados por 10 anos antes de arquivo controlado.'
          },
          {
            id: 'outbox_processado',
            rotulo: 'Outbox processado',
            entidade: 'outbox_eventos',
            campoData: 'criadoEm',
            diasRetencao: 180,
            acao: 'excluir',
            baseLegal: 'Minimizacao operacional',
            descricao: 'Eventos processados são elegiveis para limpeza após 180 dias.'
          }
        ],
        resumo: {
          totalVencidos: 11,
          itens: [
            {
              politicaId: 'auditoria_operacional',
              rotulo: 'Auditoria operacional',
              acao: 'arquivar_exportar',
              diasRetencao: 3650,
              corteEm: '2016-07-25T12:00:00.000Z',
              vencidos: 7
            },
            {
              politicaId: 'outbox_processado',
              rotulo: 'Outbox processado',
              acao: 'excluir',
              diasRetencao: 180,
              corteEm: '2026-01-24T12:00:00.000Z',
              vencidos: 4
            }
          ]
        }
      })
    });
  });
  await page.route('**/api/operacoes/lgpd/retencao/programar', async (route) => {
    programouRetencao = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        protocolo: 'RET-20260723120000',
        status: 'programada',
        programadoEm: '2026-07-23T12:00:00.000Z',
        totalItensVencidos: 11,
        resumo: {
          totalVencidos: 11,
          itens: []
        }
      })
    });
  });
  return {
    requisitouCsvLgpd: () => requisitouCsvLgpd,
    aplicouPlanoAssinatura: () => aplicouPlanoAssinatura,
    programouRetencao: () => programouRetencao,
    atualizouFlags: () => atualizouFlags
  };
}

test.describe('login do console', () => {
  test('envia as credenciais e respeita o destino da sessao', async ({ page }) => {
    await login(page);
  });

  test('recupera senha sem expor configuracao tecnica', async ({ page }) => {
    let payloadRecuperacao;
    await page.route('**/api/auth/recuperar-senha', async (route) => {
      payloadRecuperacao = route.request().postDataJSON();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Se o email estiver cadastrado, enviaremos as instruções.' })
      });
    });

    await page.goto('/esqueci-senha');
    await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible();
    await expect(page.locator('input')).toHaveCount(1);
    await expect(page.getByText('API', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Tenant', { exact: true })).toHaveCount(0);
    await page.getByLabel('Email').fill(credenciais.email);
    await page.getByRole('button', { name: 'Enviar link' }).click();

    await expect(page.locator('form').getByRole('status')).toContainText('Se os dados estiverem corretos, enviaremos um link de redefinição de senha.');
    expect(payloadRecuperacao).toEqual({ email: credenciais.email });
  });
});

test.describe('console operacional', () => {
  test.beforeEach(async ({ page }) => {
    await prepararSessaoConsoleMockada(page);
  });

  for (const rota of rotas) {
    test(`${rota.caminho} renderiza sem regressao visual`, async ({ page }, testInfo) => {
      await page.goto(rota.caminho);
      await expect(page.getByRole('heading', { level: 1, name: rota.titulo })).toHaveCount(1);
      await expect(page.getByText('OctaClin').first()).toBeVisible();
      await expect(page.getByText('Console clínico')).toBeVisible();

      const mobile = testInfo.project.name === 'mobile-chromium';
      if (mobile) await page.locator('summary').filter({ hasText: 'Módulos' }).click();
      const navegacao = page.getByRole('navigation', {
        name: mobile ? 'Módulos do console no celular' : 'Módulos do console',
        exact: true
      });
      for (const rotulo of rotulosMenu) {
        await expect(navegacao.getByRole('link', { name: rotulo })).toBeVisible();
      }
      for (const rotulo of rotulosForaMenuDiario) {
        await expect(navegacao.getByRole('link', { name: rotulo })).toHaveCount(0);
      }

      if (rota.caminho === '/dashboard') {
        await expect(page.getByRole('link', { name: 'Agendar' })).toHaveAttribute('href', '/agenda#novo-agendamento');
        await expect(page.getByRole('link', { name: 'Novo paciente' })).toHaveAttribute('href', '/pacientes/novo');
        await expect(page.getByRole('button', { name: /^Notificações/ })).toBeVisible();
        await page.getByRole('button', { name: /^Abrir menu da conta/ }).click();
        await expect(page.getByText('Clínica Carla')).toBeVisible();
      }

      await expect(page.locator('body')).not.toContainText('__NEXT_ERROR__');
      await expect(page.locator('body')).not.toContainText('Application error');
      await assertSemOverflowHorizontal(page);

      const nomeArquivo = `${testInfo.project.name}-${rota.caminho.replace('/', '') || 'home'}.png`;
      const screenshot = await page.screenshot({ fullPage: true });
      await testInfo.attach(nomeArquivo, { body: screenshot, contentType: 'image/png' });
    });
  }
});

async function prepararDashboardMockado(page, { googleConectado = true, habilitarFollowups = false } = {}) {
  let remarcouConsulta = false;
  let cancelouConsulta = false;
  let liberouBloqueio = false;
  const consultasAgenda = [
    {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      pacienteNome: 'Ana Souza',
      profissionalId: 'profissional-1',
      profissionalNome: 'Dra. Carla',
      titulo: 'Consulta inicial',
      inicioEm: '2026-07-22T13:00:00.000Z',
      fimEm: '2026-07-22T14:00:00.000Z',
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      local: 'Online',
      notificacoes: {},
      payload: {},
      criadoEm: '2026-07-20T10:00:00.000Z',
      atualizadoEm: '2026-07-20T10:00:00.000Z'
    },
    {
      id: 'consulta-2',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-2',
      pacienteNome: 'Bruno Lima',
      profissionalId: 'profissional-1',
      profissionalNome: 'Dra. Carla',
      titulo: 'Retorno',
      inicioEm: '2026-07-23T13:00:00.000Z',
      fimEm: '2026-07-23T13:30:00.000Z',
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {},
      criadoEm: '2026-07-20T10:00:00.000Z',
      atualizadoEm: '2026-07-20T10:00:00.000Z'
    }
  ];
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/dashboard'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autenticado: true,
        apiUrl: 'http://localhost:3001',
        tenantSlug: 'clinica-carla',
        email: 'dra.carla@octaclin.local',
        expiraEm: '2026-07-22T15:00:00.000Z',
        papel: 'Professional',
        permissoes: [
          'dashboard.ler',
          'agenda.consultas.ler',
          'agenda.consultas.criar',
          ...(habilitarFollowups ? ['automacoes.gerenciar'] : []),
          'agenda.financeiro.ler',
          'pacientes.listar',
          'pacientes.gerenciar',
          'questionarios.ler',
          'comunicacoes.mensagens.ler'
        ],
        destinoInicial: '/dashboard'
      })
    });
  });

  await page.route('**/api/agenda/consultas', async (route) => {
    if (route.request().method() === 'POST') {
      const consulta = {
        id: 'consulta-3',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        pacienteNome: 'Ana Souza',
        profissionalId: 'profissional-1',
        profissionalNome: 'Dra. Carla',
        titulo: 'Consulta - Ana Souza',
        inicioEm: '2026-07-24T13:00:00.000Z',
        fimEm: '2026-07-24T14:00:00.000Z',
        timezone: 'America/Sao_Paulo',
        status: 'agendada',
        notificacoes: {},
        payload: {},
        criadoEm: '2026-07-22T10:00:00.000Z',
        atualizadoEm: '2026-07-22T10:00:00.000Z'
      };
      consultasAgenda.unshift(consulta);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(consulta) });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(consultasAgenda)
    });
  });

  let politicaFollowups = { ativo: false, etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }], versao: 0, configurado: false, consultasHerdando: 2 };
  await page.route('**/api/agenda/followups/padrao', async (route) => {
    if (route.request().method() === 'PUT') {
      politicaFollowups = { ...politicaFollowups, ...route.request().postDataJSON(), versao: politicaFollowups.versao + 1, configurado: true };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(politicaFollowups) });
  });

  await page.route('**/api/agenda/followups/previa', async (route) => {
    const dados = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(dados.etapas.map((etapa, indice) => ({ indice, envioEm: new Date(Date.parse(dados.inicioEm) - (indice + 1) * 86400000).toISOString(), condicao: etapa.condicao }))) });
  });

  await page.route('**/api/agenda/consultas/*/followups', async (route) => {
    const consultaId = new URL(route.request().url()).pathname.split('/')[4];
    const consulta = consultasAgenda.find((item) => item.id === consultaId);
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ consultaId, inicioEm: consulta?.inicioEm, timezone: consulta?.timezone ?? 'America/Sao_Paulo', origem: 'padrao', ativo: false, etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }], versao: 0, configurado: false, quantidade: 1, saldo: 30, futuras: [], historico: [] }) });
  });

  await page.route('**/api/agenda/consultas/consulta-1', async (route) => {
    const consulta = consultasAgenda.find((item) => item.id === 'consulta-1');
    if (route.request().method() === 'PATCH') {
      remarcouConsulta = true;
      Object.assign(consulta, {
        inicioEm: '2026-07-24T13:30:00.000Z',
        fimEm: '2026-07-24T14:15:00.000Z',
        status: 'reagendada',
        local: 'Sala 2',
        atualizadoEm: '2026-07-22T12:00:00.000Z',
        notificacoes: { googleCalendar: { sincronizado: true } }
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(consulta) });
      return;
    }
    await route.fallback();
  });

  await page.route('**/api/agenda/consultas/consulta-1/desfecho', async (route) => {
    const consulta = consultasAgenda.find((item) => item.id === 'consulta-1');
    const dados = route.request().postDataJSON();
    if (route.request().method() === 'POST' && dados.status === 'cancelada') {
      cancelouConsulta = true;
      Object.assign(consulta, {
        status: 'cancelada',
        notificacoes: { googleCalendar: { sincronizado: true } },
        payload: { historico: [{ acao: 'cancelada', origem: 'octaclin' }] }
      });
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(consulta) });
      return;
    }
    await route.fallback();
  });

  await page.route('**/api/agenda/agendamento-publico', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });

  await page.route('**/api/agenda/solicitacoes', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ itens: [], total: 0 })
    });
  });

  await page.route('**/api/agenda/financeiro/recebimentos**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        inicioEm: '2026-07-01T00:00:00.000Z',
        fimEm: '2026-07-31T23:59:59.000Z',
        consultas: 2,
        recebidoCentavos: 18000,
        pendenteCentavos: 18000,
        isentas: 0,
        pacotesRecebidoCentavos: 0,
        pacotesPendenteCentavos: 0,
        performance: {
          totalConsultas: 4,
          concluidas: 3,
          faltas: 1,
          canceladas: 1,
          taxaComparecimentoPercentual: 75,
          taxaFaltaPercentual: 25,
          taxaCancelamentoPercentual: 25,
          ticketMedioRecebidoCentavos: 18000
        },
        comparacaoPeriodoAnterior: {
          inicioEm: '2026-06-01T00:00:00.000Z',
          fimEm: '2026-06-30T23:59:59.999Z',
          consultas: 2,
          recebidoCentavos: 12000,
          pendenteCentavos: 0,
          isentas: 0,
          pacotesRecebidoCentavos: 0,
          pacotesPendenteCentavos: 0,
          performance: {
            totalConsultas: 2,
            concluidas: 2,
            faltas: 0,
            canceladas: 0,
            taxaComparecimentoPercentual: 60,
            taxaFaltaPercentual: 40,
            taxaCancelamentoPercentual: 0,
            ticketMedioRecebidoCentavos: 12000
          }
        },
        porProfissional: [{
          profissionalId: 'profissional-1',
          profissionalNome: 'Dra. Carla',
          consultas: 2,
          recebidoCentavos: 18000,
          pendenteCentavos: 18000,
          isentas: 0,
          performance: {
            totalConsultas: 4,
            concluidas: 3,
            faltas: 1,
            canceladas: 1,
            taxaComparecimentoPercentual: 75,
            taxaFaltaPercentual: 25,
            taxaCancelamentoPercentual: 25,
            ticketMedioRecebidoCentavos: 18000
          }
        }]
      })
    });
  });

  await page.route('**/api/agenda/google/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conectado: googleConectado })
    });
  });

  await page.route('**/api/agenda/feed*', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        ...consultasAgenda.filter((consulta) => consulta.status === 'agendada' || consulta.status === 'reagendada').map((consulta) => ({ ...consulta, tipo: 'consulta' })),
        {
          id: 'bloqueio-google-1',
          tipo: 'google_indisponivel',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-24T15:00:00.000Z',
          fimEm: '2026-07-24T16:00:00.000Z',
          rotulo: 'Indisponível'
        },
        ...(!liberouBloqueio ? [{
          id: 'bloqueio-manual-1',
          tipo: 'bloqueio_manual',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-24T16:00:00.000Z',
          fimEm: '2026-07-24T17:00:00.000Z',
          rotulo: 'Reunião clínica'
        }] : [])
      ])
    });
  });

  await page.route('**/api/agenda/bloqueios-manuais/bloqueio-manual-1', async (route) => {
    if (route.request().method() !== 'DELETE') {
      await route.fallback();
      return;
    }
    liberouBloqueio = true;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id: 'bloqueio-manual-1' })
    });
  });

  await page.route('**/api/pacientes**', async (route) => {
    const parametros = new URL(route.request().url()).searchParams;
    const pacientes = [
      {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nome: 'Ana Souza',
        contato: '11999990000',
        statusAdesao: 'risco',
        prioridadeAcompanhamento: { faixa: 'alta', origem: 'calculado', scoreCalculado: 82, calculadoEm: '2026-07-21T10:00:00.000Z' },
        ultimoCheckinEm: '2026-07-21T12:00:00.000Z',
        ultimaConsultaConcluidaEm: '2026-07-10T12:00:00.000Z',
        proximaConsultaEm: '2026-07-31T12:00:00.000Z',
        criadoEm: '2026-07-21T10:00:00.000Z'
      },
      {
        id: 'paciente-2',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nome: 'Bruno Lima',
        contato: '11988880000',
        statusAdesao: 'em_acompanhamento',
        prioridadeAcompanhamento: { faixa: 'baixa', origem: 'calculado', scoreCalculado: 34, calculadoEm: '2026-07-21T10:00:00.000Z' },
        criadoEm: '2026-07-18T10:00:00.000Z'
      }
    ].filter((paciente) => {
      if (parametros.get('risco') === 'alto' && paciente.prioridadeAcompanhamento?.faixa !== 'alta') return false;
      if (parametros.get('semProximaConsulta') === 'true' && paciente.proximaConsultaEm) return false;
      return true;
    });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: pacientes,
        total: pacientes.length
      })
    });
  });

  await page.route('**/api/profissionais**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'profissional-1',
            tenantId: 'tenant-1',
            nome: 'Dra. Carla',
            email: 'dra.carla@octaclin.local',
            especialidade: 'Nutrologia',
            criadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 1
      })
    });
  });

  await page.route('**/api/questionarios**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'questionario-1',
            tenantId: 'tenant-1',
            profissionalId: 'profissional-1',
            titulo: 'Check-in semanal',
            status: 'publicado',
            versao: 2,
            criadoEm: '2026-07-10T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          },
          {
            id: 'questionario-2',
            tenantId: 'tenant-1',
            profissionalId: 'profissional-1',
            titulo: 'Pre-consulta',
            status: 'rascunho',
            versao: 1,
            criadoEm: '2026-07-10T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 2
      })
    });
  });

  await page.route('**/api/comunicacoes/mensagens', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'mensagem-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          status: 'recebido',
          payload: { texto: 'Dra., posso trocar o horário?' },
          criadoEm: '2026-07-22T11:30:00.000Z'
        },
        {
          id: 'mensagem-2',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-2',
          status: 'falhou',
          erro: 'Template pendente',
          payload: {},
          criadoEm: '2026-07-22T10:30:00.000Z'
        }
      ])
    });
  });

  return {
    remarcouConsulta: () => remarcouConsulta,
    cancelouConsulta: () => cancelouConsulta,
    liberouBloqueio: () => liberouBloqueio
  };
}

async function prepararProntuarioMockado(page, {
  permissoesExtras = [],
  permissoesRemovidas = [],
  papel = 'Professional',
  profissionalResponsavelId = 'profissional-1',
  falhaMateriais = false,
  falhaEvolucoes = false,
  falhaLeituraLongitudinal = false,
  resumoExamesInicial = {
    status: 'disponivel', coletasAnalisadas: 0, limiteColetas: 100, historicoTruncado: false,
    gruposAnalisados: 0, gruposNomeLivre: 0, semClassificacao: 0,
    duplicadosNaUltimaColeta: 0, totalForaFaixa: 0, itensLimitados: false, itens: []
  },
  atrasoVersaoHistoricaMs = 0,
  statusPortalInicial = 'convite_pendente'
} = {}) {
  let criouEvolucao = false;
  let criouTarefa = false;
  let criouMaterial = false;
  let enviouMaterial = false;
  let condutas = [];
  let anexos = [];
  let documentos = [];
  let corpoDocumentoEmitido = null;
  let previaDocumento = null;
  let leiturasPreviasDocumento = 0;
  let modeloEvolucaoCriado = null;
  let itemBibliotecaCondutaCriado = null;
  let statusPortal = statusPortalInicial;
  let revogouConvite = false;
  let desativouContaAcesso = false;
  let solicitacoesEliminacaoLgpd = 0;
  let leiturasMateriais = 0;
  let leiturasAnexos = 0;
  let leiturasProfissionais = 0;
  let leiturasEvolucoes = 0;
  let leiturasTarefas = 0;
  let leiturasLongitudinais = 0;
  let resumoExames = resumoExamesInicial;
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: papel, domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/dashboard'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/pacientes/paciente-1', async (route) => {
    if (route.request().method() !== 'GET') return route.fallback();
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      id: 'paciente-1', nome: 'Ana Souza', dataNascimento: '1990-04-12'
    }) });
  });

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autenticado: true,
        apiUrl: 'http://localhost:3001',
        tenantSlug: 'clinica-carla',
        email: 'dra.carla@octaclin.local',
        expiraEm: '2026-07-22T15:00:00.000Z',
        papel,
        permissoes: [
          'dashboard.ler',
          'pacientes.listar',
          'pacientes.ler',
          'pacientes.gerenciar',
          'materiais.ler',
          'materiais.gerenciar',
          'agenda.consultas.ler',
          'agenda.consultas.criar',
          'questionarios.ler',
          'comunicacoes.mensagens.ler',
          ...permissoesExtras
        ].filter((permissao) => !permissoesRemovidas.includes(permissao)),
        destinoInicial: '/dashboard'
      })
    });
  });

  let overridePrioridade = null;
  let falhaOverridePrioridade = null;

  function respostaPrioridadeAtual() {
    const overrideAtivo = overridePrioridade && new Date(overridePrioridade.expiraEm) > new Date('2026-07-21T10:00:00.000Z');
    return {
      pacienteId: 'paciente-1',
      versaoFormula: '1.1.0',
      calculadoEm: '2026-07-21T10:00:00.000Z',
      valorCalculado: { score: 82, faixa: 'alta', fatores: [{ codigo: 'faltas_recentes', pontos: 60, quantidade: 2 }] },
      valorEfetivo: overrideAtivo ? { faixa: overridePrioridade.faixa, origem: 'override' } : { faixa: 'alta', origem: 'calculado' },
      override: overrideAtivo
        ? {
            faixa: overridePrioridade.faixa,
            codigoMotivo: overridePrioridade.codigoMotivo,
            expiraEm: overridePrioridade.expiraEm,
            criadoEm: '2026-07-21T10:00:00.000Z',
            atorUsuarioId: 'usuario-profissional-1'
          }
        : undefined
    };
  }

  await page.route('**/api/pacientes/paciente-1/prioridade-acompanhamento', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(respostaPrioridadeAtual()) });
  });

  await page.route('**/api/pacientes/paciente-1/prioridade-acompanhamento/override', async (route) => {
    const requisicao = route.request();
    if (requisicao.method() === 'POST') {
      if (falhaOverridePrioridade) {
        await route.fulfill({
          status: falhaOverridePrioridade.status,
          contentType: 'application/json',
          body: JSON.stringify({ mensagem: falhaOverridePrioridade.mensagem })
        });
        return;
      }
      const corpo = requisicao.postDataJSON();
      overridePrioridade = { faixa: corpo.faixa, codigoMotivo: corpo.codigoMotivo, expiraEm: corpo.expiraEm };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(respostaPrioridadeAtual()) });
      return;
    }
    if (requisicao.method() === 'DELETE') {
      overridePrioridade = null;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(respostaPrioridadeAtual()) });
      return;
    }
    await route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Método inesperado.' }) });
  });

  await page.route('**/api/pacientes/paciente-1/gestacoes**', async route => {
    await route.fulfill({ status: 200,contentType: 'application/json',body: JSON.stringify({ itens: [],proximoCursor: null }) });
  });

  await page.route('**/api/pacientes/paciente-1/perfil-cadastro', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        identificacao: { nomeUso: 'Ana', sexo: 'feminino', condicaoBiologica: 'nao_gestante' },
        contato: { email: 'ana@example.com', ddi: '+55', celular: '11999999999', canalPreferido: 'email' },
        operacao: { categoria: 'Acompanhamento', tags: ['retorno'] }
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/perfil-cadastro/qualidade-acesso', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        percentualPreenchido: 68,
        secoes: [
          { secao: 'identificacao', titulo: 'Identificação', camposFaltantes: [], preenchidos: 5, total: 5 },
          { secao: 'contato', titulo: 'Contato e endereço', camposFaltantes: ['CEP', 'Endereco', 'Bairro', 'Cidade', 'Estado', 'Instagram'], preenchidos: 4, total: 10 },
          { secao: 'operacao', titulo: 'Operação', camposFaltantes: ['Origem'], preenchidos: 2, total: 3 }
        ],
        possiveisDuplicidades: [
          { pacienteId: 'paciente-2', nome: 'Ana Souza homonima', motivos: ['nome_e_nascimento'] },
          { pacienteId: 'paciente-3', nome: 'Ana Souza sem nascimento', motivos: ['nome'] }
        ],
        acessoPortal: {
          status: statusPortal,
          email: 'ana@example.com',
          conviteId: 'convite-1',
          conviteCriadoEm: '2026-08-10T10:00:00.000Z',
          conviteExpiraEm: '2026-08-17T10:00:00.000Z',
          canalPreferido: 'email',
          preferencias: { email: true, whatsapp: false, canalPreferido: 'email', horarioPermitido: { inicio: '08:00', fim: '20:00', timezone: 'America/Sao_Paulo' } },
          aceites: []
        }
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/convites-acesso', async (route) => {
    if (route.request().method() === 'DELETE') {
      statusPortal = 'convite_revogado';
      revogouConvite = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ conviteId: 'convite-1', revogadoEm: '2026-08-14T12:00:00.000Z' }) });
      return;
    }
    await route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ message: 'Metodo inesperado.' }) });
  });

  await page.route('**/api/pacientes/paciente-1/conta-acesso/desativacao', async (route) => {
    desativouContaAcesso = true;
    statusPortal = 'acesso_desativado';
    await route.fulfill({ status: 204 });
  });

  await page.route('**/api/pacientes/paciente-1/lgpd/solicitacao-eliminacao', async (route) => {
    solicitacoesEliminacaoLgpd += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ status: 'RETENTION_HELD', retentionUntil: '2046-08-10T10:00:00.000Z', retentionReason: 'prontuario_clinico_20_anos' })
    });
  });

  await page.route('**/api/profissionais**', async (route) => {
    leiturasProfissionais += 1;
    const profissional = {
      id: 'profissional-1',
      tenantId: 'tenant-1',
      usuarioId: 'usuario-profissional-1',
      nome: 'Dra. Carla',
      especialidade: 'Nutrologia',
      criadoEm: '2026-07-20T10:00:00.000Z'
    };
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(new URL(route.request().url()).pathname.endsWith('/profissional-1')
        ? profissional
        : { itens: [profissional], total: 1 })
    });
  });

  // Biblioteca de condutas (PB-23): um item ja existente por padrao, para os
  // testes de "aplicar" nao dependerem de round-trip de criacao; testes que
  // exercitam "salvar na biblioteca" capturam o corpo em
  // `itemBibliotecaCondutaCriado`.
  await page.route('**/api/biblioteca-condutas*', async (route) => {
    if (route.request().method() === 'POST') {
      itemBibliotecaCondutaCriado = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'biblioteca-conduta-nova',
          nome: itemBibliotecaCondutaCriado.nome,
          tipo: itemBibliotecaCondutaCriado.tipo,
          tamanhoConteudo: itemBibliotecaCondutaCriado.conteudo.length
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'biblioteca-conduta-1',
            nome: 'Orientação pós-consulta padrão',
            tipo: 'orientacao',
            tamanhoConteudo: 40,
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 100
      })
    });
  });
  await page.route('**/api/biblioteca-condutas/biblioteca-conduta-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'biblioteca-conduta-1',
        nome: 'Orientação pós-consulta padrão',
        tipo: 'orientacao',
        tamanhoConteudo: 40,
        conteudo: 'Manter hidratacao e retornar em 30 dias caso persista.'
      })
    });
  });

  // PB-24 (Fase 275): seletor opcional "Vincular a consulta" nas 4 telas de
  // criacao; sem consultas recentes no cenario padrao dos mocks.
  await page.route('**/api/pacientes/paciente-1/consultas-recentes', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });

  await page.route('**/api/pacientes/paciente-1/condutas-terapeuticas**', async (route) => {
    const requisicao = route.request();
    const url = new URL(requisicao.url());
    const partes = url.pathname.split('/').filter(Boolean);
    const acao = partes.at(-1);
    const resposta = () => ({
      id: 'conduta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      tipo: 'orientacao',
      arquivadaEm: condutas[0]?.arquivadaEm,
      versoes: condutas[0]?.versoes ?? []
    });

    if (requisicao.method() === 'GET') {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(condutas.map(() => resposta())) });
      return;
    }

    if (requisicao.method() === 'POST' && acao === 'condutas-terapeuticas') {
      const entrada = requisicao.postDataJSON();
      condutas = [{
        id: 'conduta-1',
        arquivadaEm: undefined,
        versoes: [{
          id: 'conduta-versao-1', numero: 1, estado: 'rascunho', titulo: entrada.titulo,
          conteudo: entrada.conteudo, validadeInicio: entrada.validadeInicio, validadeFim: entrada.validadeFim
        }]
      }];
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(resposta()) });
      return;
    }

    if (requisicao.method() === 'POST' && condutas.length) {
      if (acao === 'publicacao') condutas[0].versoes[0].estado = 'publicada';
      if (acao === 'nova-versao') {
        const publicada = condutas[0].versoes.find((versao) => versao.estado === 'publicada');
        condutas[0].versoes.unshift({
          ...publicada, id: 'conduta-versao-2', numero: 2, estado: 'rascunho'
        });
      }
      if (acao === 'arquivamento') condutas[0].arquivadaEm = '2026-08-13T12:00:00.000Z';
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(resposta()) });
      return;
    }

    await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ message: 'Rota mockada nao encontrada.' }) });
  });

  await page.route('**/api/pacientes/paciente-1/prontuario/timeline**', async (route) => {
    const parametros = new URL(route.request().url()).searchParams;
    const tipo = parametros.get('tipo');
    const responsavelId = parametros.get('responsavelId');
    const itens = [
      {
        id: 'plano-versao-1',
        tipo: 'plano_alimentar_publicado',
        titulo: 'Plano alimentar publicado',
        data: '2026-07-23T18:00:00.000Z',
        status: 'publicado',
        origem: 'Plano alimentar',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'avaliacao-1',
        tipo: 'avaliacao_antropometrica',
        titulo: 'Avaliação antropométrica',
        data: '2026-07-23T17:00:00.000Z',
        status: 'registrada',
        origem: 'Antropometria',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'consulta-pagamento:consulta-1',
        tipo: 'evento_financeiro',
        titulo: 'Pagamento de consulta',
        data: '2026-07-23T16:00:00.000Z',
        status: 'pago',
        origem: 'Financeiro',
        responsavelId: 'profissional-1'
      },
      {
        id: 'documento-1',
        tipo: 'documento_emitido',
        titulo: 'Relatório de alta emitido',
        data: '2026-07-23T15:00:00.000Z',
        status: 'emitido',
        origem: 'Documentos',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'anexo-1',
        tipo: 'anexo_confirmado',
        titulo: 'Anexo clínico confirmado',
        data: '2026-07-23T14:00:00.000Z',
        status: 'confirmado',
        origem: 'Anexos',
        responsavelId: 'profissional-1'
      },
      {
        id: 'exame-1',
        tipo: 'exame_laboratorial',
        titulo: 'Coleta de exames laboratoriais',
        data: '2026-07-23T13:00:00.000Z',
        status: 'registrada',
        origem: 'Exames laboratoriais',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'foto-1',
        tipo: 'evolucao_fotografica',
        titulo: 'Série fotográfica clínica',
        data: '2026-07-23T12:00:00.000Z',
        status: 'registrada',
        origem: 'Evolucao fotografica',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'evolucao-1',
        tipo: 'evolucao_clinica',
        titulo: 'Ajuste de conduta',
        data: '2026-07-22T18:00:00.000Z',
        status: 'ajuste_plano',
        origem: 'Prontuario',
        responsavelId: 'profissional-1',
        autorUsuarioId: 'usuario-profissional-1'
      },
      {
        id: 'mensagem-1',
        tipo: 'mensagem',
        titulo: 'Mensagem recebida',
        data: '2026-07-22T16:00:00.000Z',
        status: 'recebido',
        origem: 'Comunicacoes',
        autorUsuarioId: 'usuario-paciente-1'
      },
      {
        id: 'consulta-1',
        tipo: 'consulta',
        titulo: 'Consulta de retorno',
        data: '2026-07-22T13:00:00.000Z',
        status: 'agendada',
        origemId: 'consulta-1'
      },
      {
        id: 'resposta-1',
        tipo: 'resposta_formulario',
        titulo: 'Resposta de Check-in semanal',
        data: '2026-07-21T15:00:00.000Z',
        status: 'finalizado',
        origem: 'Formularios',
        autorUsuarioId: 'usuario-paciente-1'
      },
      {
        id: 'envio-1',
        tipo: 'formulario',
        titulo: 'Formulário',
        data: '2026-07-20T13:00:00.000Z',
        status: 'enviado'
      }
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: itens.filter((item) => (!tipo || item.tipo === tipo)
          && (!responsavelId || item.responsavelId === responsavelId))
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/prontuario', async (route) => {
    const eventos = [
      ...(criouTarefa
        ? [
            {
              id: 'tarefa-1',
              tipo: 'tarefa_acompanhamento',
              titulo: 'Beber agua no período da tarde',
              descricao: 'Meta diária de 1 litro entre 13h e 18h.',
              data: '2026-07-29T18:00:00.000Z',
              status: 'pendente'
            }
          ]
        : []),
      ...(criouEvolucao
        ? [
            {
              id: 'evolucao-1',
              tipo: 'evolucao_clinica',
              titulo: 'Conduta ajustada',
              descricao: 'Aumentar ingestao de agua no período da tarde.',
              data: '2026-07-22T18:00:00.000Z',
              status: 'ajuste_plano'
            }
          ]
        : []),
      {
        id: 'mensagem-1',
        tipo: 'mensagem',
        titulo: 'Mensagem recebida',
        descricao: 'Estou com duvida no plano.',
        data: '2026-07-22T16:00:00.000Z',
        status: 'recebido'
      },
      {
        id: 'consulta-1',
        tipo: 'consulta',
        titulo: 'Consulta de retorno',
        descricao: 'Online',
        // Relativa, como os outros fixtures deste arquivo ja fazem. Esta e a
        // consulta que o prontuario destaca como proxima, e `proximaConsulta`
        // so considera `data >= Date.now()`: com data escrita a mao o fixture
        // passa ate o instante escrito e reprova para sempre depois dele. Foi o
        // que `2026-09-22T13:00:00.000Z` fez ao virar as 13:00 UTC, derrubando
        // tres testes deste bloco em desktop e mobile, em `main` e em todo PR
        // aberto, sem diff nenhum ter mudado.
        data: dataFuturaIso(1),
        status: 'agendada'
      },
      {
        id: 'consulta-0',
        tipo: 'consulta',
        titulo: 'Primeira consulta',
        descricao: 'Presencial',
        data: '2026-07-15T13:00:00.000Z',
        status: 'concluida',
        origemId: 'consulta-0'
      },
      {
        id: 'resposta-1',
        tipo: 'resposta_formulario',
        titulo: 'Resposta de Check-in semanal',
        descricao: 'Score final 74.5',
        data: '2026-07-21T15:00:00.000Z',
        status: 'finalizado'
      },
      {
        id: 'envio-1',
        tipo: 'formulario',
        titulo: 'Check-in semanal',
        descricao: 'Expira em 2026-07-25T13:00:00.000Z',
        data: '2026-07-20T13:00:00.000Z',
        status: 'enviado'
      }
    ];

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        paciente: {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          profissionalResponsavelId,
          nome: 'Ana Souza',
          contato: 'ana@example.com',
          dataNascimento: '1990-04-12',
          statusAdesao: 'risco',
          ultimoCheckinEm: '2026-07-21T10:00:00.000Z',
          criadoEm: '2026-07-01T10:00:00.000Z',
          atualizadoEm: '2026-07-21T10:00:00.000Z'
        },
        resumo: {
          consultas: 1,
          formulariosPendentes: 1,
          respostas: 1,
          checkinsRapidos: 1,
          mensagens: 1,
          evolucoes: criouEvolucao ? 1 : 0,
          tarefasPendentes: criouTarefa ? 1 : 0,
          ultimoAtendimento: {
            consultaId: 'consulta-0',
            titulo: 'Primeira consulta',
            concluidaEm: '2026-07-15T13:00:00.000Z'
          },
          planoAtual: {
            planoId: 'plano-1',
            versaoId: 'plano-versao-2',
            numeroVersao: 2,
            publicadaEm: '2026-07-23T18:00:00.000Z'
          },
          tarefaVencida: {
            tarefaId: 'tarefa-vencida',
            titulo: 'Revisar exames pendentes',
            vencimentoEm: '2026-07-19T13:00:00.000Z'
          },
          falhaComunicacao: {
            mensagemId: 'mensagem-falha',
            registradaEm: '2026-07-22T16:00:00.000Z'
          },
          indicadoresRecentes: [
            { tipo: 'adesao', valor: '85%', fonte: 'Registro de habitos', registradoEm: '2026-07-21T18:00:00.000Z' },
            { tipo: 'sintomas', valor: 'Sono leve', fonte: 'Registro de habitos', registradoEm: '2026-07-21T18:00:00.000Z' }
          ],
          proximaConduta: {
            tipo: 'falha_comunicacao',
            titulo: 'Revisar falha de comunicação',
            descricao: 'Uma mensagem para este paciente não foi entregue.',
            destino: 'mensagens',
            referenciaId: 'mensagem-falha',
            dataReferencia: '2026-07-22T16:00:00.000Z'
          },
          ultimoEventoEm: criouTarefa
            ? '2026-07-29T18:00:00.000Z'
            : criouEvolucao
              ? '2026-07-22T18:00:00.000Z'
              : '2026-07-22T16:00:00.000Z',
          leituraClinica: {
            deltaUltimaAvaliacao: [],
            deltaDesdeInicio: [],
            examesForaFaixa: resumoExames,
            condutasVencendo: []
          },
          preparacaoConsulta: {
            desdeAtendimentoEm: '2026-07-15T13:00:00.000Z',
            novaAvaliacaoAntropometrica: false,
            checkinsRegistrados: 2,
            formulariosRespondidos: 1,
            mensagensRecebidas: 1,
            escolhasSubstituicao: 3
          }
        },
        linhaDoTempo: eventos
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        avaliacoes: [
          {
            id: 'avaliacao-2', pacienteId: 'paciente-1', avaliadaEm: '2026-07-21', protocolo: 'nenhum',
            medidas: { pesoKg: 68.2, alturaCm: 165 },
            resultado: { imc: 25.05, protocoloAplicado: 'nenhum', avisos: [] },
            criadoEm: '2026-07-21T13:00:00.000Z'
          },
          {
            id: 'avaliacao-1', pacienteId: 'paciente-1', avaliadaEm: '2026-06-21', protocolo: 'nenhum',
            medidas: { pesoKg: 70.4, alturaCm: 165 },
            resultado: { imc: 25.86, protocoloAplicado: 'nenhum', avisos: [] },
            criadoEm: '2026-06-21T13:00:00.000Z'
          }
        ],
        deltaUltimas: [{ campo: 'pesoKg', anterior: 70.4, atual: 68.2, variacao: -2.2 }]
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/leitura-longitudinal', async (route) => {
    leiturasLongitudinais += 1;
    if (falhaLeituraLongitudinal) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Leitura temporariamente indisponível.' }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      eventos: [
        {
          id: 'envio-historico-1', tipo: 'questionario', data: '2026-07-20T12:00:00.000Z',
          origem: 'Resposta de formulário', titulo: 'Questionário semanal v2', versaoQuestionario: 2,
          estruturaIndisponivel: false,
          respostas: [{ perguntaId: 'pergunta-sintese', enunciado: 'Como você relata sua disposição?', valor: 'Boa', estado: 'informada' }]
        },
        {
          id: 'avaliacao-longitudinal-1', tipo: 'antropometria', data: '2026-07-21',
          origem: 'Avaliação antropométrica', protocolo: 'nenhum',
          medidas: { pesoKg: 68.2, alturaCm: 165 }, resultado: { imc: 25.05 }
        }
      ],
      truncado: { questionarios: false, antropometria: false }
    }) });
  });

  // Modelos de evolucao (PB-15): um modelo da clinica ja existente por
  // padrao, para os testes de "aplicar" nao dependerem de round-trip de
  // criacao; testes que exercitam "salvar como modelo" capturam o corpo
  // enviado em `modeloEvolucaoCriado`.
  await page.route('**/api/evolucoes/modelos*', async (route) => {
    if (route.request().method() === 'POST') {
      modeloEvolucaoCriado = route.request().postDataJSON();
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'modelo-evolucao-novo',
          nome: modeloEvolucaoCriado.nome,
          origem: modeloEvolucaoCriado.origem,
          tipo: modeloEvolucaoCriado.tipo ?? 'observacao',
          tamanhoConteudo: modeloEvolucaoCriado.conteudo.length
        })
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'modelo-evolucao-1',
            nome: 'Retorno padrão',
            origem: 'clinica',
            tipo: 'retorno',
            tamanhoConteudo: 30,
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 100
      })
    });
  });
  await page.route('**/api/evolucoes/modelos/modelo-evolucao-1', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'modelo-evolucao-1',
        nome: 'Retorno padrão',
        origem: 'clinica',
        tipo: 'retorno',
        tamanhoConteudo: 30,
        conteudo: 'Paciente relata boa adesao. Orientacoes reforcadas.'
      })
    });
  });

  await page.route('**/api/pacientes/paciente-1/evolucoes', async (route) => {
    if (route.request().method() === 'POST') {
      criouEvolucao = true;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'evolucao-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          autorUsuarioId: 'usuario-profissional-1',
          titulo: 'Conduta ajustada',
          conteudo: 'Aumentar ingestão de água no período da tarde.',
          tipo: 'ajuste_plano',
          visibilidade: 'privada',
          criadoEm: '2026-07-22T18:00:00.000Z',
          atualizadoEm: '2026-07-22T18:00:00.000Z'
        })
      });
      return;
    }

    leiturasEvolucoes += 1;
    if (falhaEvolucoes) {
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'x-request-id': 'req-teste-8f2c4e-0001' },
        body: JSON.stringify({ mensagem: 'Falha sintetica de evoluções.' })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        criouEvolucao
          ? [
              {
                id: 'evolucao-1',
                tenantId: 'tenant-1',
                pacienteId: 'paciente-1',
                autorUsuarioId: 'usuario-profissional-1',
                titulo: 'Conduta ajustada',
                conteudo: 'Aumentar ingestão de água no período da tarde.',
                tipo: 'ajuste_plano',
                visibilidade: 'privada',
                criadoEm: '2026-07-22T18:00:00.000Z',
                atualizadoEm: '2026-07-22T18:00:00.000Z'
              }
            ]
          : []
      )
    });
  });

  await page.route('**/api/pacientes/paciente-1/tarefas-acompanhamento', async (route) => {
    if (route.request().method() === 'POST') {
      criouTarefa = true;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'tarefa-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'usuario-profissional-1',
          titulo: 'Beber agua no período da tarde',
          descricao: 'Meta diária de 1 litro entre 13h e 18h.',
          categoria: 'meta',
          prioridade: 'media',
          status: 'pendente',
          vencimentoEm: '2026-07-29T18:00:00.000Z',
          criadoEm: '2026-07-22T18:00:00.000Z',
          atualizadoEm: '2026-07-22T18:00:00.000Z'
        })
      });
      return;
    }

    leiturasTarefas += 1;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        criouTarefa
          ? [
              {
                id: 'tarefa-1',
                tenantId: 'tenant-1',
                pacienteId: 'paciente-1',
                profissionalId: 'usuario-profissional-1',
                titulo: 'Beber agua no período da tarde',
                descricao: 'Meta diária de 1 litro entre 13h e 18h.',
                categoria: 'meta',
                prioridade: 'media',
                status: 'pendente',
                vencimentoEm: '2026-07-29T18:00:00.000Z',
                criadoEm: '2026-07-22T18:00:00.000Z',
                atualizadoEm: '2026-07-22T18:00:00.000Z'
              }
            ]
          : []
      )
    });
  });

  await page.route('**/api/materiais', async (route) => {
    if (route.request().method() === 'POST') {
      criouMaterial = true;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'material-1',
          tenantId: 'tenant-1',
          criadoPorUsuarioId: 'usuario-profissional-1',
          titulo: 'Guia de hidratação',
          tipo: 'link',
          categoria: 'Habitos',
          resumo: 'Orientacao simples para rotina diaria.',
          url: 'https://example.com/hidratacao',
          ativo: true,
          criadoEm: '2026-07-22T18:00:00.000Z',
          atualizadoEm: '2026-07-22T18:00:00.000Z'
        })
      });
      return;
    }

    leiturasMateriais += 1;
    if (falhaMateriais) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Falha sintetica de materiais.' }) });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        criouMaterial
          ? [
              {
                id: 'material-1',
                tenantId: 'tenant-1',
                criadoPorUsuarioId: 'usuario-profissional-1',
                titulo: 'Guia de hidratação',
                tipo: 'link',
                categoria: 'Habitos',
                resumo: 'Orientacao simples para rotina diaria.',
                url: 'https://example.com/hidratacao',
                ativo: true,
                criadoEm: '2026-07-22T18:00:00.000Z',
                atualizadoEm: '2026-07-22T18:00:00.000Z'
              }
            ]
          : []
      )
    });
  });

  await page.route('**/api/materiais/pacientes/paciente-1', async (route) => {
    if (route.request().method() === 'POST') {
      enviouMaterial = true;
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'envio-material-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          materialId: 'material-1',
          enviadoPorUsuarioId: 'usuario-profissional-1',
          titulo: 'Guia de hidratação',
          tipo: 'link',
          categoria: 'Habitos',
          resumo: 'Orientacao simples para rotina diaria.',
          url: 'https://example.com/hidratacao',
          observacao: 'Ler antes do retorno.',
          status: 'enviado',
          enviadoEm: '2026-07-22T19:00:00.000Z',
          criadoEm: '2026-07-22T19:00:00.000Z',
          atualizadoEm: '2026-07-22T19:00:00.000Z'
        })
      });
      return;
    }

    leiturasMateriais += 1;
    if (falhaMateriais) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Falha sintetica de materiais enviados.' }) });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(
        enviouMaterial
          ? [
              {
                id: 'envio-material-1',
                tenantId: 'tenant-1',
                pacienteId: 'paciente-1',
                materialId: 'material-1',
                enviadoPorUsuarioId: 'usuario-profissional-1',
                titulo: 'Guia de hidratação',
                tipo: 'link',
                categoria: 'Habitos',
                resumo: 'Orientacao simples para rotina diaria.',
                url: 'https://example.com/hidratacao',
                observacao: 'Ler antes do retorno.',
                status: 'enviado',
                enviadoEm: '2026-07-22T19:00:00.000Z',
                criadoEm: '2026-07-22T19:00:00.000Z',
                atualizadoEm: '2026-07-22T19:00:00.000Z'
              }
            ]
          : []
      )
    });
  });

  await page.route('https://upload.example/**', async (route) => {
    await route.fulfill({ status: 200, body: '' });
  });

  await page.route('**/api/mobile/midias/uploads**', async (route) => {
    const requisicao = route.request();
    const url = new URL(requisicao.url());
    if (url.pathname.endsWith('/confirmacao')) {
      const confirmado = {
        id: 'anexo-1',
        pacienteId: 'paciente-1',
        tipo: 'documento',
        categoria: 'exame',
        nomeArquivo: 'hemograma.pdf',
        mimeType: 'application/pdf',
        tamanhoBytes: '18',
        hashConteudo: 'sha256-real',
        status: 'confirmado',
        criadoEm: '2026-07-22T20:00:00.000Z',
        confirmadoEm: '2026-07-22T20:00:01.000Z'
      };
      anexos = [confirmado];
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(confirmado) });
      return;
    }
    if (url.pathname.endsWith('/acesso')) {
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ url: 'https://download.example/anexo-1', expiraEmSegundos: 300 }) });
      return;
    }
    if (requisicao.method() === 'DELETE') {
      anexos = [];
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ status: 'excluido' }) });
      return;
    }
    if (requisicao.method() === 'POST') {
      await route.fulfill({
        status: 201,
        contentType: 'application/json',
        body: JSON.stringify({
          arquivo: { id: 'anexo-1', pacienteId: 'paciente-1', tipo: 'documento', categoria: 'exame', mimeType: 'application/pdf', tamanhoBytes: '0', status: 'pendente', criadoEm: '2026-07-22T20:00:00.000Z' },
          uploadUrl: 'https://upload.example/anexo-1',
          uploadHeaders: { 'Content-Type': 'application/pdf' },
          expiraEmSegundos: 300
        })
      });
      return;
    }
    leiturasAnexos += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(anexos) });
  });

  await page.route('**/api/pacientes/paciente-1/documentos/previa', async (route) => {
    const body = route.request().postDataJSON();
    leiturasPreviasDocumento += 1;
    const valores = body.encaminhamento;
    const corpo = [
      'ENCAMINHAMENTO', '', 'Paciente: Ana Souza', `Destino: ${valores.destinoServico}`,
      'Destinatário: Não informado', 'Instituição: Não informado', '',
      `Motivo: ${valores.motivoEncaminhamento}`, '', 'Contexto clínico: Não informado', '',
      'Recife, 10 de outubro de 2026.', '', 'Dra. Carla', 'CRN-6 1234'
    ].join('\n');
    previaDocumento = {
      tipo: 'encaminhamento', titulo: 'Encaminhamento', corpo,
      paragrafos: corpo.split(/\n{2,}/),
      cabecalho: { clinicaNome: 'Clínica Carla', clinicaDocumento: '12.345.678/0001-90', clinicaEndereco: 'Rua A - Recife/PE', profissionalNome: 'Dra. Carla', profissionalRegistro: 'CRN-6 1234', profissionalEspecialidade: 'Nutrição clínica' },
      variaveisVazias: [], hashPrevia: `fase312-hash-${leiturasPreviasDocumento}`.padEnd(64, 'a')
    };
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(previaDocumento) });
  });

  await page.route('**/api/pacientes/paciente-1/documentos', async (route) => {
    if (route.request().method() === 'POST') {
      corpoDocumentoEmitido = route.request().postDataJSON();
      if (corpoDocumentoEmitido.tipo === 'encaminhamento') {
        documentos = [{
          ...previaDocumento, id: 'documento-encaminhamento-1',
          emitidoEm: '2026-10-10T12:00:00.000Z', podeEnviarPorEmail: false
        }];
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(documentos[0]) });
        return;
      }
      documentos = [
        {
          id: 'documento-1',
          tipo: 'declaracao_comparecimento',
          titulo: 'Declaração de comparecimento',
          corpo: 'Declaro que Ana Souza compareceu em 15/07/2026.',
          paragrafos: ['Declaro que Ana Souza compareceu em 15/07/2026.', 'Recife, 05 de agosto de 2026.'],
          cabecalho: {
            clinicaNome: 'Clínica Carla',
            clinicaDocumento: '12.345.678/0001-90',
            clinicaEndereco: 'Rua A, 10 - Recife/PE',
            profissionalNome: 'Dra. Carla',
            profissionalRegistro: 'CRN-6 1234',
            profissionalEspecialidade: 'Nutricao clinica'
          },
          consultaId: 'consulta-0',
          emitidoEm: '2026-08-05T12:00:00.000Z',
          podeEnviarPorEmail: true,
          variaveisVazias: []
        }
      ];
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(documentos[0]) });
      return;
    }

    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(documentos) });
  });

  await page.route('**/api/pacientes/paciente-1/documentos/documento-encaminhamento-1/cancelamento', async (route) => {
    if (route.request().method() !== 'POST') {
      await route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ message: 'Método não suportado.' }) });
      return;
    }
    const documento = documentos.find((item) => item.id === 'documento-encaminhamento-1');
    if (!documento) {
      await route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Documento não encontrado.' }) });
      return;
    }
    documento.canceladoEm = '2026-10-10T12:05:00.000Z';
    documento.motivoCancelamento = route.request().postDataJSON()?.motivo;
    await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(documento) });
  });

  await page.route('**/api/pacientes/paciente-1/planos-alimentares**', async (route) => {
    const urlPlano = new URL(route.request().url());
    const caminho = urlPlano.pathname;
    const versaoResumo = {
      id: 'plano-versao-publicada-1',
      numero: 1,
      status: 'publicada',
      publicadaEm: '2026-08-10T12:00:00.000Z',
      criadoEm: '2026-08-09T12:00:00.000Z',
      atualizadoEm: '2026-08-10T12:00:00.000Z'
    };
    const versaoHistoricaResumo = {
      id: 'plano-versao-publicada-0',
      numero: 0,
      status: 'publicada',
      publicadaEm: '2026-07-10T12:00:00.000Z',
      criadoEm: '2026-07-09T12:00:00.000Z',
      atualizadoEm: '2026-07-10T12:00:00.000Z'
    };
    const versaoDescartadaResumo = {
      id: 'plano-versao-descartada-2',
      numero: 2,
      status: 'descartada',
      descartadaEm: '2026-08-12T12:00:00.000Z',
      criadoEm: '2026-08-11T12:00:00.000Z',
      atualizadoEm: '2026-08-12T12:00:00.000Z'
    };
    const resumo = {
      id: 'plano-alimentar-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Plano de manutenção',
      criadoEm: '2026-08-09T12:00:00.000Z',
      atualizadoEm: '2026-08-10T12:00:00.000Z',
      current: versaoResumo,
      historicoQuantidade: 1
    };

    if (route.request().method() === 'GET' && caminho.endsWith('/planos-alimentares')) {
      // Formato paginado desde a Fase 234, Incremento 3. Devolver o array cru
      // faz `itens` chegar indefinido no cliente e derruba o workspace inteiro.
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ itens: [resumo], total: 1, pagina: 1, limite: 100 })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/escolhas-paciente')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          itens: [{
            id: 'escolha-1',
            versaoId: 'plano-versao-publicada-1',
            versaoNumero: 1,
            itemId: 'item-1',
            refeicaoNome: 'Cafe da manha',
            itemDescricao: 'Aveia em flocos',
            substituicaoId: 'substituicao-1',
            substituicaoDescricao: 'Pao integral',
            retornouAoPrincipal: false,
            escolhidoPorUsuarioId: 'usuario-paciente-1',
            criadoEm: '2026-08-20T12:00:00.000Z'
          }],
          total: 1,
          pagina: 1,
          limite: 25
        })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/versoes/0')) {
      if (atrasoVersaoHistoricaMs > 0) {
        await new Promise((resolve) => setTimeout(resolve, atrasoVersaoHistoricaMs));
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...versaoHistoricaResumo,
          objetivos: 'Objetivo preservado da versão histórica.',
          refeicoes: [{
            id: 'refeicao-historica-1',
            ordem: 0,
            nome: 'Jantar histórico',
            itens: [{
              id: 'item-historico-1', ordem: 0, descricao: 'Sopa de legumes',
              quantidade: 1, unidade: 'prato', porcaoGramas: 300,
              composicaoSnapshot: {}, substituicoes: []
            }]
          }]
        })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/versoes/2')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...versaoDescartadaResumo,
          objetivos: 'Rascunho descartado preservado.',
          refeicoes: []
        })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/versoes/0/acompanhamento')) {
      const paginaCheckins = Number(urlPlano.searchParams.get('paginaCheckins') ?? '1');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          versao: { id: versaoHistoricaResumo.id, numero: 0 },
          periodo: { inicioEm: '2026-07-10T12:00:00.000Z', fimExclusivoEm: '2026-08-10T12:00:00.000Z' },
          checkins: {
            itens: paginaCheckins === 2 ? [
              { id: 'checkin-26', adesaoPlano: 60, registradoEm: '2026-07-11T12:00:00.000Z', fonte: 'declaracao_paciente' }
            ] : [
              { id: 'checkin-1', adesaoPlano: 75, registradoEm: '2026-07-20T12:00:00.000Z', fonte: 'declaracao_paciente' },
              { id: 'checkin-2', registradoEm: '2026-07-18T12:00:00.000Z', fonte: 'declaracao_paciente' }
            ],
            total: 26, pagina: paginaCheckins, limite: 25
          },
          questionariosSemResposta: {
            itens: [{ id: 'envio-1', status: 'expirado', titulo: 'Check-in semanal', enviadoEm: '2026-07-15T12:00:00.000Z' }],
            total: 1, semReferenciaTemporal: 1, pagina: 1, limite: 25
          },
          escolhas: {
            itens: [{
              id: 'escolha-historica-1', versaoId: versaoHistoricaResumo.id, versaoNumero: 0,
              itemId: 'item-historico-1', refeicaoNome: 'Jantar histórico', itemDescricao: 'Sopa de legumes',
              retornouAoPrincipal: true, criadoEm: '2026-07-22T12:00:00.000Z'
            }],
            total: 1, pagina: 1, limite: 25
          }
        })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/versoes/1/acompanhamento')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          versao: { id: versaoResumo.id, numero: 1 },
          periodo: { inicioEm: versaoResumo.publicadaEm },
          checkins: { itens: [], total: 0, pagina: 1, limite: 25 },
          questionariosSemResposta: { itens: [], total: 0, semReferenciaTemporal: 0, pagina: 1, limite: 25 },
          escolhas: {
            itens: [{
              id: 'escolha-1', versaoId: versaoResumo.id, versaoNumero: 1, itemId: 'item-1',
              refeicaoNome: 'Cafe da manha', itemDescricao: 'Aveia em flocos',
              substituicaoId: 'substituicao-1', substituicaoDescricao: 'Pao integral',
              retornouAoPrincipal: false, criadoEm: '2026-08-20T12:00:00.000Z'
            }],
            total: 1, pagina: 1, limite: 25
          }
        })
      });
      return;
    }
    if (route.request().method() === 'GET' && caminho.endsWith('/planos-alimentares/plano-alimentar-1')) {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...resumo,
          current: {
            ...versaoResumo,
            objetivos: 'Manter rotina alimentar equilibrada.',
            refeicoes: [{
              id: 'refeicao-1',
              ordem: 0,
              nome: 'Cafe da manha',
              horarioLocal: '08:00',
              itens: [{
                id: 'item-1',
                ordem: 0,
                descricao: 'Aveia em flocos',
                quantidade: 2,
                unidade: 'colheres',
                porcaoGramas: 30,
                composicaoSnapshot: {},
                substituicoes: []
              }]
            }]
          },
          historico: [versaoResumo, versaoDescartadaResumo, versaoHistoricaResumo]
        })
      });
      return;
    }
    await route.fulfill({ status: 405, contentType: 'application/json', body: JSON.stringify({ message: 'Mutacao nao esperada.' }) });
  });

  return {
    corpoDocumentoEmitido: () => corpoDocumentoEmitido,
    leiturasPreviasDocumento: () => leiturasPreviasDocumento,
    modeloEvolucaoCriado: () => modeloEvolucaoCriado,
    itemBibliotecaCondutaCriado: () => itemBibliotecaCondutaCriado,
    criouEvolucao: () => criouEvolucao,
    criouTarefa: () => criouTarefa,
    criouMaterial: () => criouMaterial,
    enviouMaterial: () => enviouMaterial,
    condutas: () => condutas,
    revogouConvite: () => revogouConvite,
    desativouContaAcesso: () => desativouContaAcesso,
    solicitacoesEliminacaoLgpd: () => solicitacoesEliminacaoLgpd,
    leiturasMateriais: () => leiturasMateriais,
    leiturasAnexos: () => leiturasAnexos,
    leiturasProfissionais: () => leiturasProfissionais,
    leiturasEvolucoes: () => leiturasEvolucoes,
    leiturasTarefas: () => leiturasTarefas,
    leiturasLongitudinais: () => leiturasLongitudinais,
    definirFalhaLeituraLongitudinal: (valor) => { falhaLeituraLongitudinal = valor; },
    definirResumoExames: (valor) => { resumoExames = valor; },
    definirOverridePrioridade: (valor) => { overridePrioridade = valor; },
    definirFalhaOverridePrioridade: (valor) => { falhaOverridePrioridade = valor; }
  };
}

test.describe('painel clinico profissional', () => {
  test('guia de configuração usa estados reais e direciona para os fluxos existentes', async ({ page }) => {
    await prepararDashboardMockado(page);
    let pacientes = { itens: [], total: 0 };
    let questionarios = { itens: [], total: 0 };
    let modelos = { itens: [], total: 0 };
    let templates = [];
    await page.route('**/api/pacientes?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pacientes) }));
    await page.route('**/api/questionarios?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(questionarios) }));
    await page.route('**/api/planos-alimentares/modelos?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(modelos) }));
    await page.route('**/api/comunicacoes/templates', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(templates) }));
    await page.goto('/dashboard');

    const guia = page.getByRole('region', { name: 'Guia de configuração inicial da clínica' });
    const etapaPaciente = guia.getByRole('article', { name: 'Cadastrar primeiro paciente' });
    await expect(guia).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Painel clínico' })).toBeVisible();
    await expect(etapaPaciente.getByText('Pendente')).toBeVisible();
    await expect(etapaPaciente.getByRole('link', { name: 'Cadastrar paciente' })).toHaveAttribute('href', '/pacientes');
    await expect(guia.getByText('Triagem de primeira consulta')).toBeVisible();
    await expect(guia.getByText(/Check-in semanal de ades[aã]o/)).toBeVisible();
    await expect(guia.getByText(/pode ser editado/i)).toBeVisible();

    pacientes = { itens: [{ id: 'paciente-sintetico' }], total: 1 };
    await page.reload();
    await expect(page.getByRole('region', { name: 'Guia de configuração inicial da clínica' }).getByRole('article', { name: 'Cadastrar primeiro paciente' }).getByText('Concluída')).toBeVisible();
  });

  test('etapas opcionais podem ser puladas, retomadas e o onboarding pode ser reaberto', async ({ page }) => {
    await prepararDashboardMockado(page);
    await page.route('**/api/pacientes?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [], total: 0 }) }));
    await page.route('**/api/questionarios?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [], total: 0 }) }));
    await page.route('**/api/planos-alimentares/modelos?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [], total: 0 }) }));
    await page.route('**/api/comunicacoes/templates', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) }));
    await page.goto('/dashboard');

    let guia = page.getByRole('region', { name: 'Guia de configuração inicial da clínica' });
    const etapaPaciente = guia.getByRole('article', { name: 'Cadastrar primeiro paciente' });
    await expect(etapaPaciente.getByRole('button', { name: 'Pular etapa' })).toHaveCount(0);
    await guia.getByRole('article', { name: 'Configurar formulários iniciais' }).getByRole('button', { name: 'Pular etapa' }).click();
    await page.reload();
    guia = page.getByRole('region', { name: 'Guia de configuração inicial da clínica' });
    await expect(guia.getByRole('article', { name: 'Configurar formulários iniciais' }).getByText('Pulada')).toBeVisible();
    await guia.getByRole('article', { name: 'Configurar formulários iniciais' }).getByRole('button', { name: 'Retomar etapa' }).click();
    await expect(guia.getByRole('article', { name: 'Configurar formulários iniciais' }).getByText('Pendente')).toBeVisible();
    await guia.getByRole('button', { name: 'Ocultar guia' }).click();
    await page.getByRole('button', { name: 'Mostrar guia de configuração' }).click();
    await expect(page.getByRole('region', { name: 'Guia de configuração inicial da clínica' })).toBeVisible();
  });

  test('Professional conserva o proprio escopo e mostra filas clinicas', async ({ page }) => {
    await prepararDashboardMockado(page);
    await page.route('**/api/dashboard/clinico?*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        contexto: { periodo: 'hoje', inicioEm: '2026-07-22T00:00:00.000Z', fimEm: '2026-07-22T23:59:59.999Z', profissionalId: 'profissional-1', profissionalNome: 'Dra. Carla' },
        indicadores: { consultasHoje: 1, proximas: 1, concluidas: 3, reagendadas: 2, canceladas: 1, faltas: 4, semRetorno30: 1, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 1, tarefasVencidas: 1, solicitacoesPendentes: 1, comunicacoesEmAlerta: 1, pacientesRiscoAlto: 1 },
        atendimentos: [{ id: 'consulta-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', inicioEm: '2026-07-22T13:00:00.000Z', fimEm: '2026-07-22T14:00:00.000Z', status: 'agendada' }],
        semRetorno: [{ pacienteId: 'paciente-2', profissionalId: 'profissional-1', pacienteNome: 'Bruno Lima', nivelRisco: 'alto', prioridadeAcompanhamento: { faixa: 'alta', origem: 'calculado', scoreCalculado: 82, calculadoEm: '2026-07-21T10:00:00.000Z' }, diasSemRetorno: 31, faixa: '30' }],
        tarefasVencidas: [{ id: 'tarefa-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', titulo: 'Revisar plano alimentar', prioridade: 'alta', vencimentoEm: '2026-07-21T12:00:00.000Z' }],
        formulariosPendentes: [{ id: 'envio-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', questionarioId: 'questionario-1', respondidoEm: '2026-07-21T10:00:00.000Z' }],
        solicitacoesPendentes: [{ id: 'solicitacao-1', profissionalId: 'profissional-1', solicitanteNome: 'Marina Reis', inicioEm: '2026-07-23T14:00:00.000Z', fimEm: '2026-07-23T14:30:00.000Z', expiraEm: '2026-07-23T12:00:00.000Z' }],
        comunicacoes: [{ id: 'mensagem-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', pacienteNome: 'Ana Souza', status: 'recebido', criadoEm: '2026-07-22T10:00:00.000Z' }],
        alertas: [{ id: 'conduta_vencida:profissional-1:conduta-1', tipo: 'conduta_vencida', prioridade: 2, recursoId: 'conduta-1', pacienteId: 'paciente-1', ocorridoEm: '2026-07-20T00:00:00.000Z', ocultavel: true }],
        selecaoObrigatoria: false
      }) });
    });
    await page.goto('/dashboard?profissionalId=profissional-2');

    await expect(page.getByRole('heading', { name: 'painel clínico' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Painel clínico' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Hoje em foco' })).toBeVisible();
    const cartaoDesfechos = page.locator('.shadow-cartao', { hasText: 'Desfechos do período' });
    await expect(cartaoDesfechos).toBeVisible();
    await expect(cartaoDesfechos).toContainText('3');
    await expect(cartaoDesfechos).toContainText('4 faltas, 1 canceladas, 2 reagendadas');
    await expect(page.getByText('Conduta terapêutica vencida')).toBeVisible();
    await expect(page.getByText('Ana Souza').first()).toBeVisible();
    await expect(page.getByLabel('Profissional em contexto')).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Criar retorno' })).toHaveAttribute('href', /pacienteId=paciente-2/);
    await assertSemOverflowHorizontal(page);
  });

  test('SuperAdmin seleciona profissional e conclui tarefa sem overflow', async ({ page }) => {
    let tarefaConcluida = false;
    await prepararSessaoConsoleMockada(page);
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ autenticado: true, apiUrl: credenciais.apiUrl, tenantSlug: credenciais.tenantSlug, email: credenciais.email, expiraEm: '2026-07-27T15:00:00.000Z', papel: 'SuperAdmin', permissoes: ['dashboard.ler', 'profissionais.ler', 'pacientes.gerenciar'], destinoInicial: '/dashboard' }) });
    });
    await page.route('**/api/profissionais**', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', nome: 'Dra. Carla', criadoEm: '2026-07-20T10:00:00.000Z' }, { id: 'profissional-2', tenantId: 'tenant-1', usuarioId: 'usuario-2', nome: 'Dr. Paulo', criadoEm: '2026-07-20T10:00:00.000Z' }], total: 2 }) });
    });
    await page.route('**/api/dashboard/clinico?*', async (route) => {
      const selecionado = new URL(route.request().url()).searchParams.get('profissionalId');
      const base = { contexto: { periodo: 'hoje', inicioEm: '2026-07-22T00:00:00.000Z', fimEm: '2026-07-22T23:59:59.999Z', profissionalId: selecionado, profissionalNome: 'Dr. Paulo' }, indicadores: { consultasHoje: 0, proximas: 0, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 0, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 0, tarefasVencidas: tarefaConcluida ? 0 : 1, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0 }, atendimentos: [], semRetorno: [], formulariosPendentes: [], solicitacoesPendentes: [], comunicacoes: [], alertas: [], selecaoObrigatoria: !selecionado };
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...base, tarefasVencidas: selecionado && !tarefaConcluida ? [{ id: 'tarefa-2', pacienteId: 'paciente-2', profissionalId: selecionado, pacienteNome: 'Beatriz', titulo: 'Revisar exames', prioridade: 'alta', vencimentoEm: '2026-07-21T12:00:00.000Z' }] : [] }) });
    });
    await page.route('**/api/dashboard/clinico/pacientes/paciente-2/tarefas/tarefa-2/concluir', async (route) => {
      expect(route.request().postData()).toBeNull();
      tarefaConcluida = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'tarefa-2', status: 'concluida' }) });
    });
    await page.goto('/dashboard');
    await expect(page.getByLabel('Profissional em contexto')).toBeVisible();
    await page.getByLabel('Profissional em contexto').selectOption('profissional-2');
    await expect(page.getByText('Revisar exames')).toBeVisible();
    await page.getByRole('button', { name: 'Concluir tarefa' }).click();
    await expect(page.getByRole('alertdialog', { name: 'Confirmar ação' })).toBeVisible();
    await page.locator('[role$="dialog"]').getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByText('Tarefa concluída.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('SuperAdmin limpa dados antigos e ignora resposta obsoleta ao trocar contexto', async ({ page }) => {
    let liberarRespostaPaulo;
    const respostaPauloLiberada = new Promise((resolve) => {
      liberarRespostaPaulo = resolve;
    });

    await prepararSessaoConsoleMockada(page);
    await page.route('**/api/auth/session', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          autenticado: true,
          apiUrl: credenciais.apiUrl,
          tenantSlug: credenciais.tenantSlug,
          email: credenciais.email,
          expiraEm: '2026-07-27T15:00:00.000Z',
          papel: 'SuperAdmin',
          permissoes: ['dashboard.ler', 'profissionais.ler', 'pacientes.gerenciar'],
          destinoInicial: '/dashboard'
        })
      });
    });
    await page.route('**/api/profissionais**', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          itens: [
            { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-1', nome: 'Dra. Carla', criadoEm: '2026-07-20T10:00:00.000Z' },
            { id: 'profissional-2', tenantId: 'tenant-1', usuarioId: 'usuario-2', nome: 'Dr. Paulo', criadoEm: '2026-07-20T10:00:00.000Z' }
          ],
          total: 2
        })
      });
    });
    await page.route('**/api/dashboard/clinico?*', async (route) => {
      const profissionalId = new URL(route.request().url()).searchParams.get('profissionalId');
      if (profissionalId === 'profissional-2') await respostaPauloLiberada;
      const nome = profissionalId === 'profissional-2' ? 'Dr. Paulo' : 'Dra. Carla';
      const tarefa = profissionalId === 'profissional-2' ? 'Tarefa Paulo' : 'Tarefa Carla';
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          contexto: { periodo: 'hoje', inicioEm: '2026-07-22T00:00:00.000Z', fimEm: '2026-07-22T23:59:59.999Z', profissionalId, profissionalNome: nome },
          indicadores: { consultasHoje: 0, proximas: 0, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0, semRetorno30: 0, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 0, tarefasVencidas: profissionalId ? 1 : 0, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0 },
          atendimentos: [],
          semRetorno: [],
          tarefasVencidas: profissionalId ? [{ id: `tarefa-${profissionalId}`, pacienteId: `paciente-${profissionalId}`, profissionalId, pacienteNome: nome, titulo: tarefa, prioridade: 'alta', vencimentoEm: '2026-07-21T12:00:00.000Z' }] : [],
          formulariosPendentes: [],
          solicitacoesPendentes: [],
          comunicacoes: [],
          alertas: [],
          selecaoObrigatoria: !profissionalId
        })
      });
    });

    await page.goto('/dashboard');
    await expect(page.getByLabel('Profissional em contexto')).toBeVisible();
    await page.getByLabel('Profissional em contexto').selectOption('profissional-1');
    await expect(page.getByText('Tarefa Carla')).toBeVisible();

    await page.getByLabel('Profissional em contexto').selectOption('profissional-2');
    await expect(page.getByText('Tarefa Carla')).toBeHidden();
    await expect(page.getByRole('button', { name: 'Concluir tarefa' })).toHaveCount(0);

    await page.getByLabel('Profissional em contexto').selectOption('profissional-1');
    await expect(page.getByText('Tarefa Carla')).toBeVisible();
    liberarRespostaPaulo();
    await expect(page.getByText('Tarefa Paulo')).toHaveCount(0);
    await expect(page.getByText('Tarefa Carla')).toBeVisible();
  });
});

test.describe('agenda de producao', () => {
  test('permite gerar e salvar tres follow-ups diarios no padrao da clinica', async ({ page }) => {
    await prepararDashboardMockado(page, { habilitarFollowups: true });
    await page.goto('/agenda');
    const calendario = page.getByRole('region', { name: 'Padrão de follow-ups da clínica' });
    await expect(calendario.getByRole('button', { name: 'Gerar sequência' })).toBeVisible();
    await calendario.getByLabel('Quantidade').fill('3');
    await calendario.getByLabel('Primeira antecedência').fill('3');
    await calendario.getByRole('button', { name: 'Gerar sequência' }).click();
    await expect(calendario.getByLabel('Antecedência da etapa 3')).toHaveValue('1');
    await calendario.getByRole('button', { name: 'Simular datas' }).click();
    await expect(calendario.getByText('Prévia no fuso America/Sao_Paulo')).toBeVisible();
    await calendario.getByRole('button', { name: 'Salvar calendário' }).click();
    await expect(calendario.getByText('3 etapa(s) configurada(s)')).toBeVisible();
  });

  test('Fase 253 libera bloqueio manual também pela visualização em lista', async ({ page }) => {
    const agenda = await prepararDashboardMockado(page, { googleConectado: false });
    await page.goto('/agenda');

    const agendaInterna = page.getByRole('region', { name: 'Agenda interna semanal' });
    await agendaInterna.getByRole('button', { name: 'lista' }).click();
    await agendaInterna.getByRole('button', { name: 'Liberar Reunião clínica' }).click();

    const confirmacao = page.getByRole('alertdialog', { name: 'Liberar horário reservado' });
    await expect(confirmacao).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Liberar horário' }).click();

    await expect.poll(() => agenda.liberouBloqueio()).toBe(true);
    await expect(page.getByText('Horário liberado na agenda interna.')).toBeVisible();
    await expect(agendaInterna.getByText('Reunião clínica')).toHaveCount(0);
  });

  test('mantem agenda interna visual sem Google e sinaliza horarios ocupados', async ({ page }) => {
    await prepararDashboardMockado(page, { googleConectado: false });
    await page.goto('/agenda');
    const mobile = (page.viewportSize()?.width ?? 1280) < 640;

    const agendaInterna = page.getByRole('region', { name: 'Agenda interna semanal' });
    await expect(agendaInterna).toBeVisible();
    await expect(agendaInterna.getByText('Google Agenda opcional')).toBeVisible();
    if (mobile) {
      await expect(agendaInterna.getByRole('button', { name: 'dia', exact: true })).toHaveAttribute('aria-pressed', 'true');
      await expect(agendaInterna.getByRole('button', { name: /Horário ocupado: Bruno Lima/ })).toBeVisible();
      await agendaInterna.getByRole('button', { name: 'semana' }).click();
    }
    await expect(agendaInterna.getByRole('button', { name: /Horário ocupado: Ana Souza/ })).toBeVisible();
    await expect(agendaInterna.getByText('Indisponível')).toBeVisible();
    await expect(agendaInterna.getByRole('button', { name: 'Semana anterior' })).toBeVisible();
    await expect(agendaInterna.getByRole('button', { name: 'Próxima semana' })).toBeVisible();
    await agendaInterna.getByRole('button', { name: 'mês' }).click();
    await expect(agendaInterna.getByText('Seg')).toBeVisible();
    await agendaInterna.getByRole('button', { name: 'lista' }).click();
    await expect(agendaInterna.getByRole('button', { name: /Abrir detalhes de Ana Souza/ })).toBeVisible();
    await agendaInterna.getByRole('button', { name: /Abrir detalhes de Ana Souza/ }).click();
    const detalhes = page.getByRole('dialog', { name: 'Detalhes da consulta' });
    await expect(detalhes).toBeVisible();
    await expect(detalhes.getByText(/Google Agenda:/)).toBeVisible();
    await expect(detalhes.getByRole('button', { name: 'Remarcar' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meus recebimentos' })).toBeVisible();
    await expect(page.getByText('R$ 180,00').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Meu desempenho no período' })).toBeVisible();
    await expect(page.getByText('Taxa de comparecimento').first()).toBeVisible();
    await expect(page.getByText('75%', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Comparação com o período anterior' })).toBeVisible();
    await expect(page.getByText('+15 p.p.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite remarcar e cancelar consulta agendada', async ({ page }) => {
    const agenda = await prepararDashboardMockado(page);
    await page.goto('/agenda');

    await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible();
    const consultaAna = page.locator('article').filter({ hasText: 'Ana Souza' });
    await expect(consultaAna).toBeVisible();

    await consultaAna.getByRole('button', { name: 'Gerenciar consulta' }).click();
    const detalhes = page.getByRole('dialog', { name: 'Detalhes da consulta' });
    await expect(detalhes).toBeVisible();
    await detalhes.getByLabel('Nova data e hora').fill('2026-07-24T10:30');
    await detalhes.getByLabel('Nova duração').fill('45');
    await detalhes.getByLabel('Novo local').fill('Sala 2');
    await detalhes.getByRole('button', { name: 'Remarcar' }).click();

    await expect.poll(() => agenda.remarcouConsulta()).toBe(true);
    await expect(
      page.getByText('Consulta remarcada e horário atualizado na agenda interna. Integrações processadas conforme configuração.')
    ).toBeVisible();
    await expect(consultaAna.getByText('24/07/2026')).toBeVisible();
    await expect(consultaAna.getByText('Reagendada')).toBeVisible();

    await detalhes.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const confirmacao = page.getByRole('alertdialog', { name: 'Cancelar consulta' });
    await expect(confirmacao).toBeVisible();
    await expect(confirmacao.getByText(/libera o horário na agenda interna/)).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Cancelar consulta', exact: true }).click();

    await expect.poll(() => agenda.cancelouConsulta()).toBe(true);
    await expect(
      page.getByText('Consulta cancelada e horário liberado na agenda interna. Integrações processadas conforme configuração.')
    ).toBeVisible();
    await expect(consultaAna.getByText('Cancelada')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('R4-709-29: evento excluído no Google aparece sem oferecer nova tentativa inútil', async ({ page }) => {
    await prepararDashboardMockado(page);
    const base = {
      tenantId: 'tenant-1',
      profissionalId: 'profissional-1',
      profissionalNome: 'Dra. Carla',
      titulo: 'Consulta',
      inicioEm: '2026-07-22T13:00:00.000Z',
      fimEm: '2026-07-22T14:00:00.000Z',
      timezone: 'America/Sao_Paulo',
      status: 'concluida',
      payload: {},
      criadoEm: '2026-07-20T10:00:00.000Z',
      atualizadoEm: '2026-07-20T10:00:00.000Z'
    };
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          { ...base, id: 'consulta-excluida', pacienteId: 'paciente-1', pacienteNome: 'Paciente Evento Excluido', notificacoes: { googleCalendar: { sincronizado: false, motivo: 'evento_google_cancelado' } } },
          { ...base, id: 'consulta-falha', pacienteId: 'paciente-2', pacienteNome: 'Paciente Falha Google', notificacoes: { googleCalendar: { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha sintetica' } } }
        ])
      });
    });
    await page.goto('/agenda');
    const excluida = page.locator('article').filter({ hasText: 'Paciente Evento Excluido' });
    await expect(excluida.getByText('Google Calendar: Evento excluído no Google (não é recriado)')).toBeVisible();
    await expect(excluida.getByRole('button', { name: 'Tentar integrações novamente' })).toHaveCount(0);
    await expect(excluida).not.toContainText('evento_google_cancelado');
    // Falha reprocessável continua oferecendo a nova tentativa.
    const falha = page.locator('article').filter({ hasText: 'Paciente Falha Google' });
    await expect(falha.getByRole('button', { name: 'Tentar integrações novamente' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('R4-788-07: consulta passada só oferece reenviar o aviso depois de remarcada para o futuro', async ({ page }) => {
    await prepararDashboardMockado(page);
    const dia = 24 * 60 * 60 * 1000;
    const passada = { status: 'ignorado', motivo: 'consulta_passada' };
    const consulta = (id, pacienteNome, inicio) => ({
      id, tenantId: 'tenant-1', pacienteId: `paciente-${id}`, pacienteNome, profissionalId: 'profissional-1', profissionalNome: 'Dra. Carla',
      titulo: 'Consulta', inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 60 * 60 * 1000).toISOString(),
      timezone: 'America/Sao_Paulo', status: 'reagendada', payload: {}, notificacoes: { email: passada, whatsapp: passada, googleCalendar: { sincronizado: true } },
      googleEventId: `evento-${id}`, criadoEm: '2026-07-20T10:00:00.000Z', atualizadoEm: '2026-07-20T10:00:00.000Z'
    });
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([consulta('futura', 'Paciente Remarcada', Date.now() + dia), consulta('passada', 'Paciente Que Passou', Date.now() - dia)])
      });
    });
    await page.goto('/agenda');
    const futura = page.locator('article').filter({ hasText: 'Paciente Remarcada' });
    const antiga = page.locator('article').filter({ hasText: 'Paciente Que Passou' });
    await expect(futura.getByText('Não enviado: a consulta já tinha começado').first()).toBeVisible();
    await expect(futura.getByRole('button', { name: 'Tentar integrações novamente' })).toBeVisible();
    await expect(antiga.getByText('Não enviado: a consulta já tinha começado').first()).toBeVisible();
    await expect(antiga.getByRole('button', { name: 'Tentar integrações novamente' })).toHaveCount(0);
    await expect(page.getByText('consulta_passada')).toHaveCount(0);

    // Só a consulta que já começou lembra de avisar o paciente, antes e depois de remarcar.
    const detalhes = page.getByRole('dialog', { name: 'Detalhes da consulta' });
    const lembrete = detalhes.getByText('o OctaClin não avisa o paciente do horário novo');
    await futura.getByRole('button', { name: 'Gerenciar consulta' }).click();
    await expect(detalhes.getByLabel('Nova data e hora')).toBeVisible();
    await expect(lembrete).toHaveCount(0);
    await page.keyboard.press('Escape');
    await page.route('**/api/agenda/consultas/passada', (rota) => rota.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify(consulta('passada', 'Paciente Que Passou', Date.now() + dia))
    }));
    await antiga.getByRole('button', { name: 'Gerenciar consulta' }).click();
    await expect(lembrete).toBeVisible();
    await detalhes.getByRole('button', { name: 'Remarcar' }).click();
    await expect(page.getByText('O OctaClin não avisou o paciente do horário novo.')).toBeVisible();
    await expect(lembrete).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('R4-788-28: canal que o paciente não aceita aparece explicado, sem oferecer nova tentativa', async ({ page }) => {
    await prepararDashboardMockado(page);
    const inicio = Date.now() + 24 * 60 * 60 * 1000;
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{
          id: 'recusa', tenantId: 'tenant-1', pacienteId: 'paciente-recusa', pacienteNome: 'Paciente Sem Canal', profissionalId: 'profissional-1',
          profissionalNome: 'Dra. Carla', titulo: 'Consulta', inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 60 * 60 * 1000).toISOString(),
          timezone: 'America/Sao_Paulo', status: 'agendada', payload: {}, googleEventId: 'evento-recusa',
          notificacoes: { email: { status: 'enviado', mensagemId: 'mensagem-1' }, whatsapp: { status: 'ignorado', motivo: 'preferencia_desativada' }, googleCalendar: { sincronizado: true } },
          criadoEm: '2026-07-20T10:00:00.000Z', atualizadoEm: '2026-07-20T10:00:00.000Z'
        }])
      });
    });
    await page.goto('/agenda');
    const cartao = page.locator('article').filter({ hasText: 'Paciente Sem Canal' });
    await expect(cartao.getByText('Não enviado: o paciente não aceita este canal')).toHaveCount(1);
    await expect(cartao.getByRole('button', { name: 'Tentar integrações novamente' })).toHaveCount(0);
    await expect(cartao.getByText(/Ignorado/)).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('R4-788-17: aviso parado na fila aparece no cartão e pode ser reenviado; o que está no prazo, não', async ({ page }) => {
    await prepararDashboardMockado(page);
    const inicio = Date.now() + 3 * 60 * 60 * 1000;
    const consulta = (id, pacienteNome, notificacoes, status = 'agendada') => ({
      id, tenantId: 'tenant-1', pacienteId: `paciente-${id}`, pacienteNome, profissionalId: 'profissional-1', profissionalNome: 'Dra. Carla',
      titulo: 'Consulta', inicioEm: new Date(inicio).toISOString(), fimEm: new Date(inicio + 60 * 60 * 1000).toISOString(),
      timezone: 'America/Sao_Paulo', status, payload: {}, notificacoes: { ...notificacoes, googleCalendar: { sincronizado: true } },
      googleEventId: `evento-${id}`, criadoEm: '2026-07-20T10:00:00.000Z', atualizadoEm: '2026-07-20T10:00:00.000Z'
    });
    const pendente = { status: 'pendente', mensagemId: 'mensagem-1' };
    const parado = { ...pendente, motivo: 'envio_parado' };
    const enviado = { status: 'enviado', mensagemId: 'mensagem-1' };
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          consulta('parada', 'Paciente Sem Aviso', { email: parado, whatsapp: parado }),
          consulta('prazo', 'Paciente No Prazo', { email: pendente, whatsapp: enviado }),
          consulta('cancelada', 'Paciente Cancelada', { email: enviado, whatsapp: enviado, cancelamentoEmail: parado, cancelamentoWhatsapp: enviado }, 'cancelada')
        ])
      });
    });
    await page.route('**/api/agenda/consultas/parada/integracoes/reprocessar', (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify(consulta('parada', 'Paciente Sem Aviso', { email: pendente, whatsapp: pendente }))
    }));
    await page.goto('/agenda');
    const cartao = (nome) => page.locator('article').filter({ hasText: nome });
    const botao = (nome) => cartao(nome).getByRole('button', { name: 'Tentar integrações novamente' });
    const texto = 'Envio parado há mais de 10 minutos: avise o paciente ou tente de novo';
    await expect(cartao('Paciente Sem Aviso').getByText(texto)).toHaveCount(2);
    await expect(botao('Paciente No Prazo')).toHaveCount(0);
    await expect(botao('Paciente Cancelada')).toBeVisible();
    await expect(page.getByText('envio_parado')).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
    await botao('Paciente Sem Aviso').click();
    await expect(cartao('Paciente Sem Aviso').getByText(texto)).toHaveCount(0);
    await expect(botao('Paciente Sem Aviso')).toHaveCount(0);
  });

  test('filtra consultas nao confirmadas nas proximas 48 horas', async ({ page }) => {
    await prepararDashboardMockado(page);
    const agora = Date.now();
    const hora = 60 * 60 * 1000;
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            id: 'consulta-nao-confirmada',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-1',
            pacienteNome: 'Paciente Sem Confirmacao',
            profissionalId: 'profissional-1',
            profissionalNome: 'Dra. Carla',
            titulo: 'Consulta',
            inicioEm: new Date(agora + 6 * hora).toISOString(),
            fimEm: new Date(agora + 7 * hora).toISOString(),
            timezone: 'America/Sao_Paulo',
            status: 'agendada',
            notificacoes: {},
            payload: {},
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          },
          {
            id: 'consulta-confirmada',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-2',
            pacienteNome: 'Paciente Confirmado',
            profissionalId: 'profissional-1',
            profissionalNome: 'Dra. Carla',
            titulo: 'Consulta',
            inicioEm: new Date(agora + 10 * hora).toISOString(),
            fimEm: new Date(agora + 11 * hora).toISOString(),
            timezone: 'America/Sao_Paulo',
            status: 'agendada',
            notificacoes: { confirmacaoPaciente: { status: 'confirmada', origem: 'whatsapp', confirmadaEm: new Date(agora - hora).toISOString() } },
            payload: {},
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          },
          {
            id: 'consulta-fora-da-janela',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-3',
            pacienteNome: 'Paciente Fora Da Janela',
            profissionalId: 'profissional-1',
            profissionalNome: 'Dra. Carla',
            titulo: 'Consulta',
            inicioEm: new Date(agora + 72 * hora).toISOString(),
            fimEm: new Date(agora + 73 * hora).toISOString(),
            timezone: 'America/Sao_Paulo',
            status: 'agendada',
            notificacoes: {},
            payload: {},
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          },
          {
            id: 'consulta-passada',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-4',
            pacienteNome: 'Paciente Passado',
            profissionalId: 'profissional-1',
            profissionalNome: 'Dra. Carla',
            titulo: 'Consulta',
            inicioEm: new Date(agora - 2 * hora).toISOString(),
            fimEm: new Date(agora - hora).toISOString(),
            timezone: 'America/Sao_Paulo',
            status: 'agendada',
            notificacoes: {},
            payload: {},
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          },
          {
            id: 'consulta-cancelada-sem-confirmacao',
            tenantId: 'tenant-1',
            pacienteId: 'paciente-5',
            pacienteNome: 'Paciente Cancelado',
            profissionalId: 'profissional-1',
            profissionalNome: 'Dra. Carla',
            titulo: 'Consulta',
            inicioEm: new Date(agora + 5 * hora).toISOString(),
            fimEm: new Date(agora + 6 * hora).toISOString(),
            timezone: 'America/Sao_Paulo',
            status: 'cancelada',
            notificacoes: {},
            payload: {},
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ])
      });
    });
    await page.goto('/agenda');

    await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible();
    const botaoFiltro = page.getByRole('button', { name: 'Não confirmadas (1)' });
    await expect(botaoFiltro).toBeVisible();

    await botaoFiltro.click();

    await expect(page.locator('article').filter({ hasText: 'Paciente Sem Confirmacao' })).toBeVisible();
    await expect(page.locator('article').filter({ hasText: 'Paciente Confirmado' })).toHaveCount(0);
    await expect(page.locator('article').filter({ hasText: 'Paciente Fora Da Janela' })).toHaveCount(0);
    await expect(page.locator('article').filter({ hasText: 'Paciente Passado' })).toHaveCount(0);
    await expect(page.locator('article').filter({ hasText: 'Paciente Cancelado' })).toHaveCount(0);

    await botaoFiltro.click();
    await expect(page.locator('article').filter({ hasText: 'Paciente Confirmado' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('exibe codigo de correlacao para suporte quando a agenda falha ao carregar', async ({ page }) => {
    await prepararDashboardMockado(page, { googleConectado: false });
    await page.route('**/api/agenda/consultas', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }
      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        headers: { 'x-request-id': 'req-teste-agenda-0002' },
        body: JSON.stringify({ mensagem: 'Falha sintetica de agenda.' })
      });
    });
    await page.goto('/agenda');

    await expect(page.getByRole('heading', { name: 'Não foi possível carregar a agenda' })).toBeVisible();
    await expect(page.getByText('Código para suporte: req-teste-agenda-0002')).toBeVisible();
  });
});

test.describe('lista de pacientes operacional', () => {
  test('filtra prioridades e mostra o resumo clinico na lista', async ({ page }) => {
    await prepararDashboardMockado(page);
    await page.goto('/pacientes');

    await expect(page.getByRole('heading', { name: 'Pacientes', exact: true })).toBeVisible();
    await expect(page.locator('body')).toContainText('Última consulta');
    await expect(page.locator('body')).toContainText('Revisar acompanhamento');
    await page.getByRole('button', { name: 'Alta prioridade' }).click();
    await expect(page.locator('body')).toContainText('Ana Souza');
    await expect(page.locator('body')).not.toContainText('Bruno Lima');
    await page.getByRole('button', { name: 'Sem consulta futura' }).click();
    await expect(page.locator('body')).toContainText('Bruno Lima');
    await expect(page.locator('body')).toContainText('Agendar retorno');

    await page.getByLabel('Ações da lista de pacientes').getByRole('link', { name: 'Novo paciente' }).click();
    await expect(page.getByRole('heading', { name: 'Identificação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Contato' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Responsável e acompanhamento' })).toBeVisible();
    await expect(page.getByLabel('E-mail ou telefone')).toBeVisible();
    await expect(page.getByText('Depois de salvar, use a ação de convite na lista para liberar o acesso seguro ao portal.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });
});

test.describe('convite de acesso pela lista de pacientes', () => {
  test('pede o e-mail em uma janela do sistema e só envia depois de confirmar', async ({ page }) => {
    await prepararDashboardMockado(page);
    const convites = [];
    await page.route('**/api/pacientes/*/convites-acesso', async (route) => {
      convites.push(route.request().postDataJSON());
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ linkAtivacao: 'http://localhost/ativar/token-sintetico' }) });
    });
    await page.goto('/pacientes');
    // Na tabela o botão é só o ícone; nos cartões do celular ele traz o nome do paciente.
    const convidar = page.getByRole('button', { name: /^Convidar (paciente|.+ para o portal)$/ }).first();
    const janela = page.getByRole('dialog', { name: /^Convidar .+ para o portal$/ });
    await convidar.click();
    await expect(janela.getByLabel('E-mail')).toBeFocused();
    await janela.getByLabel('E-mail').fill('paciente-sem-arroba');
    await janela.getByRole('button', { name: 'Criar convite' }).click();
    await expect(janela).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(janela).toHaveCount(0);
    await expect(convidar).toBeFocused();
    expect(convites).toEqual([]);
    await convidar.click();
    await janela.getByLabel('E-mail').fill('paciente@example.test');
    expect((await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()).violations).toEqual([]);
    await janela.getByLabel('E-mail').press('Enter');
    await expect(page.getByText('http://localhost/ativar/token-sintetico')).toBeInViewport();
    expect(convites).toEqual([{ email: 'paciente@example.test' }]);
  });
});

test.describe('prontuario do paciente', () => {
  test('combina respostas históricas e medidas com data, origem e unidades no resumo', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Questionários e medidas ao longo do tempo' })).toBeVisible();
    await expect(page.getByText('Questionário semanal v2')).toBeVisible();
    await expect(page.getByText('Versão 2')).toBeVisible();
    await expect(page.getByText('Como você relata sua disposição?')).toBeVisible();
    await expect(page.getByText('Boa', { exact: true })).toBeVisible();
    await expect(page.getByText(/Nascimento \d{2}\/\d{2}\/\d{4} \(\d+ anos\)/)).toBeVisible();
    await expect(page.getByText('68.2 kg')).toBeVisible();
    await expect(page.getByText('165 cm')).toBeVisible();
    await expect(page.getByText('IMC registrado')).toBeVisible();
    await expect(page.getByText(/não indica causa, diagnóstico ou evolução clínica/)).toBeVisible();
    await expect.poll(() => prontuario.leiturasLongitudinais()).toBe(1);

    await page.getByLabel('Data inicial da leitura longitudinal').fill('2026-07-21');
    await expect(page.getByText('Questionário semanal v2')).toHaveCount(0);
    await expect(page.getByText('IMC registrado')).toBeVisible();
  });

  test('exporta a ficha completa pelo prontuário depois de confirmar a senha', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/auth/reautenticar', (route) => route.fulfill({ json: { confirmado: true, expiraEmSegundos: 300 } }));
    await page.route('**/api/pacientes/paciente-1/exportacao', (route) => route.fulfill({ status: 200, contentType: 'application/zip', body: ZIP_SINTETICO }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('navigation', { name: 'Ações rápidas do paciente' }).getByRole('button', { name: 'Exportar ficha' }).click();
    const dialogo = page.getByRole('dialog', { name: 'Exportar ficha completa' });
    await dialogo.getByLabel('Confirme sua senha').fill('senha-sintetica');
    const download = page.waitForEvent('download');
    await dialogo.getByRole('button', { name: 'Exportar ficha' }).click();
    const nome = (await download).suggestedFilename();
    expect(nome).toMatch(/^ficha-paciente-\d{4}-\d{2}-\d{2}-\d{2}h\d{2}\.zip$/);
    await expect(page.getByRole('status').filter({ hasText: `foi baixada como ${nome}` })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('colaborador não vê a exportação da ficha', async ({ page }) => {
    await prepararProntuarioMockado(page, { papel: 'Collaborator' });
    await page.goto('/pacientes/paciente-1');
    await expect(page.getByRole('navigation', { name: 'Ações rápidas do paciente' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Exportar ficha' })).toHaveCount(0);
  });

  test('não solicita a leitura clínica quando falta permissão de questionários', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, { permissoesRemovidas: ['questionarios.ler'] });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Questionários e medidas ao longo do tempo' })).toHaveCount(0);
    expect(prontuario.leiturasLongitudinais()).toBe(0);
  });

  test('permite tentar novamente se a leitura longitudinal falhar', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, { falhaLeituraLongitudinal: true });
    await page.goto('/pacientes/paciente-1');
    await expect(page.getByRole('alert').getByText('Não foi possível carregar a leitura longitudinal.')).toBeVisible();

    prontuario.definirFalhaLeituraLongitudinal(false);
    await page.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(page.getByText('Questionário semanal v2')).toBeVisible();
    expect(prontuario.leiturasLongitudinais()).toBe(2);
  });

  test('trata resposta fora do contrato como erro sem derrubar o prontuario', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/leitura-longitudinal', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await expect(page.getByRole('alert').getByText('Não foi possível carregar a leitura longitudinal.')).toBeVisible();
  });

  test('orcamento de performance: resumo inicial nao excede o teto de endpoints distintos', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['profissionais.ler'] });
    const caminhos = rastrearCaminhosApi(page);

    await page.goto('/pacientes/paciente-1');
    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await expect.poll(() => caminhos.has('/api/pacientes/paciente-1/prontuario')).toBe(true);

    // Teto documentado, nao arbitrario: hoje a aba "Resumo" atinge
    // /api/auth/session, /api/pacientes/paciente-1/prontuario,
    // /api/pacientes/paciente-1/avaliacoes-antropometricas,
    // /api/pacientes/paciente-1/prioridade-acompanhamento e a rota clínica
    // protegida da leitura longitudinal (5 endpoints).
    // Materiais, anexos, profissionais, evolucoes e tarefas ja sao lazy
    // (ver o teste seguinte) e nao devem aparecer aqui. Subir esse numero
    // exige decisao deliberada, e nao regressao silenciosa de uma cascata
    // nova na tela mais visitada do prontuario.
    // Decisão do proprietário (2026-11-19, FOOD06 P3-6): a única exceção ao teto de 5 é a verificação de disponibilidade
    // da área de restrições (booleana, sem dado clínico; com a flag da web desligada a resposta sai da própria web, sem
    // backend), que decide se o atalho "Quem acompanha pelo portal" aparece. Nada além dela pode passar do teto.
    const DISPONIBILIDADE_RESTRICOES = '/api/restricoes/equipe/disponibilidade';
    expect([...caminhos].filter((caminho) => caminho !== DISPONIBILIDADE_RESTRICOES).length).toBeLessThanOrEqual(5);
    expect(caminhos.size).toBeLessThanOrEqual(6);
    expect(caminhos.has('/api/pacientes/paciente-1/evolucoes')).toBe(false);
    expect(caminhos.has('/api/pacientes/paciente-1/tarefas-acompanhamento')).toBe(false);
    expect([...caminhos].some((caminho) => caminho.includes('/materiais'))).toBe(false);
    expect([...caminhos].some((caminho) => caminho.includes('/mobile/midias'))).toBe(false);
  });

  test('busca profissionais em paralelo, e nao em cascata sequencial, quando ha mais de uma pagina', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['profissionais.ler'] });
    const totalProfissionais = 250;
    // Atraso proposital em toda pagina: se as paginas 2 e 3 forem buscadas
    // em cascata sequencial (uma so depois que a outra terminou, como antes
    // deste incremento), o instante em que cada uma comeca fica separado por
    // ~esse atraso. Em paralelo, comecam quase juntas.
    const ATRASO_MS = 120;
    const inicioPorPagina = {};
    await page.route('**/api/profissionais**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname.endsWith('/profissional-1')) {
        await route.fallback();
        return;
      }
      const pagina = Number(url.searchParams.get('pagina') ?? '1');
      inicioPorPagina[pagina] = Date.now();
      await new Promise((resolve) => setTimeout(resolve, ATRASO_MS));
      const inicio = (pagina - 1) * 100;
      const itens = Array.from({ length: Math.min(100, totalProfissionais - inicio) }, (_, indice) => ({
        id: `profissional-${inicio + indice + 1}`,
        tenantId: 'tenant-1',
        usuarioId: `usuario-${inicio + indice + 1}`,
        nome: `Prof ${String(inicio + indice + 1).padStart(3, '0')}`,
        criadoEm: '2026-07-20T10:00:00.000Z'
      }));
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ itens, total: totalProfissionais })
      });
    });
    await page.goto('/pacientes/paciente-1?area=atendimentos&aba=historico');

    const selecaoResponsavel = page.getByLabel('Responsável');
    await expect(selecaoResponsavel.locator('option')).toHaveCount(totalProfissionais + 1);
    await expect(selecaoResponsavel.locator('option', { hasText: 'Prof 001' })).toHaveCount(1);
    await expect(selecaoResponsavel.locator('option', { hasText: 'Prof 250' })).toHaveCount(1);

    // 3 paginas para 250 itens (limite 100), e as paginas 2 e 3 comecam
    // quase juntas: se estivessem em cascata sequencial, a pagina 3 so
    // comecaria ~ATRASO_MS depois da 2.
    expect(Object.keys(inicioPorPagina).map(Number).sort((a, b) => a - b)).toEqual([1, 2, 3]);
    expect(Math.abs(inicioPorPagina[3] - inicioPorPagina[2])).toBeLessThan(ATRASO_MS / 2);
  });

  test('carrega recursos laterais somente ao abrir a subarea correspondente', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, {
      permissoesExtras: ['profissionais.ler']
    });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await expect.poll(() => prontuario.leiturasMateriais()).toBe(0);
    await expect.poll(() => prontuario.leiturasAnexos()).toBe(0);
    await expect.poll(() => prontuario.leiturasProfissionais()).toBe(0);
    await expect.poll(() => prontuario.leiturasEvolucoes()).toBe(0);
    await expect.poll(() => prontuario.leiturasTarefas()).toBe(0);

    await page.getByRole('tab', { name: 'Atendimentos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Evoluções recentes' })).toBeVisible();
    await expect.poll(() => prontuario.leiturasEvolucoes()).toBe(1);
    await expect.poll(() => prontuario.leiturasTarefas()).toBe(0);

    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Plano em acompanhamento' })).toBeVisible();
    await expect.poll(() => prontuario.leiturasTarefas()).toBe(1);

    await page.getByRole('tab', { name: 'Materiais', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Biblioteca de materiais' })).toBeVisible();
    await expect.poll(() => prontuario.leiturasMateriais()).toBe(2);
    await expect.poll(() => prontuario.leiturasAnexos()).toBe(0);
    await expect.poll(() => prontuario.leiturasProfissionais()).toBe(1);

    await page.getByRole('tab', { name: 'Documentos', exact: true }).first().click();
    await page.getByRole('tab', { name: 'Anexos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Anexos do paciente' })).toBeVisible();
    await expect.poll(() => prontuario.leiturasAnexos()).toBe(1);
  });

  test('mantem o resumo disponivel quando materiais falham', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, { falhaMateriais: true });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Materiais', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Não foi possível carregar os materiais' })).toBeVisible();
    await page.waitForTimeout(300);
    await expect.poll(() => prontuario.leiturasMateriais()).toBe(2);

    await page.getByRole('tab', { name: 'Resumo', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
  });

  test('exibe codigo de correlacao para suporte quando evolucoes falham ao carregar', async ({ page }) => {
    await prepararProntuarioMockado(page, { falhaEvolucoes: true });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Atendimentos', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Não foi possível carregar as evoluções clínicas' })).toBeVisible();
    await expect(page.getByText('Código para suporte: req-teste-8f2c4e-0001')).toBeVisible();
  });

  test('restaura deep link permitido e descarta subarea sem permissao', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1?area=plano&aba=materiais');

    await expect(page.getByRole('heading', { name: 'Biblioteca de materiais' })).toBeVisible();
    await expect(page).toHaveURL(/area=plano&aba=materiais/);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Biblioteca de materiais' })).toBeVisible();

    await page.goto('/pacientes/paciente-1?area=financeiro&aba=financeiro');
    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await expect(page).not.toHaveURL(/area=financeiro|aba=financeiro/);
  });

  test('oculta mutacoes clinicas sem as permissoes exigidas pelo backend', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesRemovidas: ['pacientes.gerenciar', 'materiais.gerenciar']
    });
    await page.goto('/pacientes/paciente-1?area=atendimentos&aba=evolucoes');

    await expect(page.getByRole('heading', { name: 'Evoluções recentes' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nova evolução clínica' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Prescrever tarefa' })).toHaveCount(0);
    await page.getByRole('tab', { name: 'Materiais', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Biblioteca de materiais' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Salvar material' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Enviar material' })).toHaveCount(0);

    await page.getByRole('tab', { name: 'Documentos', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Emitir documento' })).toHaveCount(0);
  });

  test('Fase 312 exige prévia, invalida ao editar e confirma uma única emissão', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Documentos', exact: true }).first().click();

    await page.getByLabel('Tipo').selectOption('encaminhamento');
    await page.getByLabel('Destino ou serviço *').fill('Cardiologia');
    await page.getByLabel('Motivo do encaminhamento *').fill('Avaliação solicitada para continuidade do cuidado.');
    await page.getByRole('button', { name: 'Gerar prévia completa' }).click();
    await expect(page.getByRole('heading', { name: 'Prévia completa do encaminhamento' })).toBeVisible();
    await expect(page.getByText('Destino: Cardiologia')).toBeVisible();
    const acessibilidadePrevia = await new AxeBuilder({ page })
      .include('section[aria-labelledby="previa-encaminhamento"]')
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
      .analyze();
    expect(acessibilidadePrevia.violations).toEqual([]);
    await expect(page.getByRole('button', { name: 'Confirmar emissão' })).toBeDisabled();
    await expect.poll(() => prontuario.leiturasPreviasDocumento()).toBe(1);

    await page.getByLabel('Destino ou serviço *').fill('Neurologia');
    await expect(page.getByRole('heading', { name: 'Prévia completa do encaminhamento' })).toHaveCount(0);
    await page.getByRole('button', { name: 'Gerar prévia completa' }).click();
    await expect(page.getByText('Destino: Neurologia')).toBeVisible();
    await page.getByLabel(/Conferi a prévia completa/).check();
    await page.getByRole('button', { name: 'Confirmar emissão' }).click();

    await expect(page.getByText('Encaminhamento emitido. Confira o documento antes de imprimir.')).toBeVisible();
    await expect.poll(() => prontuario.corpoDocumentoEmitido()).toEqual(expect.objectContaining({
      tipo: 'encaminhamento', confirmacao: true, hashPrevia: expect.any(String), chaveEmissao: expect.any(String),
      encaminhamento: expect.objectContaining({ destinoServico: 'Neurologia' })
    }));
    await expect(page.getByRole('button', { name: 'Enviar por e-mail' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Imprimir / salvar PDF' })).toBeVisible();
    await expect(page.getByText(/Destino: Neurologia/)).toBeVisible();
    let pedidosCancelamento = 0;
    page.on('request', (pedido) => { if (pedido.url().endsWith('/cancelamento')) pedidosCancelamento += 1; });
    const abrirCancelamento = page.getByRole('button', { name: 'Cancelar', exact: true });
    const cancelamento = page.getByRole('dialog', { name: 'Cancelar documento?' });
    // Desistir, de qualquer jeito, não cancela o documento.
    for (const desistir of [
      () => cancelamento.getByRole('button', { name: 'Voltar' }).click(),
      () => cancelamento.getByRole('button', { name: 'Fechar' }).click(),
      () => page.keyboard.press('Escape')
    ]) {
      await abrirCancelamento.click();
      await cancelamento.getByLabel('Motivo (opcional)').fill('Texto abandonado.');
      await desistir();
      await expect(cancelamento).toHaveCount(0);
      await expect(abrirCancelamento).toBeFocused();
    }
    expect(pedidosCancelamento).toBe(0);
    await abrirCancelamento.click();
    await expect(cancelamento).toContainText('Encaminhamento');
    await expect(cancelamento.getByLabel('Motivo (opcional)')).toHaveValue('');
    const acessibilidadeCancelamento = await new AxeBuilder({ page }).include('[role="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(acessibilidadeCancelamento.violations).toEqual([]);
    await cancelamento.getByLabel('Motivo (opcional)').fill('Correção do conteúdo solicitado.');
    // Uma falha não fecha a janela nem perde o motivo.
    await page.route('**/cancelamento', (rota) => rota.fulfill({ status: 503, contentType: 'application/json', body: '{}' }), { times: 1 });
    await cancelamento.getByRole('button', { name: 'Cancelar documento' }).click();
    await expect(cancelamento.getByRole('alert')).toBeVisible();
    await expect(cancelamento.getByLabel('Motivo (opcional)')).toHaveValue('Correção do conteúdo solicitado.');
    await cancelamento.getByRole('button', { name: 'Cancelar documento' }).click();
    await expect(cancelamento).toHaveCount(0);
    await expect(page.getByText('Documento cancelado. O registro continua no histórico.')).toBeVisible();
    await expect(page.getByText('Encaminhamento (cancelado)')).toBeVisible();
    await page.getByRole('button', { name: 'Ver' }).click();
    await expect(page.getByText(/CANCELADO\./)).toBeVisible();
    await expect(page.getByText('Motivo: Correção do conteúdo solicitado.')).toBeVisible();
  });

  test('preserva foco e tarefa em edicao quando a troca por teclado e cancelada', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1?area=plano&aba=acompanhamento');

    await page.getByLabel('Título da tarefa').fill('Revisar diário alimentar');
    const abaAcompanhamento = page.getByRole('tab', { name: 'Acompanhamento', exact: true });
    await abaAcompanhamento.focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('alertdialog', { name: 'Sair sem salvar' })).toBeVisible();
    await page.getByRole('alertdialog', { name: 'Sair sem salvar' }).getByRole('button', { name: 'Continuar editando' }).click();
    await expect(abaAcompanhamento).toBeFocused();
    await expect(page.getByLabel('Título da tarefa')).toHaveValue('Revisar diário alimentar');
    await expect(abaAcompanhamento).toHaveAttribute('aria-selected', 'true');
  });

  test('C2-F04 protege cadastro pendente e restaura foco ao continuar', async ({ page }, testInfo) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');
    const abrir = page.getByRole('button', { name: 'Editar cadastro do paciente' });
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await abrir.click();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cadastro).toBeHidden();
    await abrir.click();
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('Pessoa Sintética Editada');
    await page.keyboard.press('Escape');
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    await expect(confirmar.getByText('Identificação', { exact: true })).toBeVisible();
    await expect(confirmar.getByRole('button', { name: 'Continuar editando' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(confirmar.getByRole('button', { name: 'Sair sem salvar', exact: true })).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(confirmar.getByRole('button', { name: 'Continuar editando' })).toBeFocused();
    expect((await new AxeBuilder({ page }).include('[role$="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
    await page.screenshot({ path: testInfo.outputPath('cadastro-pendente.png') });
    await page.keyboard.press('Escape');
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveValue('Pessoa Sintética Editada');
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await confirmar.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(cadastro).toBeHidden();
    await abrir.click();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).not.toHaveValue('Pessoa Sintética Editada');
    await assertSemOverflowHorizontal(page);
  });

  test('C2-F04 cancela link de outro paciente e preserva contato', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('sintetico@example.com');
    await cadastro.getByRole('link', { name: 'Ana Souza homonima' }).click();
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    await expect(confirmar.getByText('Contato e endereço', { exact: true })).toBeVisible();
    await confirmar.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(page).toHaveURL(/paciente-1$/);
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('sintetico@example.com');
  });

  test('C2-F04 ACK antigo e falha não descartam edição posterior', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let concluir;
    const resposta = new Promise((resolve) => { concluir = resolve; });
    let recebeu = false;
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', async (route) => {
      recebeu = true;
      await resposta;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().postDataJSON()) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('primeiro@example.com');
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await expect.poll(() => recebeu).toBe(true);
    await cadastro.getByLabel('E-mail', { exact: true }).fill('segundo@example.com');
    concluir();
    await expect(cadastro.getByText('Seção salva com segurança.', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    await expect(confirmar).toBeVisible();
    await confirmar.getByRole('button', { name: 'Continuar editando' }).click();
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: 503, body: 'Indisponível' }));
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toBeVisible();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('segundo@example.com');
    await page.keyboard.press('Escape');
    await expect(confirmar).toBeVisible();
  });

  test('C2-F04 falha parcial de identificação informa gravação já confirmada', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let basicos = 0;
    let nomePersistido = 'Ana Souza';
    await page.route('**/api/pacientes/paciente-1', async (route) => {
      if (route.request().method() !== 'PATCH') {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'paciente-1', nome: nomePersistido, dataNascimento: '1990-04-12' }) });
      }
      nomePersistido = route.request().postDataJSON().nome;
      basicos += 1;
      await route.fulfill({ status: 204 });
    });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/identificacao', (route) => route.fulfill({ status: 503, body: 'Indisponível' }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('Pessoa Sintética');
    await cadastro.getByLabel('Apelido ou nome de uso').fill('Uso sintético');
    const identificacao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Identificação', exact: true }) });
    await identificacao.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toContainText('Nome e data de nascimento foram salvos');
    expect(basicos).toBe(1);
    await expect(cadastro.getByLabel('Apelido ou nome de uso')).toHaveValue('Uso sintético');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Sair sem salvar cadastro' }).getByText('Identificação', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveValue('Pessoa Sintética');
  });

  test('C2-F04 resposta de leitura antiga não substitui cadastro reaberto', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let liberar;
    const espera = new Promise((resolve) => { liberar = resolve; });
    let leituras = 0;
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro', async (route) => {
      leituras += 1;
      const primeira = leituras === 1;
      if (primeira) await espera;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ identificacao: { nomeUso: primeira ? 'Origem antiga' : 'Origem atual' } }) });
    });
    await page.goto('/pacientes/paciente-1');
    const abrir = page.getByRole('button', { name: 'Editar cadastro do paciente' });
    await abrir.click();
    await expect.poll(() => leituras).toBe(1);
    await page.keyboard.press('Escape');
    await abrir.click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await expect(cadastro.getByLabel('Apelido ou nome de uso')).toHaveValue('Origem atual');
    const respostaAntiga = page.waitForResponse(async (resposta) => resposta.url().endsWith('/perfil-cadastro') && (await resposta.json()).identificacao?.nomeUso === 'Origem antiga');
    liberar();
    await respostaAntiga;
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(resolve)));
    await expect(cadastro.getByLabel('Apelido ou nome de uso')).toHaveValue('Origem atual');
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('Edição atual');
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Sair sem salvar cadastro' })).toBeVisible();
  });

  test('C2-F04 fiscal ignora metadados de leitura e preserva campos autorizados', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['agenda.financeiro.ler'] });
    let enviado;
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/fiscal', async (route) => {
      if (route.request().method() === 'PATCH') enviado = route.request().postDataJSON();
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ nomePagador: 'Pagador sintético', documentoPagador: 'Documento sintético', atualizadoEm: '2026-01-01T00:00:00Z' }) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Nome do pagador', { exact: true }).fill('Outro pagador');
    await cadastro.getByRole('button', { name: 'Salvar dados fiscais' }).click();
    await expect(cadastro.getByText('Seção salva com segurança.', { exact: true })).toBeVisible();
    expect(enviado).toMatchObject({ nomePagador: 'Outro pagador', documentoPagador: 'Documento sintético' });
    expect(enviado).not.toHaveProperty('atualizadoEm');
    await page.keyboard.press('Escape');
    await expect(cadastro).toBeHidden();
  });

  test('C2-F04 remoção não suportada de nascimento não produz falso save', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let gravacoes = 0;
    await page.route('**/api/pacientes/paciente-1', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      gravacoes += 1;
      await route.fulfill({ status: 204 });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Data de nascimento', { exact: true }).fill('');
    const identificacao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Identificação', exact: true }) });
    await identificacao.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toContainText('A remoção da data de nascimento não está disponível');
    expect(gravacoes).toBe(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Sair sem salvar cadastro' })).toBeVisible();
  });

  test('C2-F04 cancelamento nativo não repete navegação descartada anteriormente', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1?area=plano&aba=acompanhamento');
    await page.getByLabel('Título da tarefa').fill('Tarefa sintética pendente');
    const abrir = page.getByRole('button', { name: 'Editar cadastro do paciente' });
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await abrir.click();
    await cadastro.getByLabel('E-mail', { exact: true }).fill('sintetico@example.com');
    await cadastro.getByRole('link', { name: 'Ana Souza homonima' }).click();
    let dialogos = 0;
    page.on('dialog', async (dialog) => { dialogos += 1; await dialog.dismiss(); });
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect.poll(() => dialogos).toBe(1);
    await abrir.click();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(cadastro).toBeHidden();
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    expect(dialogos).toBe(1);
    await expect(page.getByLabel('Título da tarefa')).toHaveValue('Tarefa sintética pendente');
  });

  test('C2-F04 save confirmado não depende da leitura de qualidade nem limpa outra seção', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(route.request().postDataJSON()) }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('sintetico@example.com');
    await cadastro.getByLabel('Categoria do paciente').fill('Categoria sintética');
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/qualidade-acesso', (route) => route.fulfill({ status: 503, body: 'Indisponível' }));
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toContainText('Os dados foram salvos');
    await page.keyboard.press('Escape');
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    await expect(confirmar.getByText('Operação e responsável', { exact: true })).toBeVisible();
    await expect(confirmar.getByText('Contato e endereço', { exact: true })).toHaveCount(0);
  });

  test('C2-F04 carga falha não habilita escrita e não consulta fiscal sem permissão', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let fiscal = 0;
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/fiscal', async (route) => { fiscal += 1; await route.fulfill({ status: 403 }); });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro', (route) => route.fulfill({ status: 503, body: 'Indisponível' }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await expect(cadastro.getByRole('alert')).toBeVisible();
    await expect(cadastro.getByRole('button', { name: /Salvar/ })).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(cadastro).toBeHidden();
    expect(fiscal).toBe(0);
  });

  test('C2-F04 recarga nativa cancelada mantém cadastro pendente', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('Pessoa Sintética Pendente');
    let dialogos = 0;
    page.on('dialog', async (dialog) => { expect(dialog.type()).toBe('beforeunload'); dialogos += 1; await dialog.dismiss(); });
    await page.evaluate(() => window.location.reload());
    await expect.poll(() => dialogos).toBe(1);
    expect(dialogos).toBe(1);
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveValue('Pessoa Sintética Pendente');
  });

  test('C2-F04 reabertura usa básicos atuais autorizados e não props antigas da ficha', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let nomePersistido = 'Nome atual confirmado';
    await page.route('**/api/pacientes/paciente-1', async (route) => {
      if (route.request().method() === 'PATCH') nomePersistido = route.request().postDataJSON().nome;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'paciente-1', nome: nomePersistido, dataNascimento: '1990-04-12' }) });
    });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/identificacao', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
    await page.goto('/pacientes/paciente-1');
    const abrir = page.getByRole('button', { name: 'Editar cadastro do paciente' });
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await abrir.click();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveValue('Nome atual confirmado');
    const identificacao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Identificação', exact: true }) });
    for (const nome of ['Primeiro ACK', 'Segundo ACK']) {
      await cadastro.getByLabel('Nome completo', { exact: true }).fill(nome);
      await identificacao.getByRole('button', { name: 'Salvar seção' }).click();
      await expect(identificacao.getByRole('button', { name: 'Salvar seção' })).toBeEnabled();
      expect(nomePersistido).toBe(nome);
    }
    await page.keyboard.press('Escape');
    await abrir.click();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveValue('Segundo ACK');
  });

  for (const caso of [
    { nome: 'acesso negado', status: 403, corpo: {} },
    { nome: 'identidade divergente', status: 200, corpo: { id: 'paciente-2', nome: 'Outro sintético' } }
  ]) {
    test(`C2-F04 básicos com ${caso.nome} não habilitam edição`, async ({ page }) => {
      await prepararProntuarioMockado(page);
      await page.route('**/api/pacientes/paciente-1', (route) => route.fulfill({ status: caso.status, contentType: 'application/json', body: JSON.stringify(caso.corpo) }));
      await page.goto('/pacientes/paciente-1');
      await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
      const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
      await expect(cadastro.getByRole('alert')).toBeVisible();
      await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveCount(0);
      await expect(cadastro.getByRole('button', { name: /Salvar/ })).toHaveCount(0);
    });
  }

  test('C2-F04 foco da edição retorna ao campo após qualidade mudar durante confirmação', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let concluir;
    const espera = new Promise((resolve) => { concluir = resolve; });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', async (route) => {
      await espera;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('primeiro@example.com');
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/qualidade-acesso', (route) => route.fulfill({ status: 503, body: 'Indisponível' }));
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await cadastro.getByLabel('E-mail', { exact: true }).fill('segundo@example.com');
    await page.keyboard.press('Escape');
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    await expect(confirmar.getByRole('button', { name: 'Sair sem salvar', exact: true })).toBeDisabled();
    concluir();
    await expect(confirmar.getByRole('button', { name: 'Sair sem salvar', exact: true })).toBeEnabled();
    await confirmar.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('segundo@example.com');
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toBeFocused();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toBeInViewport();
  });

  test('C2-F04 lista quatro seções, aceita fonte ampliada e reconhece reversão ao original', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['agenda.financeiro.ler'] });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/fiscal', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ nomePagador: 'Pagador sintético' }) }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    const campos = [
      { rotulo: 'Apelido ou nome de uso', novo: 'Nome sintético' },
      { rotulo: 'E-mail', novo: 'teste@example.com' },
      { rotulo: 'Categoria do paciente', novo: 'Categoria sintética' },
      { rotulo: 'Nome do pagador', novo: 'Outro pagador' }
    ];
    const originais = [];
    for (const campo of campos) {
      const entrada = cadastro.getByLabel(campo.rotulo, { exact: true });
      originais.push(await entrada.inputValue());
      await entrada.fill(campo.novo);
    }
    await page.keyboard.press('Escape');
    const confirmar = page.getByRole('dialog', { name: 'Sair sem salvar cadastro' });
    for (const secao of ['Identificação', 'Contato e endereço', 'Operação e responsável', 'Dados fiscais opcionais']) {
      await expect(confirmar.getByText(secao, { exact: true })).toBeVisible();
    }
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await assertSemOverflowHorizontal(page);
    await expect(confirmar.getByRole('button', { name: 'Continuar editando' })).toBeVisible();
    expect((await new AxeBuilder({ page }).include('[role$="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
    await confirmar.getByRole('button', { name: 'Continuar editando' }).click();
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    for (let indice = 0; indice < campos.length; indice += 1) {
      await cadastro.getByLabel(campos[indice].rotulo, { exact: true }).fill(originais[indice]);
    }
    await page.keyboard.press('Escape');
    await expect(cadastro).toBeHidden();
    await expect(confirmar).toHaveCount(0);
  });

  test('C2-F04 descarte confirmado navega e não transporta edição para destino negado', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-2/**', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Acesso não autorizado.' }) }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('Edição exclusiva do primeiro contexto');
    await cadastro.getByRole('link', { name: 'Ana Souza homonima' }).click();
    await page.getByRole('button', { name: 'Sair sem salvar', exact: true }).click();
    await expect(page).toHaveURL(/\/pacientes\/paciente-2$/);
    await expect(page.getByLabel('Nome completo', { exact: true })).toHaveCount(0);
    await expect(page.locator('[role$="dialog"]')).toHaveCount(0);
    await expect(page.getByText('Edição exclusiva do primeiro contexto', { exact: true })).toHaveCount(0);
  });

  test('C2-F05 resumo navega aos campos, preserva entrada e remove só o erro editado', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ statusCode: 400, error: 'Bad Request', message: [
      'email must be an email', 'endereco.cep must be shorter than or equal to 12 characters'
    ] }) }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('erro-sintetico');
    await cadastro.getByLabel('CEP', { exact: true }).fill('1234567890123');
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    const resumo = cadastro.getByRole('region', { name: 'Revise os campos indicados' });
    await expect(resumo).toBeFocused();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    await resumo.getByRole('button', { name: /CEP:/ }).click();
    await expect(cadastro.getByLabel('CEP', { exact: true })).toBeFocused();
    await expect(cadastro.getByLabel('CEP', { exact: true })).toBeInViewport();
    await cadastro.getByLabel('CEP', { exact: true }).fill('12345-678');
    await expect(resumo.getByRole('button', { name: /CEP:/ })).toHaveCount(0);
    await expect(resumo.getByRole('button', { name: /E-mail:/ })).toHaveCount(1);
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('erro-sintetico');
    await expect(cadastro.getByLabel('CEP', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('C2-F05 payload desconhecido não aparece na mensagem pública', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: 403, contentType: 'application/json', body: JSON.stringify({ message: 'Detalhe privado sintético, outro prontuário' }) }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toContainText('Você não tem permissão para salvar esta seção.');
    await expect(cadastro.getByText('Detalhe privado sintético, outro prontuário')).toHaveCount(0);
    await expect(cadastro.getByRole('region', { name: 'Revise os campos indicados' })).toHaveCount(0);
  });

  for (const caso of [
    { status: 401, texto: 'Sua sessão expirou.' },
    { status: 404, texto: 'Este cadastro não está disponível' },
    { status: 409, texto: 'Confira os dados atuais' },
    { status: 429, texto: 'Muitas tentativas.' },
    { status: 503, texto: 'Não foi possível concluir a operação agora.' },
    { status: 400, texto: 'Revise os dados e tente novamente.' }
  ]) {
    test(`C2-F05 status ${caso.status} tem alerta público e preserva pendências`, async ({ page }) => {
      await prepararProntuarioMockado(page);
      await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: caso.status, contentType: 'application/json', body: JSON.stringify({ message: 'Mensagem privada sintética' }) }));
      await page.goto('/pacientes/paciente-1');
      await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
      const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
      await cadastro.getByLabel('E-mail', { exact: true }).fill('preservado@example.com');
      const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
      await contato.getByRole('button', { name: 'Salvar seção' }).click();
      await expect(cadastro.getByRole('alert')).toContainText(caso.texto);
      await expect(cadastro.getByText('Mensagem privada sintética')).toHaveCount(0);
      await expect(cadastro.getByRole('region', { name: 'Revise os campos indicados' })).toHaveCount(0);
      await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('preservado@example.com');
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog', { name: 'Sair sem salvar cadastro' })).toBeVisible();
    });
  }

  test('C2-F05 resposta anterior não marca campo editado mesmo com retorno ao valor original', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let liberar;
    const espera = new Promise((resolve) => { liberar = resolve; });
    let recebeu = false;
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', async (route) => {
      recebeu = true;
      await espera;
      await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ message: ['email must be an email', 'endereco.cep must be shorter than or equal to 12 characters'] }) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('E-mail', { exact: true }).fill('primeiro@example.com');
    await cadastro.getByLabel('CEP', { exact: true }).fill('1234567890123');
    const contato = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Contato e endereço', exact: true }) });
    await contato.getByRole('button', { name: 'Salvar seção' }).click();
    await expect.poll(() => recebeu).toBe(true);
    await cadastro.getByLabel('E-mail', { exact: true }).fill('segundo@example.com');
    await cadastro.getByLabel('E-mail', { exact: true }).fill('primeiro@example.com');
    liberar();
    const resumo = cadastro.getByRole('region', { name: 'Revise os campos indicados' });
    await expect(resumo.getByRole('button', { name: /CEP:/ })).toHaveCount(1);
    await expect(resumo.getByRole('button', { name: /E-mail:/ })).toHaveCount(0);
    await expect(cadastro.getByLabel('E-mail', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toBeFocused();
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveValue('primeiro@example.com');
  });

  test('C2-F05 erros de seções diferentes preservam vínculos, teclado e descrição acessível', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/contato', (route) => route.fulfill({ status: 400, json: { message: ['email must be an email'] } }));
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/operacao', (route) => route.fulfill({ status: 400, json: { message: ['responsavel.nome must be shorter than or equal to 180 characters'] } }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    for (const titulo of ['Contato e endereço', 'Operação e responsável']) {
      const secao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: titulo, exact: true }) });
      await secao.getByRole('button', { name: 'Salvar seção' }).click();
      await expect(cadastro.getByRole('region', { name: 'Revise os campos indicados' })).toBeFocused();
    }
    const resumo = cadastro.getByRole('region', { name: 'Revise os campos indicados' });
    await expect(resumo.getByRole('button')).toHaveCount(2);
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toHaveAccessibleDescription('Informe um e-mail válido.');
    await page.keyboard.press('Tab');
    await expect(resumo.getByRole('button', { name: /E-mail:/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(cadastro.getByLabel('E-mail', { exact: true })).toBeFocused();
    await cadastro.getByLabel('E-mail', { exact: true }).fill('corrigido@example.com');
    await expect(resumo.getByRole('button')).toHaveCount(1);
    await expect(cadastro.getByLabel('Responsável', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    expect((await new AxeBuilder({ page }).include('[role$="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  });

  test('C2-F05 identificação parcialmente salva associa erro somente ao campo da segunda escrita', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await route.fulfill({ status: 204 });
    });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/identificacao', (route) => route.fulfill({ status: 400, json: { message: ['nomeUso must be shorter than or equal to 180 characters'] } }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Apelido ou nome de uso').fill('x'.repeat(181));
    const identificacao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Identificação', exact: true }) });
    await identificacao.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('alert')).toContainText('Nome e data de nascimento foram salvos.');
    await expect(cadastro.getByLabel('Apelido ou nome de uso')).toHaveAttribute('aria-invalid', 'true');
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).not.toHaveAttribute('aria-invalid', 'true');
    await expect(cadastro.getByLabel('Apelido ou nome de uso')).toHaveValue('x'.repeat(181));
  });

  test('C2-F05 erro fiscal fica limitado à seção autorizada e mantém fonte ampliada', async ({ page }, testInfo) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['agenda.financeiro.ler'] });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/fiscal', (route) => route.fulfill(route.request().method() === 'PATCH'
      ? { status: 400, json: { message: ['cpf must match /^\\d{11}$/ regular expression', 'documentoPagador must be a string'] } }
      : { status: 200, json: {} }));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('CPF do paciente').fill('123');
    await cadastro.getByRole('button', { name: 'Salvar dados fiscais' }).click();
    const resumo = cadastro.getByRole('region', { name: 'Revise os campos indicados' });
    await expect(resumo.getByRole('button', { name: /CPF do paciente:/ })).toBeVisible();
    await expect(resumo.getByRole('button')).toHaveCount(1);
    await expect(cadastro.getByText('documentoPagador', { exact: false })).toHaveCount(0);
    await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
    await assertSemOverflowHorizontal(page);
    const medidas = await cadastro.locator('div.overflow-y-auto').last().evaluate((elemento) => ({ largura: elemento.clientWidth, conteudo: elemento.scrollWidth,
      excessos: Array.from(elemento.querySelectorAll('div, section, button, input, select, p')).filter((item) => item.getBoundingClientRect().right > elemento.getBoundingClientRect().right + 1).map((item) => ({ tag: item.tagName, classes: item.className, largura: Math.round(item.getBoundingClientRect().width) })).slice(-12)
    }));
    expect(medidas.conteudo, JSON.stringify(medidas.excessos)).toBeLessThanOrEqual(medidas.largura + 1);
    await resumo.getByRole('button', { name: /CPF do paciente:/ }).click();
    await expect(cadastro.getByLabel('CPF do paciente')).toBeFocused();
    await expect(cadastro.getByLabel('CPF do paciente')).toBeInViewport();
    const mensagemId = await cadastro.getByLabel('CPF do paciente').getAttribute('aria-describedby');
    await expect(page.locator(`[id="${mensagemId}"]`)).toBeInViewport();
    await page.screenshot({ path: testInfo.outputPath('erros-cadastro.png') });
    expect((await new AxeBuilder({ page }).include('[role$="dialog"]').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  });

  test('C2-F05 erro dos básicos aponta ao nome e impede a segunda escrita', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let segundaEscrita = 0;
    await page.route('**/api/pacientes/paciente-1', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await route.fulfill({ status: 400, json: { message: ['nome must be shorter than or equal to 180 characters'] } });
    });
    await page.route('**/api/pacientes/paciente-1/perfil-cadastro/identificacao', async (route) => { segundaEscrita += 1; await route.fulfill({ status: 200, json: {} }); });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente', exact: true });
    await cadastro.getByLabel('Nome completo', { exact: true }).fill('x'.repeat(181));
    const identificacao = cadastro.locator('section').filter({ has: page.getByRole('heading', { name: 'Identificação', exact: true }) });
    await identificacao.getByRole('button', { name: 'Salvar seção' }).click();
    await expect(cadastro.getByRole('region', { name: 'Revise os campos indicados' }).getByRole('button', { name: /Nome completo:/ })).toBeVisible();
    await expect(cadastro.getByLabel('Nome completo', { exact: true })).toHaveAttribute('aria-invalid', 'true');
    expect(segundaEscrita).toBe(0);
  });

  test('revisa qualidade cadastral e revoga convite pendente sem expor token anterior', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente' });
    await expect(cadastro.getByRole('heading', { name: 'Qualidade do cadastro' })).toBeVisible();
    await expect(cadastro.getByRole('progressbar', { name: 'Percentual do cadastro preenchido' })).toHaveAttribute('aria-valuenow', '68');
    await expect(cadastro.getByText(/Revisar: CEP, Endereco/)).toBeVisible();
    await expect(cadastro.getByText('Possíveis cadastros duplicados')).toBeVisible();
    await expect(cadastro.getByRole('link', { name: 'Ana Souza homonima' })).toHaveAttribute('href', '/pacientes/paciente-2');
    await expect(cadastro.getByText('Convite pendente', { exact: true })).toBeVisible();
    await expect(cadastro.getByText(/E-mail: permitido - WhatsApp: desativado/)).toBeVisible();
    await expect(cadastro.locator('a[href*="primeiro-acesso"]')).toHaveCount(0);

    await cadastro.getByRole('button', { name: 'Revogar convite' }).click();
    const confirmacao = page.getByRole('alertdialog', { name: 'Revogar convite pendente' });
    await confirmacao.getByRole('button', { name: 'Revogar convite' }).click();
    await expect.poll(() => prontuario.revogouConvite()).toBe(true);
    await expect(cadastro.getByText('Convite revogado', { exact: true })).toBeVisible();
    await expect(cadastro.getByText('Convite pendente revogado. O link anterior não pode mais ser utilizado.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('distingue desativar conta de acesso e solicitar eliminacao de dados LGPD, sem excluir paciente generico', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, { statusPortalInicial: 'acesso_ativo' });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    const cadastro = page.getByRole('dialog', { name: 'Cadastro do paciente' });
    await expect(cadastro.getByRole('heading', { name: 'Privacidade e LGPD' })).toBeVisible();
    await expect(cadastro.getByText('Acesso ativo', { exact: true })).toBeVisible();

    await cadastro.getByRole('button', { name: 'Desativar conta de acesso' }).click();
    const confirmacaoConta = page.getByRole('alertdialog', { name: 'Desativar conta de acesso' });
    await expect(confirmacaoConta.getByText(/prontuário.*não são alterados nem apagados/)).toBeVisible();
    await confirmacaoConta.getByRole('button', { name: 'Desativar conta' }).click();
    await expect.poll(() => prontuario.desativouContaAcesso()).toBe(true);
    await expect(cadastro.getByText('Acesso desativado', { exact: true })).toBeVisible();
    await expect(cadastro.getByText('Conta de acesso desativada. O prontuário do paciente não foi alterado.')).toBeVisible();

    await cadastro.getByRole('button', { name: 'Solicitar eliminação de dados (LGPD)' }).click();
    const confirmacaoLgpd = page.getByRole('alertdialog', { name: 'Solicitar eliminação de dados (LGPD)' });
    await expect(confirmacaoLgpd.getByText(/prazo legal de guarda/)).toBeVisible();
    await confirmacaoLgpd.getByRole('button', { name: 'Solicitar eliminação' }).click();
    await expect.poll(() => prontuario.solicitacoesEliminacaoLgpd()).toBe(1);
    await expect(cadastro.getByText(/Solicitação registrada\. O prontuário permanece retido/)).toBeVisible();
    await expect(cadastro.getByText(/Retido até.*prontuario_clinico_20_anos.*Nada foi apagado/)).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('organiza as funcoes do prontuario em areas clinicas', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    const areas = page.getByRole('tablist', { name: 'Áreas principais do prontuário' });
    await expect(areas.getByRole('tab', { name: 'Resumo' })).toBeVisible();
    await expect(areas.getByRole('tab', { name: 'Atendimentos' })).toBeVisible();
    await expect(areas.getByRole('tab', { name: 'Avaliações' })).toBeVisible();
    await expect(areas.getByRole('tab', { name: 'Plano' })).toBeVisible();
    await expect(areas.getByRole('tab', { name: 'Documentos' })).toBeVisible();
    await expect(areas.getByRole('tab', { name: 'Financeiro' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Revisar falha de comunicação' })).toBeVisible();
    await page.getByRole('button', { name: 'Abrir ação' }).click();
    await expect(page.getByRole('heading', { name: 'Mensagens do paciente' })).toBeVisible();

    await areas.getByRole('tab', { name: 'Plano' }).click();
    await expect(page.getByRole('heading', { name: 'Plano de acompanhamento' })).toBeVisible();
    await expect(page.getByRole('tablist', { name: 'Subáreas de Plano' }).getByRole('tab', { name: 'Acompanhamento' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('oferece consulta real do plano sem controles mutaveis para leitor', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler'] });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();

    await expect(page.getByText('Acesso somente para consulta.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plano de manutenção' }).first()).toBeVisible();
    await expect(page.getByText('Aveia em flocos', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Trocas registradas pelo paciente' })).toBeVisible();
    await expect(page.getByText('Escolheu Pao integral.')).toBeVisible();
    const consultarHistorica = page.getByRole('button', { name: 'Consultar versão 0' });
    await consultarHistorica.focus();
    await consultarHistorica.press('Enter');
    await expect(page.getByText('Objetivo preservado da versão histórica.')).toBeVisible();
    await expect(page.getByText('Sopa de legumes', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Acompanhamento factual da versão 0' })).toBeVisible();
    await expect(page.getByText('75% declarado pelo paciente')).toBeVisible();
    await expect(page.getByText('Percentual não informado')).toBeVisible();
    await expect(page.getByText('Check-in semanal')).toBeVisible();
    await expect(page.getByText('1 envio sem data de envio não foi atribuído a esta versão.')).toBeVisible();
    await expect(page.getByText('Voltou ao alimento principal.')).toBeVisible();
    await expect(page.getByText(/não comprovam consumo real/)).toBeVisible();
    const acessibilidade = await new AxeBuilder({ page })
      .include('section[aria-labelledby="acompanhamento-versao-0"]')
      .analyze();
    expect(acessibilidade.violations).toEqual([]);
    await page.getByRole('button', { name: 'Próxima página de check-ins' }).click();
    await expect(page.getByText('60% declarado pelo paciente')).toBeVisible();
    await expect(page.getByText('75% declarado pelo paciente')).toHaveCount(0);
    await page.getByRole('button', { name: 'Página anterior de check-ins' }).click();
    await expect(page.getByText('75% declarado pelo paciente')).toBeVisible();
    await page.getByRole('button', { name: 'Consultar versão 2' }).click();
    await expect(page.getByText('Rascunho descartado preservado.')).toBeVisible();
    await expect(page.getByText('Esta versão não foi publicada; não existe janela factual de acompanhamento.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Acompanhamento factual da versão 2' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Criar plano', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Arquivar', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Salvar rascunho', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Revisar', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Publicar', exact: true })).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('ignora resposta historica atrasada depois de voltar para a versao atual', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['planos_alimentares.ler'],
      atrasoVersaoHistoricaMs: 600
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();

    await page.getByRole('button', { name: 'Consultar versão 0' }).click();
    await page.getByRole('button', { name: 'Consultar versão 1' }).click();

    await expect(page.getByRole('heading', { name: 'Acompanhamento factual da versão 1' })).toBeVisible();
    await page.waitForTimeout(800);
    await expect(page.getByText('Objetivo preservado da versão histórica.')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Acompanhamento factual da versão 1' })).toBeVisible();
  });

  test('mantem editor disponivel para profissional com permissao de gestao', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['planos_alimentares.ler', 'planos_alimentares.gerenciar']
    });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();

    await expect(page.getByLabel('Novo plano')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Criar plano' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Arquivar' })).toBeVisible();
    await expect(page.getByText('Acesso somente para consulta.')).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('lista totais salvos das versões e pagina sem carregar versões por card', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler'] });
    const consultas = [];
    let falharDetalhePlano26 = false;
    const versao = (id, numero, status, valores) => ({
      id, numero, status, criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z',
      resumoNutricional: { estado: 'completo', ...valores }
    });
    const criarPlanoResumo = (id, numero = 1, comRascunho = false) => ({
      id, pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: `Plano sintético ${id}`,
      criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z',
      current: versao(`${id}-publicada`, numero, 'publicada', { energiaKcal: 1800, proteinasG: 90, carboidratosG: 200, gordurasG: 60 }),
      ...(comRascunho ? { draft: versao(`${id}-rascunho`, numero + 1, 'rascunho', { energiaKcal: 0, proteinasG: 10, carboidratosG: 0, gordurasG: 2 }) } : {}),
      historicoQuantidade: 0
    });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares*', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== '/api/pacientes/paciente-1/planos-alimentares') return route.fallback();
      const pagina = Number(url.searchParams.get('pagina') ?? 1);
      consultas.push({ pagina, limite: Number(url.searchParams.get('limite')) });
      const itens = pagina === 1
        ? [criarPlanoResumo('plano-01', 1, true), ...Array.from({ length: 24 }, (_, i) => criarPlanoResumo(`plano-${String(i + 2).padStart(2, '0')}`))]
        : [criarPlanoResumo('plano-26')];
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens, total: 26, pagina, limite: 25 }) });
    });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-01', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 'plano-01', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano sintético plano-01',
        criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z',
        current: { id: 'publicada', numero: 1, status: 'publicada', criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z', refeicoes: [] },
        historico: []
      })
    }));
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-26', async (route) => {
      if (falharDetalhePlano26) {
        falharDetalhePlano26 = false;
        await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Falha sintética.' }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 'plano-26', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano sintético plano-26',
        criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z', current: undefined,
        historico: []
      }) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();

    await expect(page.getByText('Rascunho v2 · Salvo')).toBeVisible();
    await expect(page.getByText('Publicado v1 · Salvo').first()).toBeVisible();
    await expect(page.getByText('1.800 kcal').first()).toBeVisible();
    await expect(page.getByText('0 kcal', { exact: true })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Página 1 de 2' })).toBeVisible();
    await page.getByRole('button', { name: 'Próxima página de planos' }).click();
    await expect(page.getByRole('button', { name: 'Plano sintético plano-26', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plano sintético plano-26' })).toBeVisible();
    await expect.poll(() => [...new Set(consultas.map((consulta) => consulta.pagina))].sort()).toEqual([1, 2]);
    expect(consultas.every((consulta) => consulta.limite === 25)).toBe(true);
    await page.getByRole('button', { name: 'Página anterior de planos' }).click();
    await expect(page.getByText('Rascunho v2 · Salvo')).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Página 1 de 2' })).toBeVisible();
    falharDetalhePlano26 = true;
    await page.getByRole('button', { name: 'Próxima página de planos' }).click();
    await expect(page.getByRole('tabpanel', { name: 'Plano alimentar' }).getByRole('alert')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Plano sintético plano-01', exact: true })).toBeVisible();
    await expect(page.getByRole('article').getByRole('heading', { name: 'Plano sintético plano-01' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Página 1 de 2' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
    const acessibilidade = await new AxeBuilder({ page }).include('nav[aria-label="Paginação de planos alimentares"]').analyze();
    expect(acessibilidade.violations).toEqual([]);
  });

  test('oculta imediatamente os macros anteriores durante a troca de paciente na mesma tela', async ({ page }) => {
    test.setTimeout(60_000);
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler'] });
    let liberarListaPacienteB;
    let sinalizarListaPacienteB;
    let liberarProntuarioPacienteB;
    let sinalizarProntuarioPacienteB;
    const listaPacienteBIniciada = new Promise((resolve) => { sinalizarListaPacienteB = resolve; });
    const respostaPacienteB = new Promise((resolve) => { liberarListaPacienteB = resolve; });
    const prontuarioPacienteBIniciado = new Promise((resolve) => { sinalizarProntuarioPacienteB = resolve; });
    const respostaProntuarioPacienteB = new Promise((resolve) => { liberarProntuarioPacienteB = resolve; });
    const resumo = (id, titulo, energiaKcal) => ({
      id, pacienteId: id === 'plano-paciente-a' ? 'paciente-1' : 'paciente-2', profissionalId: 'profissional-1', titulo,
      criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z',
      current: {
        id: `${id}-versao`, numero: 1, status: 'publicada', criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z',
        resumoNutricional: { estado: 'completo', energiaKcal, proteinasG: 80, carboidratosG: 180, gordurasG: 55 }
      },
      historicoQuantidade: 1
    });
    await page.route('**/api/pacientes/paciente-2/prontuario**', async (route) => {
      sinalizarProntuarioPacienteB();
      await respostaProntuarioPacienteB;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        paciente: {
          id: 'paciente-2', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
          nome: 'Bruno Lima', contato: '11988880000', dataNascimento: '1987-05-10', statusAdesao: 'em_acompanhamento',
          criadoEm: '2026-07-18T10:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z'
        },
        resumo: {
          consultas: 0, formulariosPendentes: 0, respostas: 0, checkinsRapidos: 0, mensagens: 0,
          evolucoes: 0, tarefasPendentes: 0, indicadoresRecentes: [],
          leituraClinica: { deltaUltimaAvaliacao: [], deltaDesdeInicio: [], examesForaFaixa: { status: 'disponivel', itens: [] }, condutasVencendo: [] },
          preparacaoConsulta: { novaAvaliacaoAntropometrica: false, checkinsRegistrados: 0, formulariosRespondidos: 0, mensagensRecebidas: 0, escolhasSubstituicao: 0 }
        },
        linhaDoTempo: []
      }) });
    });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares?**', async (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ itens: [resumo('plano-paciente-a', 'Plano sintético do paciente A', 1111)], total: 1, pagina: 1, limite: 25 })
    }));
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-paciente-a', async (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        ...resumo('plano-paciente-a', 'Plano sintético do paciente A', 1111),
        current: { ...resumo('plano-paciente-a', 'Plano sintético do paciente A', 1111).current, refeicoes: [] },
        historico: []
      })
    }));
    await page.route('**/api/pacientes/paciente-2/planos-alimentares?**', async (route) => {
      sinalizarListaPacienteB();
      await respostaPacienteB;
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ itens: [resumo('plano-paciente-b', 'Plano sintético do paciente B', 2222)], total: 1, pagina: 1, limite: 25 })
      });
    });
    await page.route('**/api/pacientes/paciente-2/planos-alimentares/plano-paciente-b', async (route) => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({
        ...resumo('plano-paciente-b', 'Plano sintético do paciente B', 2222),
        current: { ...resumo('plano-paciente-b', 'Plano sintético do paciente B', 2222).current, refeicoes: [] },
        historico: []
      })
    }));
    await page.goto('/pacientes/paciente-1?area=plano&aba=plano_alimentar');
    await expect(page.getByRole('article').getByRole('heading', { name: 'Plano sintético do paciente A' })).toBeVisible();
    await expect(page.getByText('1.111 kcal').first()).toBeVisible();

    await page.getByRole('button', { name: 'Editar cadastro do paciente' }).click();
    await page.getByRole('dialog', { name: 'Cadastro do paciente' }).getByRole('link', { name: 'Ana Souza homonima' }).click();
    await prontuarioPacienteBIniciado;
    await expect(page.getByRole('status', { name: 'Carregando prontuário do paciente' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Cadastro do paciente' })).toHaveCount(0);
    await expect(page.getByText('1.111 kcal', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Plano sintético do paciente A' })).toHaveCount(0);
    liberarProntuarioPacienteB();
    await expect(page.getByRole('heading', { name: 'Bruno Lima' })).toBeVisible();
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await listaPacienteBIniciada;
    await expect(page.getByRole('dialog', { name: 'Cadastro do paciente' })).toHaveCount(0);
    await expect(page.getByText('1.111 kcal', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Plano sintético do paciente A' })).toHaveCount(0);

    liberarListaPacienteB();
    await expect(page.getByRole('article').getByRole('heading', { name: 'Plano sintético do paciente B' })).toBeVisible();
    await expect(page.getByText('2.222 kcal').first()).toBeVisible();
    await expect(page.getByText('1.111 kcal', { exact: true })).toHaveCount(0);
  });

  test('reordena refeições pela alça de teclado, preserva botões e salva a ordem', async ({ page }) => {
    test.setTimeout(60_000);
    await page.clock.install();
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['planos_alimentares.ler', 'planos_alimentares.gerenciar']
    });
    const refeicoesOriginais = [
      { id: 'refeicao-cafe', nome: 'Café da manhã', horarioLocal: '08:00' },
      { id: 'refeicao-almoco', nome: 'Almoço', horarioLocal: '12:00' },
      { id: 'refeicao-jantar', nome: 'Jantar', horarioLocal: '19:00' }
    ];
    const itemBase = (id) => ({
      id: `item-${id}`, ordem: 0, descricao: `Alimento ${id}`, quantidade: 1, unidade: 'porção', porcaoGramas: 100,
      composicaoSnapshot: { nutrientesPor100g: { energiaKcal: 100, proteinasG: 5, carboidratosG: 10, gordurasG: 3 } },
      substituicoes: []
    });
    const montarRefeicoes = (nomes) => nomes.map((nome, ordem) => {
      const original = refeicoesOriginais.find((refeicao) => refeicao.nome === nome);
      return { id: original.id, ordem, nome, horarioLocal: original.horarioLocal, itens: [itemBase(original.id)] };
    });
    let nomesSalvos = refeicoesOriginais.map((refeicao) => refeicao.nome);
    let corpoSalvo;
    let liberarSaveSaida;
    const versaoAtual = {
      id: 'versao-publicada-pa01', numero: 1, status: 'publicada', publicadaEm: '2026-10-01T12:00:00.000Z',
      criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-01T12:00:00.000Z', objetivos: 'Objetivo sintético.',
      ativacaoEdicao: montarRefeicoes(nomesSalvos).map((refeicao) => ({ chaveCliente: refeicao.id, identidadeId: `identidade-${refeicao.id}`, ativa: true })),
      refeicoes: montarRefeicoes(nomesSalvos)
    };
    const versaoRascunho = {
      id: 'versao-rascunho-pa01', numero: 2, status: 'rascunho', avaliacaoAntropometricaId: 'avaliacao-pa01',
      rascunhoRevisao: 0, edicaoEstado: 'materializada',
      criadoEm: '2026-10-02T12:00:00.000Z', atualizadoEm: '2026-10-02T12:00:00.000Z', objetivos: 'Objetivo sintético.',
      ativacaoEdicao: montarRefeicoes(nomesSalvos).map((refeicao) => ({ chaveCliente: refeicao.id, identidadeId: `identidade-${refeicao.id}`, ativa: true })),
      calculo: {
        fatorAtividade: 1.4, ajusteEnergeticoKcal: 0, metaEnergeticaKcal: 2000,
        metasMacronutrientes: { carboidratosG: 250, proteinasG: 100, gordurasG: 67 },
        distribuicaoMacros: { carboidratosBasisPoints: 5000, proteinasBasisPoints: 2000, gordurasBasisPoints: 3000 },
        possuiCondicaoEspecial: false, aplicabilidadeFormulaConfirmada: true
      },
      refeicoes: montarRefeicoes(nomesSalvos)
    };
    const detalhePlano = () => ({
      id: 'plano-pa01', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano de teste PA01',
      ativoParaPaciente: true, ativacaoRevisao: 1,
      criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-02T12:00:00.000Z',
      current: versaoAtual, draft: { ...versaoRascunho, refeicoes: montarRefeicoes(nomesSalvos) }, historico: [versaoAtual]
    });

    await page.route('**/api/pacientes/paciente-1/planos-alimentares?**', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({
        itens: [{ id: 'plano-pa01', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano de teste PA01',
          ativoParaPaciente: true, ativacaoRevisao: 1,
          criadoEm: '2026-10-01T12:00:00.000Z', atualizadoEm: '2026-10-02T12:00:00.000Z', current: versaoAtual,
          draft: { id: versaoRascunho.id, numero: versaoRascunho.numero, status: versaoRascunho.status }, historicoQuantidade: 2 }],
        total: 1, pagina: 1, limite: 100
      })
    }));
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-pa01/rascunho/edicao', async (route) => {
      if (route.request().method() === 'PUT') {
        corpoSalvo = route.request().postDataJSON();
        if (corpoSalvo.documento.objetivos === 'Objetivo revisado após recarregar.') await new Promise(resolve => { liberarSaveSaida = resolve; });
        nomesSalvos = corpoSalvo.documento.refeicoes.map((refeicao) => refeicao.nome);
        versaoRascunho.rascunhoRevisao = corpoSalvo.rascunhoRevisaoEsperada + 1;
        versaoRascunho.documentoEdicao = corpoSalvo.documento;
        versaoRascunho.edicaoEstado = corpoSalvo.documento.objetivos ? 'materializada' : 'pendente';
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          ...versaoRascunho,
          ...(versaoRascunho.edicaoEstado === 'pendente' ? { calculo: undefined, totais: undefined, refeicoes: [] } : { refeicoes: montarRefeicoes(nomesSalvos) }),
          numero: 2
        }) });
        return;
      }
      await route.fallback();
    });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-pa01', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(detalhePlano()) });
    });
    await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ avaliacoes: [{
        id: 'avaliacao-pa01', pacienteId: 'paciente-1', avaliadaEm: '2026-10-01', protocolo: 'nenhum',
        medidas: {}, resultado: { protocoloAplicado: 'nenhum', avisos: [] }, metricasCompartilhadasPortal: [], criadoEm: '2026-10-01T12:00:00.000Z'
      }], deltaUltimas: [] })
    }));

    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    const alcaArraste = page.getByRole('button', { name: 'Arrastar refeição Café da manhã' });
    // A alça nasce desabilitada até a edição desta aba ser confirmada; focar antes disso não tem efeito.
    await expect(alcaArraste).toBeEnabled();
    await alcaArraste.focus();
    // Com a máquina lenta, a tecla pode chegar antes de a biblioteca estar pronta: repete só enquanto não teve efeito.
    await expect(async () => {
      if (await alcaArraste.getAttribute('aria-pressed') !== 'true') await alcaArraste.press('Space');
      await expect(alcaArraste).toHaveAttribute('aria-pressed', 'true', { timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await expect(async () => {
      await alcaArraste.press('ArrowDown');
      await expect(page.getByRole('status').filter({ hasText: 'was moved over droppable area refeicao-almoco' })).toHaveCount(1, { timeout: 1_000 });
    }).toPass({ timeout: 15_000 });
    await alcaArraste.press('Space');
    await expect.poll(() => page.getByLabel('Nome da refeição').evaluateAll((campos) => campos.map((campo) => campo.value)))
      .toEqual(['Almoço', 'Café da manhã', 'Jantar']);

    const moverJantarParaCima = page.getByRole('button', { name: 'Mover refeição Jantar para cima' });
    await moverJantarParaCima.focus();
    await moverJantarParaCima.press('Enter');
    await expect.poll(() => page.getByLabel('Nome da refeição').evaluateAll((campos) => campos.map((campo) => campo.value)))
      .toEqual(['Almoço', 'Jantar', 'Café da manhã']);
    await page.getByLabel('Objetivo clínico').fill('');
    await expect(page.getByRole('status').filter({ hasText: 'Último salvamento confirmado' })).toHaveCount(0);
    await page.clock.fastForward(60_000);
    await expect.poll(() => corpoSalvo?.documento?.refeicoes?.map((refeicao) => refeicao.nome))
      .toEqual(['Almoço', 'Jantar', 'Café da manhã']);
    expect(corpoSalvo.rascunhoIdEsperado).toBe('versao-rascunho-pa01');
    expect(corpoSalvo.rascunhoRevisaoEsperada).toBe(0);
    expect(corpoSalvo.documento.objetivos).toBe('');
    await expect(page.getByRole('status').filter({ hasText: 'Cálculos e subtotais indisponíveis' })).toBeVisible();
    await expect(page.getByRole('status').filter({ hasText: 'Último salvamento confirmado' })).toBeVisible();
    expect((await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
    await expect(page.getByLabel('Nome da refeição').evaluateAll((campos) => campos.map((campo) => campo.value)))
      .resolves.toEqual(['Almoço', 'Jantar', 'Café da manhã']);
    await page.reload();
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await expect.poll(() => page.getByLabel('Nome da refeição').evaluateAll((campos) => campos.map((campo) => campo.value)))
      .toEqual(['Almoço', 'Jantar', 'Café da manhã']);
    await page.getByLabel('Objetivo clínico').fill('Objetivo revisado após recarregar.');
    await page.getByRole('tab', { name: 'Atendimentos', exact: true }).click();
    const saida = page.getByRole('alertdialog', { name: 'Sair sem salvar' });
    await expect(saida.getByRole('button', { name: 'Salvar e sair' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
    await saida.getByRole('button', { name: 'Salvar e sair' }).click();
    await expect.poll(() => Boolean(liberarSaveSaida)).toBe(true);
    await page.keyboard.press('Escape');
    await expect(saida).toBeVisible();
    liberarSaveSaida();
    await expect.poll(() => corpoSalvo?.documento?.objetivos).toBe('Objetivo revisado após recarregar.');
    await expect(page.getByRole('tab', { name: 'Atendimentos', exact: true })).toHaveAttribute('aria-selected', 'true');
  });

  test('FOOD02 cadastra alimento parcialmente informado, aplica explicitamente e autosave preserva descriptor', async ({ page }) => {
    test.setTimeout(60_000);
    await page.clock.install();
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler', 'planos_alimentares.gerenciar'] });
    const alimentoId = '00000000-0000-4000-8000-000000000001';
    const refeicao = { id: 'refeicao-food02', ordem: 0, nome: 'Lanche', horarioLocal: '15:00', orientacoes: '', itens: [{
      id: 'item-food02', ordem: 0, descricao: '', quantidade: 1, unidade: 'porção', porcaoGramas: 30,
      composicaoSnapshot: { nutrientesPor100g: {} }, substituicoes: []
    }] };
    const versaoAtual = { id: 'versao-atual-food02', numero: 1, status: 'publicada', publicadaEm: '2026-10-10T12:00:00.000Z', criadoEm: '2026-10-10T12:00:00.000Z', atualizadoEm: '2026-10-10T12:00:00.000Z', refeicoes: [refeicao] };
    const versaoRascunho = { id: 'versao-rascunho-food02', numero: 2, status: 'rascunho', rascunhoRevisao: 0, edicaoEstado: 'pendente', criadoEm: '2026-10-11T12:00:00.000Z', atualizadoEm: '2026-10-11T12:00:00.000Z', refeicoes: [refeicao] };
    let biblioteca = [];
    let corpoSalvo;
    const paginaBiblioteca = () => ({ itens: biblioteca, total: biblioteca.length, pagina: 1, limite: 25 });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares?**', async route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      itens: [{ id: 'plano-food02', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano sintético FOOD02', ativoParaPaciente: false, ativacaoRevisao: 1, criadoEm: '2026-10-10T12:00:00.000Z', atualizadoEm: '2026-10-11T12:00:00.000Z', current: versaoAtual, draft: { id: versaoRascunho.id, numero: 2, status: 'rascunho' }, historicoQuantidade: 1 }], total: 1, pagina: 1, limite: 100
    }) }));
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-food02/rascunho/edicao', async route => {
      if (route.request().method() !== 'PUT') return route.fallback();
      corpoSalvo = route.request().postDataJSON();
      versaoRascunho.rascunhoRevisao = corpoSalvo.rascunhoRevisaoEsperada + 1;
      versaoRascunho.documentoEdicao = corpoSalvo.documento;
      versaoRascunho.edicaoEstado = 'pendente';
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...versaoRascunho, refeicoes: [] }) });
    });
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-food02', async route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      id: 'plano-food02', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano sintético FOOD02', ativoParaPaciente: false, ativacaoRevisao: 1,
      criadoEm: '2026-10-10T12:00:00.000Z', atualizadoEm: '2026-10-11T12:00:00.000Z', current: versaoAtual, draft: versaoRascunho, historico: [versaoAtual]
    }) }));
    await page.route('**/api/planos-alimentares/alimentos-personalizados/busca', async route => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(paginaBiblioteca()) }));
    let detalheBibliotecaInterceptado = false;
    await page.route(new RegExp(`/api/planos-alimentares/alimentos-personalizados/${alimentoId}$`), async route => {
      detalheBibliotecaInterceptado = true;
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        id: alimentoId, nome: 'Alimento sintético parcial', escopo: 'pessoal', revisao: 1, ativo: true,
        baseOrigem: { tipo: 'porcao', pesoGramas: 30 }, nutrientesPor100g: { energiaKcal: 300, proteinasG: 10 }, micronutrientesPor100g: { ferroMg: 2 },
        disponivelParaCalculo: false, podeEditar: true,
        composicaoOrigem: { nutrientes: { energiaKcal: 90, proteinasG: 3 }, micronutrientes: { ferroMg: 0.6 } }
      }) });
    });
    await page.route(/\/api\/planos-alimentares\/alimentos-personalizados(?:\?.*)?$/, async route => {
      if (route.request().method() === 'POST') {
        const corpo = route.request().postDataJSON();
        expect(corpo.base).toEqual({ tipo: 'porcao', pesoGramas: 30 });
        expect(corpo.nutrientes).toEqual({ energiaKcal: 90, proteinasG: 3 });
        expect(corpo.micronutrientes).toEqual({ ferroMg: 0.6 });
        expect(corpo).not.toHaveProperty('nutrientesPor100g');
        biblioteca = [{ id: alimentoId, nome: corpo.nome, escopo: 'pessoal', revisao: 1, ativo: true, baseOrigem: { tipo: 'porcao', pesoGramas: 30 }, nutrientesPor100g: { energiaKcal: 300, proteinasG: 10 }, micronutrientesPor100g: { ferroMg: 2 }, disponivelParaCalculo: false, podeEditar: true }];
        return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify(biblioteca[0]) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(paginaBiblioteca()) });
    });

    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await page.getByRole('button', { name: 'Expandir refeição Lanche' }).click();
    const bibliotecaUi = page.locator('section[aria-label="Biblioteca de alimentos personalizados"]');
    await bibliotecaUi.getByRole('button', { name: 'Abrir biblioteca' }).click();
    await bibliotecaUi.getByLabel('Buscar alimentos personalizados').fill('ab');
    await expect(bibliotecaUi.getByRole('alert').filter({ hasText: 'Use pelo menos 3 letras ou números' })).toBeVisible();
    await bibliotecaUi.getByLabel('Buscar alimentos personalizados').fill('');
    await bibliotecaUi.getByRole('button', { name: 'Cadastrar alimento' }).click();
    await bibliotecaUi.getByLabel('Nome', { exact: true }).fill('Alimento sintético abandonado');
    await bibliotecaUi.getByRole('button', { name: 'Cancelar', exact: true }).click();
    const descartar = page.getByRole('alertdialog', { name: 'Descartar este alimento?' });
    await descartar.getByRole('button', { name: 'Continuar editando' }).click();
    await expect(bibliotecaUi.getByLabel('Nome', { exact: true })).toHaveValue('Alimento sintético abandonado');
    await bibliotecaUi.getByRole('button', { name: 'Cancelar', exact: true }).click();
    await descartar.getByRole('button', { name: 'Descartar' }).click();
    await expect(bibliotecaUi.getByLabel('Nome', { exact: true })).toHaveCount(0);
    await bibliotecaUi.getByRole('button', { name: 'Cadastrar alimento' }).click();
    await expect(bibliotecaUi.getByLabel('Nome', { exact: true })).toHaveValue('');
    await bibliotecaUi.getByLabel('Nome', { exact: true }).fill('Alimento sintético parcial');
    await bibliotecaUi.locator('label').filter({ hasText: 'Base informada' }).locator('select').selectOption('porcao');
    await bibliotecaUi.getByLabel('Peso da porção (g)').fill('30');
    await bibliotecaUi.getByLabel('Energia (kcal; opcional)').fill('90');
    await bibliotecaUi.getByLabel('Proteínas (g; opcional)').fill('3');
    await bibliotecaUi.getByText('Micronutrientes (opcional; ausentes não são zero)').click();
    await bibliotecaUi.getByLabel('Ferro (mg)').fill('0,6');
    await bibliotecaUi.getByRole('button', { name: 'Salvar na biblioteca' }).click();
    await expect(bibliotecaUi.getByText('Biblioteca salva. Revisões já aplicadas aos planos permanecem intactas até uma reaplicação explícita.')).toBeVisible();
    await bibliotecaUi.getByRole('button', { name: 'Aplicar revisão' }).click();
    await expect.poll(() => detalheBibliotecaInterceptado).toBe(true);
    // A requisição de detalhe começa antes de sua resposta ser aplicada no
    // formulário. Aguarde o estado vinculado antes de avançar o relógio do
    // autosave, evitando salvar a versão anterior sob carga no CI.
    await expect(page.getByRole('button', { name: 'Transformar em item manual' })).toBeVisible();
    await page.clock.fastForward(60_000);
    await expect.poll(() => corpoSalvo?.documento?.refeicoes?.[0]?.itens?.[0]?.alimentoPersonalizado).toMatchObject({ id: alimentoId, revisao: 1 });
    expect(corpoSalvo.documento.refeicoes[0].itens[0].alimentoPersonalizado.aplicacaoId).toMatch(/^[0-9a-f-]{36}$/i);
    expect(corpoSalvo.documento.refeicoes[0].itens[0]).not.toHaveProperty('alimentoComposicaoId');
    expect(corpoSalvo.documento.refeicoes[0].itens[0]).not.toHaveProperty('alimentosPersonalizadosAplicados');
    expect((await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  });

  test('edita o modelo em cópia isolada e restaura versão como nova revisão', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['planos_alimentares.ler', 'planos_alimentares.gerenciar']
    });
    const refeicaoRascunho = {
      id: 'rascunho-refeicao-1', ordem: 0, nome: 'Lanche', horarioLocal: '15:00', orientacoes: '',
      itens: [{
        id: 'rascunho-item-1', ordem: 0, descricao: 'Iogurte natural', quantidade: 1, unidade: 'pote', porcaoGramas: 170,
        composicaoSnapshot: { nutrientesPor100g: { energiaKcal: 60, proteinasG: 4, carboidratosG: 5, gordurasG: 2 } },
        substituicoes: []
      }]
    };
    const versaoRascunho = {
      id: 'plano-versao-rascunho-1', numero: 2, status: 'rascunho', criadoEm: '2026-09-30T12:00:00.000Z',
      atualizadoEm: '2026-09-30T12:00:00.000Z', refeicoes: [refeicaoRascunho]
    };
    await page.route('**/api/pacientes/paciente-1/planos-alimentares?**', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({
        itens: [{ id: 'plano-alimentar-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano alimentar',
          criadoEm: '2026-09-29T12:00:00.000Z', atualizadoEm: '2026-09-30T12:00:00.000Z',
          current: { id: 'plano-versao-publicada-1', numero: 1, status: 'publicada', criadoEm: '2026-09-29T12:00:00.000Z', atualizadoEm: '2026-09-29T12:00:00.000Z' },
          draft: { id: versaoRascunho.id, numero: versaoRascunho.numero, status: versaoRascunho.status }, historicoQuantidade: 2 }],
        total: 1, pagina: 1, limite: 100
      })
    }));
    await page.route('**/api/pacientes/paciente-1/planos-alimentares/plano-alimentar-1', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({
        id: 'plano-alimentar-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Plano alimentar',
        criadoEm: '2026-09-29T12:00:00.000Z', atualizadoEm: '2026-09-30T12:00:00.000Z',
        current: { id: 'plano-versao-publicada-1', numero: 1, status: 'publicada', criadoEm: '2026-09-29T12:00:00.000Z', atualizadoEm: '2026-09-29T12:00:00.000Z', refeicoes: [] },
        draft: versaoRascunho, historico: []
      })
    }));
    let versaoAtual = 1;
    let corpoEdicao;
    let corpoRestauracao;
    let modeloAtual = {
      id: 'modelo-teste-1', nome: 'Modelo clínico', origem: 'clinica', totalRefeicoes: 1, totalItens: 1,
      versaoAtual: 1, atualizadoEm: '2026-09-30T12:00:00.000Z', refeicoes: [{
        nome: 'Lanche', horarioLocal: '15:00', itens: [{ alimentoComposicaoId: 'alimento-1', descricao: 'Iogurte natural',
          quantidade: 1, unidade: 'pote', porcaoGramas: 170, nutrientesPor100g: { energiaKcal: 60, proteinasG: 4, carboidratosG: 5, gordurasG: 2 },
          substituicoes: [{ descricao: 'Coalhada', quantidade: 1, unidade: 'pote', porcaoGramas: 150, liberadaParaPaciente: true, preferida: false }] }]
      }], alimentosIndisponiveis: []
    };
    await page.route('**/api/planos-alimentares/modelos?**', async (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ ...modeloAtual, refeicoes: undefined, alimentosIndisponiveis: undefined }], total: 1, pagina: 1, limite: 100 }) }));
    await page.route('**/api/planos-alimentares/modelos/modelo-teste-1', async (route) => {
      if (route.request().method() === 'PUT') {
        corpoEdicao = route.request().postDataJSON();
        versaoAtual += 1;
        modeloAtual = { ...modeloAtual, ...corpoEdicao, versaoAtual };
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: modeloAtual.id, versaoAtual, totalRefeicoes: modeloAtual.refeicoes.length, totalItens: 1 }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(modeloAtual) });
    });
    await page.route('**/api/planos-alimentares/modelos/modelo-teste-1/versoes?**', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [
        { id: 'versao-2', numero: 2, nome: modeloAtual.nome, totalRefeicoes: 1, totalItens: 1, criadoEm: '2026-09-30T12:01:00.000Z' },
        { id: 'versao-1', numero: 1, nome: 'Modelo clínico', totalRefeicoes: 1, totalItens: 1, criadoEm: '2026-09-30T12:00:00.000Z' }
      ], total: 2, pagina: 1, limite: 10 })
    }));
    await page.route('**/api/planos-alimentares/modelos/modelo-teste-1/versoes/1', async (route) => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'versao-1', numero: 1, nome: 'Modelo clínico',
        totalRefeicoes: 1, totalItens: 1, criadoEm: '2026-09-30T12:00:00.000Z', refeicoes: [{ nome: 'Lanche', itens: [] }], alimentosIndisponiveis: [] })
    }));
    await page.route('**/api/planos-alimentares/modelos/modelo-teste-1/versoes/1/restaurar', async (route) => {
      corpoRestauracao = route.request().postDataJSON();
      versaoAtual += 1;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: modeloAtual.id, versaoAtual }) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab', { name: 'Plano', exact: true }).click();
    await page.getByRole('tab', { name: 'Plano alimentar', exact: true }).click();
    await page.getByLabel('Aplicar modelo ao rascunho').selectOption('modelo-teste-1');
    await page.getByRole('button', { name: 'Editar modelo' }).click();
    await expect(page.getByRole('heading', { name: /Editar cópia do modelo/ })).toBeVisible();
    await page.getByLabel('Nome do modelo').fill('Modelo de lanche revisado');
    await page.locator('input[id$="-refeicao-0-nome"]').fill('Lanche da tarde');
    await page.locator('input[id$="-alternativa-0-0-0-descricao"]').fill('Coalhada sem açúcar');
    await page.getByRole('button', { name: 'Revisar e confirmar nova versão' }).click();
    const confirmar = page.getByRole('alertdialog', { name: 'Salvar nova versão do modelo' });
    await confirmar.getByRole('button', { name: 'Salvar nova versão' }).click();
    await expect.poll(() => corpoEdicao?.versaoEsperada).toBe(1);
    expect(corpoEdicao.nome).toBe('Modelo de lanche revisado');
    expect(corpoEdicao.refeicoes[0].nome).toBe('Lanche da tarde');
    expect(corpoEdicao.refeicoes[0].itens[0].substituicoes[0].descricao).toBe('Coalhada sem açúcar');

    await page.getByRole('button', { name: 'Histórico' }).click();
    await expect(page.getByRole('heading', { name: /Histórico do modelo/ })).toBeVisible();
    await page.getByRole('button', { name: 'Ver snapshot' }).last().click();
    await expect(page.getByRole('heading', { name: 'Snapshot v1 · Modelo clínico' })).toBeVisible();
    await page.getByRole('button', { name: 'Restaurar…' }).last().click();
    const confirmarRestauracao = page.getByRole('alertdialog', { name: 'Restaurar versão do modelo' });
    await confirmarRestauracao.getByRole('button', { name: 'Criar nova versão' }).click();
    await expect.poll(() => corpoRestauracao?.versaoEsperada).toBe(2);
    await expect(page.getByText(/restaurada como nova versão/)).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('oferece atalhos seguros para as acoes frequentes do paciente', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    const acoes = page.getByRole('navigation', { name: 'Ações rápidas do paciente' });
    await expect(acoes.getByRole('link', { name: 'Agendar' })).toHaveAttribute('href', '/agenda?pacienteId=paciente-1');
    await acoes.getByRole('button', { name: 'Formulários', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Formulários e registros de hábitos' })).toBeVisible();
    await acoes.getByRole('button', { name: 'Anexar', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Anexos do paciente' })).toBeVisible();

    await page.getByRole('tab', { name: 'Atendimentos' }).click();
    await page.getByLabel('Título da evolução').fill('Rascunho clinico');
    await acoes.getByRole('link', { name: 'Agendar' }).click();
    await expect(page.getByRole('heading', { name: 'Sair sem salvar' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('identifica o contexto transversal e as acoes autorizadas apenas para SuperAdmin', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      papel: 'SuperAdmin',
      permissoesExtras: ['profissionais.ler', 'planos_alimentares.ler', 'agenda.financeiro.ler']
    });
    await page.goto('/pacientes/paciente-1');

    const contexto = page.getByRole('status').filter({ hasText: 'Contexto SuperAdmin' });
    await expect(contexto).toBeVisible();
    await expect(contexto).toContainText('Dra. Carla');
    await expect(contexto).toContainText('As ações ficam registradas no seu usuário.');

    const acoes = page.getByRole('navigation', { name: 'Ações rápidas do paciente' });
    await expect(acoes.getByRole('button', { name: 'Nova evolução' })).toBeVisible();
    await expect(acoes.getByRole('link', { name: 'Agendar' })).toHaveAttribute('href', '/agenda?pacienteId=paciente-1');
    await expect(acoes.getByRole('link', { name: 'Abrir consulta' })).toHaveAttribute(
      'href',
      '/agenda?pacienteId=paciente-1&consultaId=consulta-1'
    );
    await expect(acoes.getByRole('button', { name: 'Plano atual' })).toBeVisible();
    await expect(acoes.getByRole('button', { name: 'Revisar mensagem' })).toBeVisible();
    await expect(acoes.getByRole('link', { name: 'Financeiro' })).toHaveAttribute('href', '/agenda?pacienteId=paciente-1&financeiro=1');
    await assertSemOverflowHorizontal(page);
  });

  test('permite operar as acoes por teclado com foco visivel e contraste suficiente', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      papel: 'SuperAdmin',
      permissoesExtras: ['profissionais.ler', 'planos_alimentares.ler']
    });
    await page.goto('/pacientes/paciente-1');

    const contexto = page.getByRole('status').filter({ hasText: 'Contexto SuperAdmin' });
    const contraste = await contexto.evaluate((elemento) => {
      const canal = (valor) => {
        const normalizado = valor / 255;
        return normalizado <= 0.04045 ? normalizado / 12.92 : ((normalizado + 0.055) / 1.055) ** 2.4;
      };
      const rgb = (valor) => (valor.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
      const luminancia = (valor) => {
        const [r, g, b] = rgb(valor).map(canal);
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const frente = luminancia(getComputedStyle(elemento.querySelector('p')).color);
      const fundo = luminancia(getComputedStyle(elemento).backgroundColor);
      return (Math.max(frente, fundo) + 0.05) / (Math.min(frente, fundo) + 0.05);
    });
    expect(contraste).toBeGreaterThanOrEqual(4.5);

    const acoes = page.getByRole('navigation', { name: 'Ações rápidas do paciente' });
    const anterior = acoes.getByRole('link', { name: 'Abrir consulta' });
    const plano = acoes.getByRole('button', { name: 'Plano atual' });
    await anterior.focus();
    await page.keyboard.press('Tab');
    await expect(plano).toBeFocused();
    const foco = await plano.evaluate((elemento) => {
      const estilo = getComputedStyle(elemento);
      return { outlineStyle: estilo.outlineStyle, outlineWidth: estilo.outlineWidth, boxShadow: estilo.boxShadow };
    });
    expect((foco.outlineStyle !== 'none' && foco.outlineWidth !== '0px') || foco.boxShadow !== 'none').toBe(true);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { name: 'Plano', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('tab', { name: 'Plano alimentar', exact: true })).toHaveAttribute('aria-selected', 'true');
    await assertSemOverflowHorizontal(page);
  });

  test('nao oferece troca de contexto nem acoes sem permissao a outros papeis', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      papel: 'Collaborator',
      profissionalResponsavelId: 'profissional-outro',
      permissoesRemovidas: [
        'pacientes.gerenciar',
        'agenda.consultas.criar',
        'questionarios.ler',
        'comunicacoes.mensagens.ler'
      ]
    });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByText('Contexto SuperAdmin')).toHaveCount(0);
    await expect(page.getByLabel('Trocar contexto profissional')).toHaveCount(0);
    const acoes = page.getByRole('navigation', { name: 'Ações rápidas do paciente' });
    await expect(acoes.getByRole('button', { name: 'Nova evolução' })).toHaveCount(0);
    await expect(acoes.getByRole('button', { name: 'Nova tarefa' })).toHaveCount(0);
    await expect(acoes.getByRole('link', { name: 'Agendar' })).toHaveCount(0);
    await expect(acoes.getByRole('button', { name: 'Formulários' })).toHaveCount(0);
    await expect(acoes.getByRole('button', { name: 'Revisar mensagem' })).toHaveCount(0);
    await expect(acoes.getByRole('button', { name: 'Anexar' })).toHaveCount(0);
    await expect(acoes.getByRole('link', { name: 'Abrir consulta' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('apresenta resumo clinico acionavel e serie antropometrica acessivel', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler'] });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Revisar falha de comunicação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Contexto operacional' })).toBeVisible();
    await expect(page.getByText('Versão 2', { exact: true }).last()).toBeVisible();
    await expect(page.getByText('Revisar exames pendentes')).toBeVisible();
    await expect(page.getByText('85%')).toBeVisible();
    await expect(page.getByText(/Fonte: Registro de hábitos em/).first()).toBeVisible();

    const serie = page.getByRole('region', { name: 'Evolução antropométrica' });
    await expect(serie.getByRole('table')).toBeVisible();
    await expect(serie.getByRole('cell', { name: '68,2 kg' })).toBeVisible();
    await serie.getByLabel('Métrica da série').selectOption('imc');
    await expect(serie.getByRole('cell', { name: '25,05 kg/m2' })).toBeVisible();

    await page.getByRole('button', { name: 'Abrir ação' }).click();
    await expect(page.getByRole('heading', { name: 'Mensagens do paciente' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite comparar duas avaliacoes antropometricas alem das duas ultimas', async ({ page }) => {
    await prepararProntuarioMockado(page);
    const avaliacoesBase = [
      {
        id: 'avaliacao-2', pacienteId: 'paciente-1', avaliadaEm: '2026-07-21', protocolo: 'nenhum',
        medidas: { pesoKg: 68.2, alturaCm: 165 },
        resultado: { imc: 25.05, protocoloAplicado: 'nenhum', avisos: [] },
        criadoEm: '2026-07-21T13:00:00.000Z'
      },
      {
        id: 'avaliacao-1', pacienteId: 'paciente-1', avaliadaEm: '2026-06-21', protocolo: 'nenhum',
        medidas: { pesoKg: 70.4, alturaCm: 165 },
        resultado: { imc: 25.86, protocoloAplicado: 'nenhum', avisos: [] },
        criadoEm: '2026-06-21T13:00:00.000Z'
      },
      {
        id: 'avaliacao-0', pacienteId: 'paciente-1', avaliadaEm: '2026-01-10', protocolo: 'nenhum',
        medidas: { pesoKg: 75.0, alturaCm: 165 },
        resultado: { imc: 27.55, protocoloAplicado: 'nenhum', avisos: [] },
        criadoEm: '2026-01-10T13:00:00.000Z'
      }
    ];
    await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ avaliacoes: avaliacoesBase, deltaUltimas: [{ campo: 'pesoKg', anterior: 70.4, atual: 68.2, variacao: -2.2 }] })
      });
    });
    await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas?**', async (route) => {
      const url = new URL(route.request().url());
      expect(url.searchParams.get('avaliacaoAnteriorId')).toBe('avaliacao-0');
      expect(url.searchParams.get('avaliacaoAtualId')).toBe('avaliacao-2');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          avaliacoes: avaliacoesBase,
          deltaUltimas: [{ campo: 'pesoKg', anterior: 70.4, atual: 68.2, variacao: -2.2 }],
          deltaSelecionado: [{ campo: 'pesoKg', anterior: 75.0, atual: 68.2, variacao: -6.8 }]
        })
      });
    });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Avaliações' }).click();
    const comparar = page.locator('.shadow-cartao', { hasText: 'Comparar avaliações' });
    await comparar.getByLabel('Avaliação anterior para comparar').selectOption('avaliacao-0');
    await comparar.getByLabel('Avaliação atual para comparar').selectOption('avaliacao-2');
    await comparar.getByRole('button', { name: 'Comparar' }).click();
    await expect(comparar.getByText('-6,80 kg')).toBeVisible();
    await expect(comparar.getByText('75,00 para 68,20')).toBeVisible();

    await comparar.getByLabel('Avaliação atual para comparar').selectOption('avaliacao-1');
    await expect(comparar.getByText('-6,80 kg')).toBeHidden();
    await expect(comparar.getByText('75,00 para 68,20')).toBeHidden();
    await assertSemOverflowHorizontal(page);
  });

  test('exibe linha do tempo clinica consolidada', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['agenda.financeiro.ler', 'planos_alimentares.ler', 'profissionais.ler']
    });
    await page.goto('/pacientes/paciente-1');

    await expect(page.getByRole('heading', { name: 'Prontuário do paciente' })).toBeVisible();
    await expect(page.getByText('Ana Souza')).toBeVisible();
    await expect(page.getByText('Prioridade de acompanhamento: Alta')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Linha de cuidado' })).toBeVisible();
    await page.getByRole('tab', { name: 'Atendimentos' }).click();
    await page.getByRole('tablist', { name: 'Subáreas de Atendimentos' }).getByRole('tab', { name: 'Histórico' }).click();
    await expect(page.getByRole('heading', { name: 'Linha do tempo clínica' })).toBeVisible();
    await expect(page.getByText('Mensagem recebida')).toBeVisible();
    await expect(page.getByText('Estou com duvida no plano.')).not.toBeVisible();
    await expect(page.getByText('Consulta de retorno')).toBeVisible();
    await expect(page.getByText('Resposta de Check-in semanal')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Formulário', exact: true })).toBeVisible();
    await expect(page.getByText('Plano alimentar publicado')).toBeVisible();
    await expect(page.getByText('Avaliação antropométrica')).toBeVisible();
    await expect(page.getByText('Pagamento de consulta')).toBeVisible();
    await expect(page.getByText('Origem: Plano alimentar - Autor: Dra. Carla')).toBeVisible();
    await expect(page.getByText('Origem: Formulários - Autor: paciente')).toBeVisible();
    await page.getByLabel('Responsável').selectOption('profissional-1');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.getByText('Pagamento de consulta')).toBeVisible();
    await page.getByLabel('Tipo de evento').selectOption('evolucao_clinica');
    await page.getByRole('button', { name: 'Filtrar' }).click();
    await expect(page.getByText('Ajuste de conduta')).toBeVisible();
    await expect(page.getByText('Mensagem recebida')).not.toBeVisible();
    await page.getByRole('button', { name: 'Abrir detalhe de Ajuste de conduta' }).click();
    await expect(page.getByRole('heading', { name: 'Nova evolução clínica' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Voltar' })).toHaveAttribute('href', '/pacientes');
    await assertSemOverflowHorizontal(page);
  });

  test('abre os novos eventos na fonte de verdade correspondente', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      permissoesExtras: ['agenda.financeiro.ler', 'planos_alimentares.ler', 'profissionais.ler']
    });
    await page.goto('/pacientes/paciente-1');

    const abrirHistorico = async () => {
      await page.getByRole('tab', { name: 'Atendimentos' }).click();
      await page.getByRole('tablist', { name: 'Subáreas de Atendimentos' }).getByRole('tab', { name: 'Histórico' }).click();
    };
    const abrirEConferir = async (titulo, area, subarea) => {
      await page.getByRole('button', { name: `Abrir detalhe de ${titulo}` }).click();
      await expect(page.getByRole('tablist', { name: 'Áreas principais do prontuário' })
        .getByRole('tab', { name: area, exact: true })).toHaveAttribute('aria-selected', 'true');
      await expect(page.getByRole('tablist', { name: `Subáreas de ${area}` })
        .getByRole('tab', { name: subarea, exact: true })).toHaveAttribute('aria-selected', 'true');
      await abrirHistorico();
    };

    await abrirHistorico();
    await abrirEConferir('Plano alimentar publicado', 'Plano', 'Plano alimentar');
    await abrirEConferir('Avaliação antropométrica', 'Avaliações', 'Antropometria');
    await abrirEConferir('Relatório de alta emitido', 'Documentos', 'Documentos');
    await abrirEConferir('Anexo clínico confirmado', 'Documentos', 'Anexos');
    await abrirEConferir('Coleta de exames laboratoriais', 'Avaliações', 'Exames laboratoriais');
    await abrirEConferir('Série fotográfica clínica', 'Avaliações', 'Evolução fotográfica');
    await page.getByRole('button', { name: 'Abrir detalhe de Pagamento de consulta' }).click();
    await expect(page).toHaveURL('/agenda?financeiro=1&pacienteId=paciente-1');
  });

  test('emite declaracao apenas a partir de consulta concluida', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Documentos' }).click();

    // Consulta agendada nao entra no seletor: declaracao nasce de comparecimento.
    const opcoes = await page.getByLabel('Consulta').locator('option').allTextContents();
    expect(opcoes.some((texto) => texto.includes('Primeira consulta'))).toBe(true);
    expect(opcoes.some((texto) => texto.includes('Consulta de retorno'))).toBe(false);

    await page.getByLabel('Consulta').selectOption('consulta-0');
    await page.getByRole('button', { name: 'Emitir documento' }).click();

    await expect.poll(() => prontuario.corpoDocumentoEmitido()).toEqual({
      tipo: 'declaracao_comparecimento',
      consultaId: 'consulta-0'
    });
    await expect(page.getByText('Declaração de comparecimento emitida. Confira antes de imprimir.')).toBeVisible();

    // A folha impressa carrega a identidade da clinica e a identificacao do profissional.
    const folha = page.getByRole('region', { name: 'Visualização do documento' });
    await expect(folha.getByText('Clínica Carla')).toBeVisible();
    await expect(folha.getByText('12.345.678/0001-90')).toBeVisible();
    await expect(folha.getByText('Declaro que Ana Souza compareceu em 15/07/2026.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Imprimir / salvar PDF' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite registrar evolucao clinica privada', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Atendimentos' }).click();
    await page.getByLabel('Título da evolução').fill('Conduta ajustada');
    await page.getByLabel('Tipo da evolução').selectOption('ajuste_plano');
    await page.getByLabel('Conteúdo da evolução').fill('Aumentar ingestao de agua no periodo da tarde.');
    await page.getByRole('button', { name: 'Registrar evolução' }).click();

    await expect.poll(() => prontuario.criouEvolucao()).toBe(true);
    await expect(page.getByText('Evolução clínica registrada.')).toBeVisible();
    await expect(page.getByText('Conduta ajustada')).toBeVisible();
    await expect(page.getByText('Aumentar ingestão de água no período da tarde.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite aplicar e salvar modelo de evolução clínica (PB-15)', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Atendimentos' }).click();
    await expect(page.getByRole('heading', { name: 'Modelos de evolução' })).toBeVisible();

    await page.getByLabel('Aplicar modelo à evolução').selectOption('modelo-evolucao-1');
    await page.getByRole('button', { name: 'Aplicar' }).click();

    await expect(page.getByLabel('Tipo da evolução')).toHaveValue('retorno');
    await expect(page.getByLabel('Conteúdo da evolução')).toHaveValue('Paciente relata boa adesao. Orientacoes reforcadas.');
    await expect(page.getByText('Modelo aplicado à evolução. Revise e registre para confirmar.')).toBeVisible();

    await page.getByLabel('Salvar evolução atual como modelo').fill('Meu modelo de retorno');
    await page.getByRole('button', { name: 'Salvar modelo' }).click();

    await expect.poll(() => prontuario.modeloEvolucaoCriado()).toEqual({
      nome: 'Meu modelo de retorno',
      origem: 'pessoal',
      tipo: 'retorno',
      conteudo: 'Paciente relata boa adesao. Orientacoes reforcadas.'
    });
    await expect(page.getByText('Modelo salvo.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('mostra peso e IMC somente leitura da avaliação vinculada à consulta (Fase 286)', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/consultas-recentes', async (route) => {
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify([
          { id: 'consulta-sem-medidas', titulo: 'Consulta sem medidas', inicioEm: '2026-07-20T13:00:00.000Z', status: 'concluida' },
          { id: 'consulta-com-medidas', titulo: 'Consulta com medidas', inicioEm: '2026-07-21T13:00:00.000Z', status: 'concluida' }
        ])
      });
    });
    await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          avaliacoes: [
            {
              id: 'avaliacao-vinculada', pacienteId: 'paciente-1', consultaId: 'consulta-com-medidas',
              avaliadaEm: '2026-07-21', protocolo: 'nenhum',
              medidas: { pesoKg: 70, alturaCm: 165 },
              resultado: { imc: 24.5, protocoloAplicado: 'nenhum', avisos: [] },
              criadoEm: '2026-07-21T13:00:00.000Z'
            },
            {
              id: 'avaliacao-1', pacienteId: 'paciente-1', avaliadaEm: '2026-06-21', protocolo: 'nenhum',
              medidas: { pesoKg: 70.4, alturaCm: 165 },
              resultado: { imc: 25.86, protocoloAplicado: 'nenhum', avisos: [] },
              criadoEm: '2026-06-21T13:00:00.000Z'
            }
          ],
          deltaUltimas: []
        })
      });
    });
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Atendimentos' }).click();
    const consulta = page.getByLabel('Vincular a consulta (opcional)');
    await expect(consulta).toBeEnabled();
    await expect(page.getByText('Medidas registradas nesta consulta')).toHaveCount(0);
    await consulta.selectOption('consulta-sem-medidas');
    await expect(page.getByText('Medidas registradas nesta consulta')).toHaveCount(0);
    await consulta.selectOption('consulta-com-medidas');
    await expect(page.getByText('Medidas registradas nesta consulta')).toBeVisible();
    await expect(page.getByText('Peso: 70,0 kg · IMC: 24,50')).toBeVisible();
    await expect(page.getByLabel('Conteúdo da evolução')).toHaveValue('');
    await assertSemOverflowHorizontal(page);
  });

  test('permite prescrever tarefa de acompanhamento', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Plano' }).click();
    await page.getByLabel('Título da tarefa').fill('Beber agua no periodo da tarde');
    await page.getByLabel('Categoria da tarefa').selectOption('meta');
    await page.getByLabel('Prioridade da tarefa').selectOption('media');
    await page.getByLabel('Vencimento da tarefa').fill('2026-07-29T15:00');
    await page.getByLabel('Descrição da tarefa').fill('Meta diaria de 1 litro entre 13h e 18h.');
    await page.getByRole('button', { name: 'Prescrever tarefa' }).click();

    await expect.poll(() => prontuario.criouTarefa()).toBe(true);
    await expect(page.getByText('Tarefa de acompanhamento prescrita.')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Beber agua no período da tarde' })).toBeVisible();
    await expect(page.getByText('Meta diária de 1 litro entre 13h e 18h.')).toBeVisible();
    await page.getByRole('tab', { name: 'Resumo' }).click();
    const atividade = page.getByRole('region', { name: 'Atividade do prontuário' });
    await expect(atividade.getByText('Tarefas pendentes')).toBeVisible();
    await expect(atividade.getByText('Tarefas pendentes').locator('..').getByText('1', { exact: true })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('Fase 239 - valida jornada sintetica, versionada e acessivel de conduta terapeutica', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tablist', { name: 'Áreas principais do prontuário' }).getByRole('tab', { name: 'Plano' }).click();
    const subareas = page.getByRole('tablist', { name: 'Subáreas de Plano' });
    const acompanhamento = subareas.getByRole('tab', { name: 'Acompanhamento' });
    await acompanhamento.focus();
    await acompanhamento.press('ArrowRight');
    const condutas = subareas.getByRole('tab', { name: 'Condutas terapêuticas' });
    await expect(condutas).toBeFocused();
    await expect(condutas).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Condutas terapêuticas' })).toBeVisible();
    await expect(page.getByText(/mantido fora do portal/i)).toBeVisible();

    await page.getByLabel('Título').fill('Teste sintetico de prontuario');
    await page.getByLabel('Conteúdo documentado').fill('Conteudo de validacao sem orientacao clinica.');
    await page.getByRole('button', { name: 'Criar rascunho' }).click();
    await expect.poll(() => prontuario.condutas()[0]?.versoes[0]?.estado).toBe('rascunho');
    await expect(page.getByRole('button', { name: 'Publicar' })).toBeVisible();

    await page.getByRole('button', { name: 'Publicar' }).click();
    await expect.poll(() => prontuario.condutas()[0]?.versoes[0]?.estado).toBe('publicada');
    await page.getByRole('button', { name: 'Nova versão' }).click();
    await expect.poll(() => prontuario.condutas()[0]?.versoes).toHaveLength(2);
    await page.getByText('Ver versões (2)').click();
    await expect(page.getByText('Versão 2: rascunho')).toBeVisible();

    await page.getByRole('button', { name: 'Arquivar' }).click();
    const dialogo = page.getByRole('alertdialog', { name: 'Arquivar conduta terapêutica' });
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Arquivar conduta' }).click();
    await expect.poll(() => prontuario.condutas()[0]?.arquivadaEm).toBeTruthy();
    await expect(page.getByText('Conduta arquivada.')).toBeVisible();
    await expect(page.getByText('Arquivada', { exact: true })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite aplicar e salvar item na biblioteca de condutas (PB-23)', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tablist', { name: 'Áreas principais do prontuário' }).getByRole('tab', { name: 'Plano' }).click();
    const subareas = page.getByRole('tablist', { name: 'Subáreas de Plano' });
    await subareas.getByRole('tab', { name: 'Acompanhamento' }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(subareas.getByRole('tab', { name: 'Condutas terapêuticas' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Biblioteca de condutas' })).toBeVisible();

    await page.getByLabel('Aplicar item da biblioteca').selectOption('biblioteca-conduta-1');
    await page.getByRole('button', { name: 'Aplicar' }).click();

    await expect(page.getByLabel('Tipo')).toHaveValue('orientacao');
    await expect(page.getByLabel('Título')).toHaveValue('Orientação pós-consulta padrão');
    await expect(page.getByLabel('Conteúdo documentado')).toHaveValue(
      'Manter hidratacao e retornar em 30 dias caso persista.'
    );
    await expect(page.getByText('Item aplicado. Revise antes de criar o rascunho.')).toBeVisible();

    await page.getByLabel('Salvar conduta atual na biblioteca').fill('Minha orientação padrão');
    await page.getByRole('button', { name: 'Salvar na biblioteca' }).click();

    await expect.poll(() => prontuario.itemBibliotecaCondutaCriado()).toEqual({
      nome: 'Minha orientação padrão',
      tipo: 'orientacao',
      conteudo: 'Manter hidratacao e retornar em 30 dias caso persista.'
    });
    await expect(page.getByText('Item salvo na biblioteca.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('PB-17 mostra serie do marcador e permite ajustar a faixa na coleta', async ({ page }) => {
    await prepararProntuarioMockado(page);
    let coletaCriada = null;
    await page.route('**/api/exames/marcadores*', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        itens: [{ id: 'catalogo-1', nome: 'Ferritina', unidade: 'ng/mL', limiteInferior: '10', limiteSuperior: '40' }],
        total: 1, pagina: 1, limite: 100
      }) });
    });
    await page.route('**/api/pacientes/paciente-1/exames-laboratoriais', async (route) => {
      if (route.request().method() === 'POST') {
        coletaCriada = route.request().postDataJSON();
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ id: 'coleta-nova' }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
        { id: 'coleta-2', coletadaEm: '2026-08-11', marcadores: [{ id: 'resultado-2', catalogoMarcadorId: 'catalogo-1', nome: 'Ferritina', valor: '42', unidade: 'ng/mL', limiteInferior: '10', limiteSuperior: '40', situacaoFaixa: 'fora_da_faixa' }] },
        { id: 'coleta-1', coletadaEm: '2026-07-11', marcadores: [{ id: 'resultado-1', catalogoMarcadorId: 'catalogo-1', nome: 'Ferritina', valor: '35', unidade: 'ng/mL', limiteInferior: '10', limiteSuperior: '40', situacaoFaixa: 'dentro_da_faixa' }] }
      ]) });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tablist', { name: 'Áreas principais do prontuário' }).getByRole('tab', { name: 'Avaliações' }).click();
    await page.getByRole('tablist', { name: 'Subáreas de Avaliações' }).getByRole('tab', { name: 'Exames laboratoriais' }).click();

    await expect(page.getByText('Fora da faixa informada', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Série por marcador' })).toBeVisible();
    await expect(page.getByRole('table', { name: 'Série de Ferritina' }).getByRole('row')).toHaveCount(3);

    await page.getByLabel('Marcador do catálogo').first().selectOption('catalogo-1');
    await expect(page.getByLabel('Marcador', { exact: true })).toHaveValue('Ferritina');
    await page.getByLabel('Unidade', { exact: true }).fill('mg/dL');
    await expect(page.getByLabel('Limite inferior', { exact: true })).toHaveValue('');
    await expect(page.getByLabel('Limite superior', { exact: true })).toHaveValue('');
    await page.getByLabel('Marcador do catálogo').first().selectOption('');
    await page.getByLabel('Marcador do catálogo').first().selectOption('catalogo-1');
    await page.getByLabel('Limite superior', { exact: true }).fill('45');
    await page.getByLabel('Valor', { exact: true }).fill('43');
    await page.getByRole('button', { name: 'Registrar coleta' }).click();
    await expect.poll(() => coletaCriada?.marcadores?.[0]).toEqual(expect.objectContaining({
      catalogoMarcadorId: 'catalogo-1', limiteSuperior: '45', unidade: 'ng/mL', valor: '43'
    }));
  });

  test('Fase 308 mostra o resultado fora da faixa e abre Exames laboratoriais', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      resumoExamesInicial: {
        status: 'disponivel', coletasAnalisadas: 4, limiteColetas: 100, historicoTruncado: false,
        gruposAnalisados: 1, gruposNomeLivre: 1, semClassificacao: 0,
        duplicadosNaUltimaColeta: 0, totalForaFaixa: 1, itensLimitados: false,
        itens: [{ resultadoId: 'resultado-ferritina', coletaId: 'coleta-4', origemAgrupamento: 'nome_livre',
          nome: 'Ferritina', valor: '42', unidade: 'ng/mL', coletadaEm: '2026-08-11',
          limiteInferior: '10', limiteSuperior: '40', referencia: 'Adultos', metodo: 'Quimioluminescência' }]
      }
    });
    await page.goto('/pacientes/paciente-1');
    const secao = page.getByRole('region', { name: 'Exames fora da faixa informada' });
    await expect(secao).toBeVisible();
    await expect(secao.getByText('Último resultado por grupo entre 4 coletas analisadas.')).toBeVisible();
    await expect(secao.getByText('Ferritina', { exact: true })).toBeVisible();
    await expect(secao.getByText('42 ng/mL', { exact: true })).toBeVisible();
    await expect(secao.getByText('Nome livre', { exact: true })).toBeVisible();
    await expect(secao.getByText('11 de ago. de 2026')).toBeVisible();
    await secao.getByRole('button', { name: 'Ver exames laboratoriais' }).click();
    await expect(page.getByRole('tablist', { name: 'Subáreas de Avaliações' }).getByRole('tab', { name: 'Exames laboratoriais' })).toHaveAttribute('aria-selected', 'true');
    await assertSemOverflowHorizontal(page);
  });

  test('Fase 308 informa duplicidade, grupos sem classificação e limites de cobertura', async ({ page }) => {
    await prepararProntuarioMockado(page, {
      resumoExamesInicial: {
        status: 'disponivel', coletasAnalisadas: 100, limiteColetas: 100, historicoTruncado: true,
        gruposAnalisados: 12, gruposNomeLivre: 3, semClassificacao: 2,
        duplicadosNaUltimaColeta: 1, totalForaFaixa: 12, itensLimitados: true,
        itens: Array.from({ length: 10 }, (_, indice) => ({ resultadoId: `resultado-${indice}`, coletaId: 'coleta-100',
          origemAgrupamento: 'catalogo', nome: `Marcador ${indice}`, valor: '9', unidade: 'mg/L',
          coletadaEm: '2026-08-11', limiteSuperior: '5' }))
      }
    });
    await page.goto('/pacientes/paciente-1');
    const secao = page.getByRole('region', { name: 'Exames fora da faixa informada' });
    await expect(secao.getByText(/grupo com resultado duplicado na coleta — consultar Exames/)).toBeVisible();
    await expect(secao.getByText(/grupos sem classificação/)).toBeVisible();
    await expect(secao.getByText(/limitado às 100 coletas mais recentes/)).toBeVisible();
    await expect(secao.getByText('Mostrando 10 de 12 resultados fora da faixa nas coletas analisadas.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('Fase 308 permite tentar novamente após resumo indisponível e respeita acesso', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page, { resumoExamesInicial: { status: 'indisponivel' } });
    await page.goto('/pacientes/paciente-1');
    const secao = page.getByRole('region', { name: 'Exames fora da faixa informada' });
    await expect(secao.getByText('Resumo dos exames indisponível.')).toBeVisible();
    prontuario.definirResumoExames({ status: 'disponivel', coletasAnalisadas: 0, limiteColetas: 100,
      historicoTruncado: false, gruposAnalisados: 0, gruposNomeLivre: 0, semClassificacao: 0,
      duplicadosNaUltimaColeta: 0, totalForaFaixa: 0, itensLimitados: false, itens: [] });
    await secao.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(secao.getByText('Nenhum exame registrado.')).toBeVisible();

    await prepararProntuarioMockado(page, { permissoesRemovidas: ['pacientes.ler'] });
    await page.goto('/pacientes/paciente-1');
    await expect(page.getByRole('region', { name: 'Exames fora da faixa informada' }).getByText('Acesso não disponível.')).toBeVisible();
  });

  test('mostra a preparação da próxima consulta com o que mudou desde o último atendimento (PB-25)', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesExtras: ['planos_alimentares.ler'] });
    await page.goto('/pacientes/paciente-1');

    const secao = page.getByRole('region', { name: 'Preparação da próxima consulta' });
    await expect(secao).toBeVisible();
    await expect(secao.getByText('O que mudou desde o atendimento de 15/07/2026.')).toBeVisible();
    await expect(secao.getByText('Sem avaliação nova')).toBeVisible();
    await expect(secao.getByText('Check-ins')).toBeVisible();
    await expect(secao.getByText('2', { exact: true })).toBeVisible();
    await expect(secao.getByText('Formulários respondidos')).toBeVisible();
    await expect(secao.getByText('Mensagens recebidas')).toBeVisible();
    await expect(secao.getByText('Trocas no plano vigente')).toBeVisible();
    await expect(secao.getByText('3', { exact: true })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite criar material e enviar ao paciente', async ({ page }) => {
    const prontuario = await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Plano' }).click();
    await page.getByRole('tablist', { name: 'Subáreas de Plano' }).getByRole('tab', { name: 'Materiais' }).click();
    await page.getByLabel('Título do material').fill('Guia de hidratação');
    await page.getByLabel('Tipo do material').selectOption('link');
    await page.getByLabel('Categoria do material').fill('Habitos');
    await page.getByLabel('URL do material').fill('https://example.com/hidratacao');
    await page.getByLabel('Resumo do material').fill('Orientacao simples para rotina diaria.');
    await page.getByRole('button', { name: 'Salvar material' }).click();

    await expect.poll(() => prontuario.criouMaterial()).toBe(true);
    await expect(page.getByText('Material salvo na biblioteca.')).toBeVisible();
    await page.getByLabel('Material para enviar').selectOption('material-1');
    await page.getByLabel('Observação do envio').fill('Ler antes do retorno.');
    await page.getByRole('button', { name: 'Enviar material' }).click();

    await expect.poll(() => prontuario.enviouMaterial()).toBe(true);
    await expect(page.getByText('Material enviado ao paciente.', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Materiais enviados' })).toBeVisible();
    await expect(page.locator('article').filter({ hasText: 'Guia de hidratação' })).toBeVisible();
    await expect(page.getByText('Ler antes do retorno.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('copia material inicial para editar sem alterar o material original', async ({ page }) => {
    await prepararProntuarioMockado(page);
    const original = {
      id: 'material-inicial-1', tenantId: 'tenant-1', criadoPorUsuarioId: 'cliente-1',
      titulo: 'Como usar o portal', tipo: 'orientacao', categoria: 'Uso do portal',
      resumo: 'Orientação inicial.', conteudo: 'Texto original.', ativo: true,
      criadoEm: '2026-09-01T00:00:00.000Z', atualizadoEm: '2026-09-01T00:00:00.000Z'
    };
    let criado = null;
    await page.route('**/api/materiais', async (route) => {
      if (route.request().method() === 'POST') {
        criado = route.request().postDataJSON();
        await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({
          ...criado, id: 'material-copia-1', tenantId: 'tenant-1', criadoPorUsuarioId: 'profissional-1', ativo: true
        }) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([
        original, ...(criado ? [{ ...criado, id: 'material-copia-1' }] : [])
      ]) });
    });

    await page.goto('/pacientes/paciente-1?area=plano&aba=materiais');
    await page.getByLabel('Copiar material da biblioteca').selectOption(original.id);
    await expect(page.getByLabel('Título do material')).toHaveValue(original.titulo);
    await expect(page.getByLabel('Conteúdo da orientação')).toHaveValue(original.conteudo);
    await page.getByLabel('Título do material').fill('Como usar o portal da clínica');
    await page.getByLabel('Conteúdo da orientação').fill('Texto adaptado pela clínica.');
    await page.getByRole('button', { name: 'Salvar material' }).click();
    await expect.poll(() => criado?.conteudo).toBe('Texto adaptado pela clínica.');
    expect(original.conteudo).toBe('Texto original.');
    await expect(page.getByText('Material salvo na biblioteca.')).toBeVisible();
  });

  test('envia, confirma e exclui anexo clinico', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    await page.getByRole('tab', { name: 'Documentos' }).click();
    await page.getByRole('tablist', { name: 'Subáreas de Documentos' }).getByRole('tab', { name: 'Anexos' }).click();
    await expect(page.getByLabel('Vincular a consulta')).toBeVisible();
    await page.getByLabel('Categoria do novo anexo').selectOption('exame');
    await page.getByLabel('Arquivo').setInputFiles({
      name: 'hemograma.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.7 sintetico')
    });
    await page.getByRole('button', { name: 'Enviar anexo' }).click();

    await expect(page.getByText('Anexo confirmado e incluído no prontuário.')).toBeVisible();
    await expect(page.getByText('hemograma.pdf')).toBeVisible();
    await page.getByLabel('Filtrar anexos por categoria').selectOption('foto');
    await expect(page.getByText('Nenhum anexo nesta categoria')).toBeVisible();
    await page.getByLabel('Filtrar anexos por categoria').selectOption('exame');
    await expect(page.getByText('hemograma.pdf')).toBeVisible();
    await page.getByRole('button', { name: 'Excluir hemograma.pdf' }).click();
    await page.getByRole('button', { name: 'Excluir anexo', exact: true }).click();
    await expect(page.getByText('Nenhum anexo clínico')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('permite ajustar manualmente a prioridade de acompanhamento, mantendo calculado e efetivo separados', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await expect(secao.getByText('Alta · 82 pontos')).toBeVisible();
    await expect(secao.getByText('Sem ajuste manual em vigor.')).toBeVisible();

    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    const modal = page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' });
    await expect(modal.getByRole('button', { name: 'Aplicar ajuste' })).toBeVisible();
    await modal.getByLabel('Nova faixa').selectOption('baixa');
    await modal.getByLabel('Motivo').selectOption('acompanhamento_reduzido');
    await modal.getByLabel('Justificativa').fill('Paciente estabilizou após intervenção recente.');
    await modal.getByLabel('Válido até').fill(dataFutura(10));
    await modal.getByRole('button', { name: 'Aplicar ajuste' }).click();

    await expect(modal).toBeHidden();
    await expect(secao.getByText('Baixa — ajustada manualmente')).toBeVisible();
    await expect(secao.getByText('Alta · 82 pontos')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('mostra apuração pendente no prontuário sem atribuir baixa automaticamente', async ({ page }) => {
    await prepararProntuarioMockado(page);
    await page.route('**/api/pacientes/paciente-1/prioridade-acompanhamento', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          pacienteId: 'paciente-1', apurado: false,
          valorCalculado: { score: 0, faixa: 'baixa', fatores: [] },
          valorEfetivo: { faixa: 'baixa', origem: 'calculado' }
        })
      });
    });
    await page.goto('/pacientes/paciente-1');
    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await expect(secao.getByText('Aguardando apuração').first()).toBeVisible();
    await expect(secao.getByText('Baixa · 0 pontos')).toHaveCount(0);
  });

  test('permite alterar um ajuste manual ja ativo', async ({ page }) => {
    const controle = await prepararProntuarioMockado(page);
    controle.definirOverridePrioridade({
      faixa: 'alta',
      codigoMotivo: 'acompanhamento_intensificado',
      expiraEm: dataFuturaIso(5)
    });
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await expect(secao.getByText('Alta — ajustada manualmente')).toBeVisible();

    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    const modal = page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' });
    await modal.getByLabel('Nova faixa').selectOption('media');
    await modal.getByLabel('Motivo').selectOption('correcao_de_dado');
    await modal.getByLabel('Justificativa').fill('Ajuste após revisão do caso.');
    await modal.getByLabel('Válido até').fill(dataFutura(20));
    await modal.getByRole('button', { name: 'Salvar alteração' }).click();

    await expect(modal).toBeHidden();
    await expect(secao.getByText('Média — ajustada manualmente')).toBeVisible();
  });

  test('permite remover o ajuste manual, voltando ao calculado', async ({ page }) => {
    const controle = await prepararProntuarioMockado(page);
    controle.definirOverridePrioridade({
      faixa: 'alta',
      codigoMotivo: 'acompanhamento_intensificado',
      expiraEm: dataFuturaIso(5)
    });
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    const modal = page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' });
    await modal.getByRole('button', { name: 'Remover ajuste' }).click();
    const confirmacao = page.getByRole('alertdialog', { name: 'Remover ajuste manual' });
    await expect(modal).toBeHidden();
    await expect(confirmacao).toBeVisible();
    await confirmacao.getByRole('button', { name: 'Remover' }).click();

    await expect(page.locator('[role$="dialog"]')).toHaveCount(0);
    await expect(secao.getByText('Sem ajuste manual em vigor.')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.body.style.overflow)).toBe('');
    await page.reload();
    await expect(secao.getByText('Sem ajuste manual em vigor.')).toBeVisible();
    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    await expect(page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' })).toBeVisible();
  });

  test('trata falha de rede ao salvar o ajuste sem quebrar a tela', async ({ page }) => {
    const controle = await prepararProntuarioMockado(page);
    controle.definirFalhaOverridePrioridade({ status: 500, mensagem: 'Falha sintetica ao salvar override.' });
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    const modal = page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' });
    await modal.getByLabel('Justificativa').fill('Tentativa que deve falhar de propósito.');
    await modal.getByLabel('Válido até').fill(dataFutura(10));
    await modal.getByRole('button', { name: 'Aplicar ajuste' }).click();

    await expect(modal.getByText('Não foi possível salvar o ajuste de prioridade. Tente novamente.')).toBeVisible();
    await expect(modal).toBeVisible();
    await expect(page.getByText('Internal server error')).toHaveCount(0);
  });

  test('trata paciente fora do escopo ao tentar ajustar a prioridade', async ({ page }) => {
    const controle = await prepararProntuarioMockado(page);
    controle.definirFalhaOverridePrioridade({ status: 404, mensagem: 'Paciente não encontrado no escopo do profissional.' });
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await secao.getByRole('button', { name: 'Ajustar prioridade' }).click();
    const modal = page.getByRole('dialog', { name: 'Ajustar prioridade de acompanhamento' });
    await modal.getByLabel('Justificativa').fill('Tentativa fora do escopo do profissional.');
    await modal.getByLabel('Válido até').fill(dataFutura(10));
    await modal.getByRole('button', { name: 'Aplicar ajuste' }).click();

    await expect(modal.getByText('Este conteúdo não está mais disponível.')).toBeVisible();
    await expect(modal).toBeVisible();
  });

  test('oculta a acao de ajustar prioridade sem a permissao pacientes.gerenciar', async ({ page }) => {
    await prepararProntuarioMockado(page, { permissoesRemovidas: ['pacientes.gerenciar'] });
    await page.goto('/pacientes/paciente-1');

    const secao = page.locator('section', { has: page.getByRole('heading', { name: 'Prioridade de acompanhamento' }) });
    await expect(secao.getByText('Alta · 82 pontos')).toBeVisible();
    await expect(secao.getByRole('button', { name: 'Ajustar prioridade' })).toHaveCount(0);
  });
});


test.describe('operacoes LGPD', () => {
  test('exibe fila LGPD e permite iniciar tratativa', async ({ page }) => {
    const operacoes = await prepararOperacoesMockadas(page);
    await page.goto('/operacoes');

    await page.getByRole('tab', { name: 'Incidentes' }).click();
    await expect(page.getByRole('heading', { name: 'Alertas operacionais' })).toBeVisible();
    await expect(page.getByText('Outbox com eventos pendentes atrasados')).toBeVisible();
    await page.getByRole('tab', { name: 'Comunicações' }).click();
    await expect(page.getByRole('heading', { name: 'Central de comunicação' })).toBeVisible();
    await expect(page.getByText('SMTP indisponível')).toBeVisible();
    await page.getByRole('tab', { name: 'LGPD' }).click();
    await expect(page.getByRole('heading', { name: 'Solicitações LGPD' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Retenção e exclusão programada' })).toBeVisible();
    await expect(page.getByText('11 itens vencidos')).toBeVisible();
    await page.getByRole('button', { name: 'Programar retenção LGPD' }).click();
    await expect.poll(() => operacoes.programouRetencao()).toBe(true);
    await expect(page.getByText('Retenção LGPD programada: RET-20260723120000.')).toBeVisible();
    await expect(page.getByText('LGPD-123')).toBeVisible();
    await expect(page.getByText('Atualizar telefone cadastrado.')).toBeVisible();

    await page.getByRole('button', { name: 'Iniciar tratativa' }).click();
    await expect(page.getByText('Solicitação LGPD atualizada: LGPD-123.')).toBeVisible();

    await page.getByRole('button', { name: 'Ver detalhes LGPD-123' }).click();
    await expect(page.getByRole('heading', { name: 'Detalhe do protocolo LGPD-123' })).toBeVisible();
    await expect(page.getByText('Validando cadastro.')).toBeVisible();
    await page.getByRole('button', { name: 'Exportar protocolo LGPD-123' }).click();
    await expect.poll(() => operacoes.requisitouCsvLgpd()).toBe(true);

    await page.getByRole('button', { name: 'Preparar resposta LGPD-123' }).click();
    await expect(page.getByRole('heading', { name: 'Resposta ao paciente' })).toBeVisible();
    await expect(page.getByText('Atualização da solicitação LGPD LGPD-123')).toBeVisible();
    await expect(page.getByText('Seu pedido LGPD LGPD-123 está em tratamento. Protocolo: LGPD-123.')).toBeVisible();
    await page.evaluate(() => Object.defineProperty(navigator, 'clipboard', { value: { writeText: async () => { throw new Error('negado'); } } }));
    await page.getByRole('button', { name: 'Copiar resposta LGPD-123' }).click();
    // Sem permissão de cópia, a tela não pode dizer que copiou.
    await expect(page.getByText('Não foi possível copiar. Selecione o texto da resposta na tela e copie.')).toBeVisible();
    await expect(page.getByText('Resposta LGPD copiada para LGPD-123.')).toHaveCount(0);
    await page.evaluate(() => { navigator.clipboard.writeText = async () => undefined; });
    await page.getByRole('button', { name: 'Copiar resposta LGPD-123' }).click();
    await expect(page.getByText('Resposta LGPD copiada para LGPD-123.')).toBeVisible();
    await page.getByRole('tab', { name: 'Auditoria' }).click();
    await expect(page.getByRole('heading', { name: 'Auditoria sensível' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });
});

test.describe('operacoes assinatura', () => {
  test('exibe solicitacao comercial e permite aplicar plano manualmente', async ({ page }) => {
    const operacoes = await prepararOperacoesMockadas(page);
    await page.goto('/operacoes');

    await page.getByRole('tab', { name: 'Filas' }).click();
    await expect(page.getByRole('heading', { name: 'Assinaturas' })).toBeVisible();
    await expect(page.getByText('Mais usuários administrativos.')).toBeVisible();
    await page.getByRole('button', { name: 'Aplicar Clínica' }).click();
    await expect(page.getByText(`Plano Clínica aplicado para ${credenciais.tenantSlug}.`)).toBeVisible();
    await expect.poll(() => operacoes.aplicouPlanoAssinatura()).toBe(true);
    await assertSemOverflowHorizontal(page);
  });
});

test.describe('operacoes rollout seguro', () => {
  test('mostra metricas sanitizadas e libera funcionalidades por clinica', async ({ page }) => {
    const operacoes = await prepararOperacoesMockadas(page);
    await page.goto('/operacoes');

    await page.getByRole('tab', { name: 'Rollout' }).click();
    await expect(page.getByRole('heading', { name: 'Release abc123def456' })).toBeVisible();
    await expect(page.getByText('promover', { exact: true })).toBeVisible();
    await expect(page.getByText('req-sintetico-1')).toBeVisible();
    await page.getByLabel('Clínica', { exact: true }).selectOption('00000000-0000-4000-8000-000000000002');
    await page.getByLabel('IA clínica').check();
    await page.getByRole('button', { name: 'Aplicar' }).click();
    await expect.poll(() => operacoes.atualizouFlags()).toBe(true);
    await expect(page.getByText('Funcionalidades atualizadas para a clínica selecionada e registradas na auditoria.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });
});


test.describe('acompanhamento gestacional - Fase 313', () => {

test('Fase 313: episodios, series separadas, duplicatas e cobertura acessivel', async ({ page }) => {
  await prepararProntuarioMockado(page);
  let g = detalheGestacao();
  let confirmouCompartilhamento = false;
  await page.route('**/api/pacientes/paciente-1/gestacoes**', async route => {
    const url = new URL(route.request().url());
    if (route.request().method() === 'PUT') {
      const body = route.request().postDataJSON();
      confirmouCompartilhamento = body.confirmar && body.compartilhada;
      g = { ...g, compartilhada: true, versao: 2 };
      return route.fulfill({ json: g });
    }
    if (url.pathname.endsWith('/gestacoes')) return route.fulfill({ json: { itens: [g], proximoCursor: null } });
    return route.fulfill({ json: url.searchParams.has('cursor') ? { ...g, avaliacoes: [], proximoCursor: null } : g });
  });
  await page.goto('/pacientes/paciente-1');
  await page.getByRole('tab', { name: 'Avaliações', exact: true }).click();
  await page.getByRole('tab', { name: 'Antropometria', exact: true }).click();
  await page.getByRole('combobox', { name: 'Gestação', exact: true }).selectOption(episodioId);
  const table = page.getByRole('table', { name: 'Avaliações da referência 1' });
  await expect(table.getByRole('row')).toHaveCount(3);
  await expect(page.getByText(/Cobertura parcial: carregue mais/)).toBeVisible();
  await page.getByRole('combobox', { name: 'Versão da referência', exact: true }).selectOption('2');
  await expect(page.getByRole('table', { name: 'Avaliações da referência 2' }).getByRole('row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Liberar no portal' }).click();
  const liberar = page.getByRole('alertdialog', { name: 'Liberar no portal?' });
  await expect(liberar).toContainText('O paciente também precisará aceitar o termo');
  await liberar.getByRole('button', { name: 'Cancelar' }).click();
  expect(confirmouCompartilhamento).toBe(false);
  await page.getByRole('button', { name: 'Liberar no portal' }).click();
  await liberar.getByRole('button', { name: 'Liberar no portal' }).click();
  await expect.poll(() => confirmouCompartilhamento).toBe(true);
  await page.getByRole('button', { name: 'Carregar mais avaliações', exact: true }).click();
  await expect(page.getByText('Todas as avaliações disponíveis desta gestação foram carregadas. Cada versão usa sua própria base de peso e altura.')).toBeVisible();
  expect((await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations).toEqual([]);
  await assertSemOverflowHorizontal(page);
});

test('Fase 313: confirma condicao, divergencia e IG na data antes de registrar', async ({ page }) => {
  await prepararProntuarioMockado(page);
  let entrada;
  await page.route('**/api/pacientes/paciente-1/gestacoes', route => route.fulfill({ json: { itens: [detalheGestacao()], proximoCursor: null } }));
  await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas', async route => {
    if (route.request().method() === 'POST') {entrada = route.request().postDataJSON();return route.fulfill({ status: 201, json: { id: 'avaliacao-313' } });}
    return route.fulfill({ json: { avaliacoes: [], deltaUltimas: [] } });
  });
  await page.goto('/pacientes/paciente-1');
  await page.getByRole('tab', { name: 'Avaliações', exact: true }).click();
  await page.getByRole('tab', { name: 'Antropometria', exact: true }).click();
  await page.getByRole('combobox', { name: 'Condição', exact: true }).selectOption('gestante');
  await page.getByRole('combobox', { name: 'Gestação vinculada', exact: true }).selectOption(episodioId);
  await page.getByLabel('Semanas completas na avaliação').fill('22');
  await page.getByLabel('Dias adicionais').fill('4');
  await page.getByRole('combobox', { name: 'Origem da idade gestacional', exact: true }).selectOption('pre_natal');
  await page.getByRole('combobox', { name: 'Tipo da gestação', exact: true }).selectOption('unica');
  await page.getByRole('combobox', { name: 'Risco confirmado', exact: true }).selectOption('habitual');
  await page.getByLabel('Peso (kg)', { exact: true }).fill('61,2');
  await page.getByLabel('Altura (cm)', { exact: true }).fill('160');
  const confirmar = page.getByRole('checkbox', { name: /Confirmo a condição e a idade/ });
  await confirmar.check();
  await page.getByLabel('Dias adicionais').fill('0');
  await expect(confirmar).not.toBeChecked();
  await confirmar.check();
  await page.getByRole('checkbox', { name: /Confirmo a divergência/ }).check();
  await page.getByRole('button', { name: 'Registrar avaliação' }).click();
  await expect.poll(() => entrada).toMatchObject({ condicaoGestacional: 'gestante', confirmarDivergenciaPerfil: true, pesoKg: 61.2, gestacao: { gestacaoId: episodioId, referenciaNumero: 2, semanas: 22, dias: 0, origemIdadeGestacional: 'pre_natal' } });
  expect(entrada.chaveCriacao).toMatch(/^[0-9a-f-]{36}$/);
  await expect(page.getByText('Avaliação registrada.', { exact: true })).toBeVisible();
});

});

test.describe('acompanhamento pediátrico - Fase 314', () => {
  for (const versao of ['pediatrico-medidas-v1','pediatrico-medidas-v2']) {
  test(`Fase 314: registro confirmado, histórico paginado, bloqueio clínico e acessibilidade (${versao})`, async ({ page }) => {
    await prepararProntuarioMockado(page);
    let entrada, chamadas = 0, negar = false;
    const contexto = { confirmado: true, nascimento: '2024-01-01', sexoCurva: 'nao_informado', tecnica: 'deitado', edema: 'desconhecido', nascimentoTipo: 'nao_informado', tipoMedida: 'pos_natal' };
    const snapshot = { versao, ...(versao === 'pediatrico-medidas-v2' ? { protocoloG02: 'g02-rev9-3dd197df' } : {}), estado: 'protocolos_bloqueados', avaliadaEm: '2024-02-01', contexto, idade: { dias: 31,mesesEstatisticos: 31/30.4375,anosCompletos: 0 }, medidas: { pesoKg: 0.8,alturaCm: 28 }, indicadores: ['imc_idade','estatura_idade','peso_idade','peso_estatura'].map(indicador => ({ indicador,estado: 'bloqueado',motivo: versao === 'pediatrico-medidas-v1' ? 'protocolo_nao_ratificado' : 'validacao_computacional_e_direitos_pendentes' })) };
    await page.route('**/api/pacientes/paciente-1/acompanhamento-pediatrico**',route => {
      chamadas++;
      if (negar) return route.fulfill({ status: 403,json: { message: 'Acesso revogado.' } });
      const mais = new URL(route.request().url()).searchParams.has('cursor');
      return route.fulfill({ json: { itens: mais ? [] : [{ id: 'ped-1',snapshot }],registrosExaminados: mais ? 1 : 50,itensExibidos: mais ? 0 : 1,temMaisHistorico: !mais,proximoCursor: mais ? undefined : '10000000-0000-4000-8000-000000000001' } });
    });
    await page.route('**/api/pacientes/paciente-1/avaliacoes-antropometricas',route => {
      if (route.request().method() === 'POST') { entrada = route.request().postDataJSON(); return route.fulfill({ status: 201,json: { id: 'ped-2' } }); }
      return route.fulfill({ json: { avaliacoes: [],deltaUltimas: [] } });
    });
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab',{ name: 'Avaliações',exact: true }).click();
    await page.getByRole('tab',{ name: 'Antropometria',exact: true }).click();
    const tabela = page.getByRole('table',{ name: 'Histórico das medidas originais e contexto preservado' });
    await expect(tabela.getByRole('row')).toHaveCount(2);
    await expect(page.getByText('Protocolo clínico ratificado. Referências e classificações pediátricas ainda não habilitadas.')).toBeVisible();
    await expect(tabela.getByText(/protocolo não ratificado/)).toHaveCount(0);
    await expect(tabela.getByText(versao === 'pediatrico-medidas-v1' ? /referências e classificações não habilitadas na data do registro/ : /validação computacional e direitos pendentes/)).toHaveCount(4);

    await expect(page.getByText('Nenhuma avaliação pediátrica nesta cobertura do histórico.')).toHaveCount(0);
    await page.getByRole('button',{ name: 'Consultar mais histórico' }).click();
    await expect(page.getByText(/Fim da cobertura consultada/)).toBeVisible();
    await expect(tabela.getByRole('row')).toHaveCount(2);
    await page.getByText('Registrar avaliação pediátrica',{ exact: true }).click();
    await page.getByLabel('Data da avaliação',{ exact: true }).fill('2024-02-01');
    await page.getByLabel('Nascimento conferido').fill('2024-01-01');
    await page.getByLabel('Peso original (kg)').fill('0.8');
    await page.getByLabel('Comprimento/estatura original (cm)').fill('28');
    await page.getByRole('checkbox',{ name: /Conferi o contexto/ }).check();
    await page.getByRole('button',{ name: 'Confirmar registro',exact: true }).click();
    await expect.poll(() => entrada).toMatchObject({ pesoKg: 0.8,alturaCm: 28,pediatrico: { confirmado: true,nascimento: '2024-01-01',sexoCurva: 'nao_informado',edema: 'desconhecido' } });
    expect(entrada.chaveCriacao).toMatch(/^[0-9a-f-]{36}$/);
    expect(entrada).not.toHaveProperty('metricasCompartilhadasPortal');
    await expect(page.getByRole('status').filter({ hasText: 'Avaliação registrada. Medidas preservadas' })).toBeVisible();
    expect(chamadas).toBeGreaterThanOrEqual(3);
    expect((await new AxeBuilder({ page }).include('main').withTags(['wcag2a','wcag2aa','wcag21aa']).analyze()).violations).toEqual([]);
    await assertSemOverflowHorizontal(page);
    negar = true;
    await page.getByRole('button',{ name: 'Atualizar histórico',exact: true }).click();
    await expect(tabela.getByRole('row')).toHaveCount(1);
    await expect(page.getByRole('alert').filter({ hasText: 'Não foi possível carregar o acompanhamento' })).toBeVisible();
  });
  }
});

for (const papel of ['Collaborator','SuperAdmin']) {
  test(`Fase 314 REV9: ${papel} consulta sem formulário de escrita pediátrica`, async ({ page }) => {
    await prepararProntuarioMockado(page,{ papel });
    await page.route('**/api/pacientes/paciente-1/acompanhamento-pediatrico**',route=>route.fulfill({json:{itens:[],registrosExaminados:0,itensExibidos:0,temMaisHistorico:false}}));
    await page.goto('/pacientes/paciente-1');
    await page.getByRole('tab',{name:'Avaliações',exact:true}).click();
    await page.getByRole('tab',{name:'Antropometria',exact:true}).click();
    await expect(page.getByRole('heading',{name:'Acompanhamento pediátrico'})).toBeVisible();
    await expect(page.getByText('Registrar avaliação pediátrica',{exact:true})).toHaveCount(0);
    await expect(page.getByRole('table',{name:'Histórico das medidas originais e contexto preservado'})).toBeVisible();
  });
}
