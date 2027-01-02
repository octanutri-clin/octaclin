import { expect, test } from '@playwright/test';
import { aplicarEspacamentoDeTextoWcag, detectarMovimentoIgnorandoReducedMotion, auditarReflow } from './apoio-reflow.mjs';

// ---------------------------------------------------------------------------
// PR 31 da governanca de acessibilidade: reflow e acessibilidade visual.
//
// POR QUE VIEWPORT EM CSS PX, E NAO `document.body.style.zoom`
//
// O SC 1.4.10 (Reflow) do WCAG 2.2 e definido em CSS px, nao em fator de zoom:
// "conteudo pode ser apresentado sem perda de informacao ou funcionalidade e
// sem exigir rolagem em duas dimensoes para uma largura equivalente a 320 CSS
// px". A propria Understanding do W3C indica reduzir a janela ate 320 CSS px
// como forma valida de verificar o criterio, porque o que o zoom faz e
// justamente reduzir a quantidade de CSS px disponiveis para o layout.
//
// `document.body.style.zoom` escala a caixa DEPOIS do layout: media queries,
// wrapping, grid e flex continuam recebendo a largura original, entao o reflow
// nunca e exercitado e o teste passaria sem provar nada. `deviceScaleFactor`
// tambem nao serve: ele muda a densidade de pixels do dispositivo, nao os CSS
// px do layout.
//
// Equivalencias usadas, sobre a referencia de 1280 CSS px:
//   200% -> 1280 / 2 = 640 CSS px de largura
//   400% -> 1280 / 4 = 320 CSS px de largura (o limite literal do criterio)
// Para o eixo horizontal, o criterio pede 256 CSS px de altura; e o que a
// configuracao de paisagem exercita.
//
// Todos os dados sao sinteticos e todas as APIs sao interceptadas: nenhuma
// chamada real a backend, Gmail, Google Agenda, Meta ou WhatsApp.
// ---------------------------------------------------------------------------

const LARGURA_REFERENCIA = 1280;

const VIEWPORTS = [
  { nome: 'zoom 200%', largura: LARGURA_REFERENCIA / 2, altura: 512, orientacao: 'retrato' },
  { nome: 'zoom 400%', largura: LARGURA_REFERENCIA / 4, altura: 512, orientacao: 'retrato' },
  { nome: 'zoom 400% paisagem', largura: 512, altura: 256, orientacao: 'paisagem' }
];

// ---------------------------------------------------------------------------
// Mocks sinteticos. Seguem o formato ja usado em
// fase-249-densidade-responsividade.spec.mjs (catch-all `**/api/**` com
// fallback), que e o padrao desta suite. Extrair um modulo comum entre os
// specs seria refatoracao fora do escopo deste PR.
// ---------------------------------------------------------------------------

const PERMISSOES_CONSOLE = [
  'console.acessar',
  'dashboard.ler',
  'agenda.consultas.ler',
  'agenda.consultas.criar',
  'pacientes.listar',
  'pacientes.ler',
  'pacientes.gerenciar',
  'profissionais.ler',
  'questionarios.ler',
  'questionarios.gerenciar',
  'comunicacoes.mensagens.ler',
  'comunicacoes.mensagens.enviar'
];

const pacienteSintetico = {
  id: 'paciente-reflow-1',
  tenantId: 'tenant-sintetico',
  profissionalResponsavelId: 'profissional-reflow-1',
  nome: 'Participante Sintético com Nome Bastante Longo Para Testar Quebra',
  contato: 'participante.sintetico@octaclin.test',
  dataNascimento: '1990-03-12',
  statusAdesao: 'em_acompanhamento',
  criadoEm: '2026-08-20T10:00:00.000Z'
};

const profissionalSintetico = {
  id: 'profissional-reflow-1',
  tenantId: 'tenant-sintetico',
  usuarioId: 'usuario-reflow-1',
  nome: 'Equipe Sintética de Acompanhamento',
  especialidade: 'Acompanhamento sintético',
  criadoEm: '2026-08-20T10:00:00.000Z'
};

const consultaSintetica = {
  id: 'consulta-reflow-1',
  tenantId: 'tenant-sintetico',
  pacienteId: pacienteSintetico.id,
  pacienteNome: pacienteSintetico.nome,
  profissionalId: profissionalSintetico.id,
  profissionalNome: profissionalSintetico.nome,
  titulo: 'Consulta sintética de acompanhamento',
  inicioEm: '2026-08-24T13:00:00.000Z',
  fimEm: '2026-08-24T14:00:00.000Z',
  timezone: 'America/Sao_Paulo',
  status: 'agendada',
  modalidade: 'presencial',
  local: 'Sala Sintética',
  notificacoes: {},
  payload: {},
  criadoEm: '2026-08-20T12:00:00.000Z',
  atualizadoEm: '2026-08-20T12:00:00.000Z'
};

function responderJson(route, corpo) {
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(corpo) });
}

async function prepararConsoleSintetico(page) {
  const naoMockadas = [];

  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/dashboard'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/**', async (route) => {
    const caminho = new URL(route.request().url()).pathname;

    if (caminho === '/api/auth/session') {
      return responderJson(route, {
        autenticado: true,
        apiUrl: 'http://backend.sintetico.local',
        tenantSlug: 'clinica-sintetica',
        email: 'profissional.sintetico@octaclin.test',
        expiraEm: '2026-12-31T18:00:00.000Z',
        papel: 'Professional',
        permissoes: PERMISSOES_CONSOLE,
        destinoInicial: '/dashboard'
      });
    }
    if (caminho === '/api/notificacoes') return responderJson(route, { naoLidas: 0, itens: [] });
    if (caminho === '/api/agenda/consultas') return responderJson(route, [consultaSintetica]);
    if (caminho === '/api/agenda/solicitacoes') return responderJson(route, { itens: [], total: 0 });
    if (caminho === '/api/agenda/google/status') return responderJson(route, { conectado: false });
    if (caminho === '/api/agenda/agendamento-publico') return responderJson(route, null);
    if (caminho === '/api/pacientes') return responderJson(route, { itens: [pacienteSintetico], total: 1 });
    if (caminho === '/api/pacientes/filtros-salvos') return responderJson(route, { itens: [] });
    if (caminho === '/api/profissionais') return responderJson(route, { itens: [profissionalSintetico], total: 1 });
    // Formato real do BFF, copiado do mock ja validado em acessibilidade.spec.mjs.
    if (caminho.startsWith('/api/dashboard')) {
      return responderJson(route, {
        contexto: { periodo: 'hoje', inicioEm: '2026-08-24T00:00:00.000Z', fimEm: '2026-08-24T23:59:59.999Z' },
        indicadores: {
          consultasHoje: 1, proximas: 1, concluidas: 0, reagendadas: 0, canceladas: 0, faltas: 0,
          semRetorno30: 0, semRetorno60: 0, semRetorno90Mais: 0, formulariosPendentes: 0,
          tarefasVencidas: 0, solicitacoesPendentes: 0, comunicacoesEmAlerta: 0, pacientesRiscoAlto: 0
        },
        atendimentos: [], semRetorno: [], tarefasVencidas: [], formulariosPendentes: [],
        solicitacoesPendentes: [], comunicacoes: [], alertas: [], selecaoObrigatoria: false
      });
    }
    if (caminho === '/api/questionarios/modelos') return responderJson(route, []);
    if (caminho === '/api/questionarios') return responderJson(route, { itens: [], total: 0 });
    if (caminho.startsWith('/api/biblioteca-perguntas')) return responderJson(route, []);
    if (caminho === '/api/comunicacoes/portal-paciente') return responderJson(route, { itens: [], pagina: 0, temMais: false });

    naoMockadas.push(`${route.request().method()} ${caminho}`);
    return responderJson(route, []);
  });

  return { naoMockadas };
}

async function prepararPortalSintetico(page) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Patient', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/portal'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/**', async (route) => {
    const caminho = new URL(route.request().url()).pathname;

    if (caminho === '/api/portal/paciente/gestacoes') {
      return responderJson(route, { itens: [], proximoCursor: null });
    }

    if (caminho === '/api/portal/paciente') {
      return responderJson(route, {
        paciente: { id: 'paciente-reflow-1', nome: 'Participante Sintético', statusAdesao: 'aderente' },
        perfil: {
          email: 'participante.sintetico@octaclin.test',
          preferenciasContato: {
            email: true,
            whatsapp: false,
            canalPreferido: 'email',
            horarioPermitido: { inicio: '08:00', fim: '20:00', timezone: 'America/Sao_Paulo' }
          },
          profissionalResponsavelId: 'profissional-reflow-1'
        },
        resumo: { consultasProximas: 1, formulariosPendentes: 0, formulariosRespondidos: 0, mensagensRecentes: 0 },
        consultasProximas: [
          {
            id: 'consulta-portal-1',
            titulo: 'Consulta sintética de acompanhamento nutricional',
            inicioEm: '2026-09-10T13:00:00.000Z',
            fimEm: '2026-09-10T13:50:00.000Z',
            status: 'agendada',
            local: 'Online'
          }
        ],
        formulariosPendentes: [],
        formulariosRespondidos: [],
        mensagensRecentes: [],
        diariosRecentes: [],
        lgpd: { versaoAtual: '2026-08', documentosLegais: [], consentimentos: [], solicitacoes: [] }
      });
    }
    if (caminho === '/api/notificacoes') return responderJson(route, { naoLidas: 0, itens: [] });
    return responderJson(route, []);
  });
}

async function prepararAgendamentoPublicoSintetico(page) {
  await page.route('**/api/**', async (route) => {
    const caminho = new URL(route.request().url()).pathname;
    if (caminho === '/api/agendamentos-publicos/token-publico') {
      return responderJson(route, {
        clinica: { nome: 'Clínica Sintética', corPrimaria: '#247BA0' },
        profissional: { nomeExibicao: 'Equipe Sintética', especialidade: 'Acompanhamento sintético' },
        timezone: 'America/Sao_Paulo',
        duracaoMinutos: 50,
        dias: [
          {
            data: '2026-09-03',
            rotulo: '03/09/2026',
            horarios: [
              { inicioEm: '2026-09-03T13:00:00.000Z', rotulo: '10:00' },
              { inicioEm: '2026-09-03T14:00:00.000Z', rotulo: '11:00' }
            ]
          }
        ]
      });
    }
    return responderJson(route, []);
  });
}

async function prepararFormularioPublicoSintetico(page) {
  await page.route('**/api/**', async (route) => {
    const caminho = new URL(route.request().url()).pathname;
    if (caminho === '/api/formularios/token-publico') {
      return responderJson(route, {
        envioId: 'envio-token-publico',
        titulo: 'Check-in sintético semanal',
        status: 'enviado',
        rascunhoVersao: 0,
        respostasRascunho: [],
        perguntas: [
          {
            id: 'pergunta-1',
            tipo: 'texto_longo',
            enunciado: 'Como foi a sua semana de acompanhamento nutricional sintético?',
            obrigatoria: true,
            configuracao: { secao: 'Hoje', limiteCaracteres: 500 },
            opcoes: [],
            ordem: 1
          }
        ]
      });
    }
    return responderJson(route, []);
  });
}

// ---------------------------------------------------------------------------
// Matriz: rota x viewport x orientacao x configuracao visual.
// ---------------------------------------------------------------------------

const ROTAS = [
  {
    nome: '/login',
    caminho: '/login',
    preparar: async () => undefined,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Acesso OctaClin' })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button', { name: 'Entrar' })
  },
  {
    nome: '/dashboard',
    caminho: '/dashboard',
    preparar: prepararConsoleSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Hoje', level: 1 })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button', { name: /Notificações/ })
  },
  {
    nome: '/agenda',
    caminho: '/agenda',
    preparar: prepararConsoleSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Agenda', level: 1 })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button').first()
  },
  {
    nome: '/pacientes',
    caminho: '/pacientes',
    preparar: prepararConsoleSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Pacientes', level: 1 })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button').first()
  },
  {
    nome: '/questionarios',
    caminho: '/questionarios',
    preparar: prepararConsoleSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Editor de Questionários', level: 1 })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('tab').first()
  },
  {
    nome: '/comunicacoes',
    caminho: '/comunicacoes',
    preparar: prepararConsoleSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Comunicações', level: 1 })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('tab').first()
  },
  {
    nome: '/portal (paciente)',
    caminho: '/portal',
    preparar: prepararPortalSintetico,
    aguardar: (page) => expect(page.locator('main')).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button').first()
  },
  {
    nome: '/agendar/token-publico',
    caminho: '/agendar/token-publico',
    preparar: prepararAgendamentoPublicoSintetico,
    aguardar: (page) => expect(page.locator('main')).toBeVisible(),
    alvoFoco: (page) => page.getByRole('button').first()
  },
  {
    nome: '/formularios/token-publico',
    caminho: '/formularios/token-publico',
    preparar: prepararFormularioPublicoSintetico,
    aguardar: (page) => expect(page.getByRole('heading', { name: 'Check-in sintético semanal' })).toBeVisible(),
    alvoFoco: (page) => page.getByRole('textbox').first()
  }
];

test.describe('PR 31 - reflow e acessibilidade visual', () => {
  for (const rota of ROTAS) {
    for (const viewport of VIEWPORTS) {
      test(`${rota.nome} - ${viewport.nome} (${viewport.largura}x${viewport.altura} CSS px, ${viewport.orientacao})`, async ({ page }) => {
        await page.setViewportSize({ width: viewport.largura, height: viewport.altura });
        await rota.preparar(page);
        await page.goto(rota.caminho);
        await rota.aguardar(page);

        const contexto = `${rota.nome} @ ${viewport.largura}x${viewport.altura}`;

        // 1.4.10 Reflow + 2.4.7/2.4.11 no estado padrao.
        await auditarReflow(page, contexto, { alvoFoco: rota.alvoFoco(page) });

        // 1.4.12 Text Spacing: mesmo estado, com o espacamento do criterio.
        await aplicarEspacamentoDeTextoWcag(page);
        await auditarReflow(page, `${contexto} + espacamento 1.4.12`);
      });
    }
  }

  test('prefers-reduced-motion neutraliza animacoes e transicoes no console', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 640, height: 512 });
    await prepararConsoleSintetico(page);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Hoje', level: 1 })).toBeVisible();

    const movimento = await detectarMovimentoIgnorandoReducedMotion(page);
    expect(movimento, `movimento ativo apesar de prefers-reduced-motion:\n${movimento.join('\n')}`).toEqual([]);
  });

  test('prefers-reduced-motion neutraliza animacoes e transicoes no portal publico', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 320, height: 512 });
    await prepararFormularioPublicoSintetico(page);
    await page.goto('/formularios/token-publico');
    await expect(page.getByRole('heading', { name: 'Check-in sintético semanal' })).toBeVisible();

    const movimento = await detectarMovimentoIgnorandoReducedMotion(page);
    expect(movimento, `movimento ativo apesar de prefers-reduced-motion:\n${movimento.join('\n')}`).toEqual([]);
  });

  test('conteudo operacional continua utilizavel a 320 CSS px, nao apenas visivel', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 512 });
    await prepararConsoleSintetico(page);
    await page.goto('/pacientes');
    await expect(page.getByRole('heading', { name: 'Pacientes', level: 1 })).toBeVisible();

    // "Utilizavel" = alcancavel por teclado, com foco visivel e nao coberto.
    // Percorre a sequencia real de tabulacao em vez de conferir so a caixa.
    await page.locator('nextjs-portal').evaluateAll((elementos) => elementos.forEach((elemento) => elemento.remove()));

    const problemas = [];
    for (let volta = 1; volta <= 15; volta += 1) {
      await page.keyboard.press('Tab');
      const passo = await page.evaluate(() => {
        const ativo = document.activeElement;
        if (!ativo || ativo === document.body) return null;
        const caixa = ativo.getBoundingClientRect();
        const estilo = getComputedStyle(ativo);
        const x = Math.min(Math.max(caixa.left + caixa.width / 2, 1), window.innerWidth - 1);
        const y = Math.min(Math.max(caixa.top + caixa.height / 2, 1), window.innerHeight - 1);
        const noPonto = document.elementFromPoint(x, y);
        return {
          nome: `${ativo.tagName} "${(ativo.getAttribute('aria-label') ?? ativo.textContent ?? '').trim().slice(0, 30)}"`,
          dentroDoEixoX: caixa.left >= -1 && caixa.right <= window.innerWidth + 1,
          temIndicador: (estilo.outlineStyle !== 'none' && estilo.outlineWidth !== '0px') || estilo.boxShadow !== 'none',
          alcancavel: Boolean(noPonto) && (noPonto === ativo || ativo.contains(noPonto) || noPonto.contains(ativo))
        };
      });
      if (!passo) break;
      if (!passo.dentroDoEixoX) problemas.push(`Tab ${volta}: ${passo.nome} fora do eixo horizontal`);
      if (!passo.temIndicador) problemas.push(`Tab ${volta}: ${passo.nome} sem indicador de foco`);
      if (!passo.alcancavel) problemas.push(`Tab ${volta}: ${passo.nome} coberto por outro elemento`);
    }

    expect(problemas, `controles inutilizaveis a 320 CSS px:\n${problemas.join('\n')}`).toEqual([]);
  });
});
