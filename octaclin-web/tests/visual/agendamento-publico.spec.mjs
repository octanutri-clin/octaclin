import { expect, test } from '@playwright/test';

async function assertSemOverflowHorizontal(page) {
  const medidas = await page.evaluate(() => ({
    larguraDocumento: document.documentElement.scrollWidth,
    larguraViewport: document.documentElement.clientWidth
  }));

  expect(medidas.larguraDocumento).toBeLessThanOrEqual(medidas.larguraViewport + 1);
}

async function prepararPaginaPublica(page, { conflitoNaPrimeiraConfirmacao = false } = {}) {
  let solicitacaoEnviada = null;
  let carregamentosAgenda = 0;
  let tentativasEnvio = 0;
  let conflitoRegistrado = false;

  await page.route('**/api/agendamentos-publicos/token-publico', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }
    carregamentosAgenda += 1;
    const horarioConflitanteDisponivel = !conflitoNaPrimeiraConfirmacao || !conflitoRegistrado;

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        clinica: { nome: 'Clínica Bem Estar', corPrimaria: '#0ea5e9' },
        profissional: {
          nomeExibicao: 'Dra. Carla',
          especialidade: 'Nutricao clinica'
        },
        timezone: 'America/Sao_Paulo',
        duracaoMinutos: 50,
        dias: [
          {
            data: '2026-08-03',
            rotulo: '03/08/2026',
            horarios: [
              ...(horarioConflitanteDisponivel
                ? [{ inicioEm: '2026-08-03T13:00:00.000Z', rotulo: '10:00' }]
                : []),
              { inicioEm: '2026-08-03T14:00:00.000Z', rotulo: '11:00' }
            ]
          }
        ]
      })
    });
  });

  await page.route('**/api/agendamentos-publicos/token-publico/solicitacoes', async (route) => {
    tentativasEnvio += 1;
    solicitacaoEnviada = JSON.parse(route.request().postData() ?? '{}');

    if (conflitoNaPrimeiraConfirmacao && tentativasEnvio === 1) {
      conflitoRegistrado = true;
      await route.fulfill({
        status: 409,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Horário indisponível.' })
      });
      return;
    }

    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'solicitacao-publica-1',
        status: 'pendente',
        inicioEm: '2026-08-03T13:00:00.000Z'
      })
    });
  });

  return {
    solicitacaoEnviada: () => solicitacaoEnviada,
    carregamentosAgenda: () => carregamentosAgenda
  };
}

async function prepararAgendaInterna(page) {
  let aprovouSolicitacao = false;
  let recusouSolicitacao = false;
  let rotacionouLink = false;
  let urlAtual = 'https://octaclin.local/agendar/token-publico';

  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Professional', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/agenda'), domain: 'localhost', path: '/' }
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
        expiraEm: '2026-08-01T15:00:00.000Z',
        papel: 'Professional',
        permissoes: [
          'dashboard.ler',
          'agenda.consultas.ler',
          'agenda.consultas.criar',
          'pacientes.listar',
          'questionarios.ler',
          'comunicacoes.mensagens.ler'
        ],
        destinoInicial: '/agenda'
      })
    });
  });

  await page.route('**/api/agenda/consultas', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
  });

  await page.route('**/api/pacientes**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'paciente-1',
            tenantId: 'tenant-1',
            nome: 'Ana Souza',
            contato: 'ana@exemplo.com',
            profissionalResponsavelId: 'profissional-1',
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 25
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
            conselho: 'CRN',
            registro: '12345',
            contato: 'dra.carla@octaclin.local',
            criadoEm: '2026-07-20T10:00:00.000Z',
            atualizadoEm: '2026-07-20T10:00:00.000Z'
          }
        ],
        total: 1,
        pagina: 1,
        limite: 25
      })
    });
  });

  await page.route('**/api/agenda/google/status', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ conectado: false })
    });
  });

  await page.route('**/api/agenda/agendamento-publico', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'link-publico-1',
          profissionalId: 'profissional-1',
          duracaoMinutos: 50,
          ativo: true,
          criadoEm: '2026-07-26T12:00:00.000Z',
          atualizadoEm: '2026-07-27T09:00:00.000Z',
          urlPublica: null,
          urlPublicaDisponivel: false,
          requerRotacaoConfirmada: true,
          mensagemUrlPublica:
            'URL atual indisponível nesta sessão. Por segurança, o token bruto não é persistido. Rotacione com confirmação para gerar uma nova URL pública.'
        })
      });
      return;
    }

    await route.fallback();
  });

  await page.route('**/api/agenda/agendamento-publico/rotacionar', async (route) => {
    rotacionouLink = true;
    urlAtual = 'https://octaclin.local/agendar/token-rotacionado';

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'link-publico-1',
        profissionalId: 'profissional-1',
        duracaoMinutos: 50,
        ativo: true,
        criadoEm: '2026-07-26T12:00:00.000Z',
        atualizadoEm: '2026-07-27T09:15:00.000Z',
        urlPublica: urlAtual,
        urlPublicaDisponivel: true,
        requerRotacaoConfirmada: false,
        mensagemUrlPublica: 'URL publica disponivel ate nova rotacao confirmada.'
      })
    });
  });

  await page.route('**/api/agenda/solicitacoes', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'solicitacao-1',
            status: 'pendente',
            nome: 'Ana Silva',
            email: 'ana@exemplo.com',
            whatsapp: '5511999999999',
            observacao: 'Prefiro atendimento online.',
            inicioEm: '2026-08-03T13:00:00.000Z',
            expiraEm: '2026-08-04T13:00:00.000Z'
          },
          {
            id: 'solicitacao-2',
            status: 'pendente',
            nome: 'Marcos Lima',
            email: 'marcos@exemplo.com',
            whatsapp: '',
            observacao: '',
            inicioEm: '2026-08-03T14:00:00.000Z',
            expiraEm: '2026-08-04T14:00:00.000Z'
          }
        ],
        total: 2,
        pagina: 1,
        limite: 25
      })
    });
  });

  await page.route('**/api/agenda/solicitacoes/solicitacao-1/aprovar', async (route) => {
    aprovouSolicitacao = true;
    const corpo = JSON.parse(route.request().postData() ?? '{}');
    expect(corpo).toEqual({ pacienteId: 'paciente-1' });

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'solicitacao-1',
        status: 'aprovada',
        pacienteId: 'paciente-1',
        nome: 'Ana Silva',
        email: 'ana@exemplo.com',
        whatsapp: '5511999999999',
        inicioEm: '2026-08-03T13:00:00.000Z'
      })
    });
  });

  await page.route('**/api/agenda/solicitacoes/solicitacao-2/recusar', async (route) => {
    recusouSolicitacao = true;

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'solicitacao-2',
        status: 'recusada',
        nome: 'Marcos Lima',
        inicioEm: '2026-08-03T14:00:00.000Z'
      })
    });
  });

  return {
    aprovouSolicitacao: () => aprovouSolicitacao,
    recusouSolicitacao: () => recusouSolicitacao,
    rotacionouLink: () => rotacionouLink
  };
}

test.describe('agendamento publico', () => {
  test('Fase 253 preserva os dados e atualiza horários quando a vaga é ocupada durante a confirmação', async ({ page }) => {
    const pagina = await prepararPaginaPublica(page, { conflitoNaPrimeiraConfirmacao: true });
    await page.goto('/agendar/token-publico');

    await page.getByRole('button', { name: '10:00' }).click();
    await page.getByLabel('Nome completo').fill('Ana Silva');
    await page.getByLabel('Email').fill('ana@exemplo.com');
    await page.getByRole('button', { name: 'Revisar solicitação' }).click();
    const revisao = page.getByRole('dialog', { name: 'Revise sua solicitação' });
    await revisao.getByRole('button', { name: 'Confirmar solicitação' }).click();

    await expect(revisao).toBeVisible();
    await expect(revisao.getByRole('alert')).toContainText('Horário indisponível');
    await expect.poll(() => pagina.carregamentosAgenda()).toBeGreaterThanOrEqual(2);
    await expect(page.getByLabel('Nome completo')).toHaveValue('Ana Silva');
    await expect(page.getByLabel('Email')).toHaveValue('ana@exemplo.com');
    await expect(page.getByRole('button', { name: '10:00' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '11:00' })).toBeVisible();
  });

  test('envia solicitacao sem mostrar dados de outros pacientes', async ({ page }) => {
    const pagina = await prepararPaginaPublica(page);

    await page.goto('/agendar/token-publico');

    await expect(page.getByText('Clínica Bem Estar', { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Agendar com Dra. Carla' })).toBeVisible();
    await expect(page.getByText('1. Escolha um horário')).toBeVisible();
    await expect(page.getByText('2. Informe seus dados')).toBeVisible();
    await expect(page.getByText('3. Revise e confirme')).toBeVisible();
    await expect(page.getByText('Horários em America/Sao Paulo')).toBeVisible();
    await page.getByRole('button', { name: '10:00' }).click();
    await expect(page.getByText('Fuso horário: America/Sao Paulo')).toBeVisible();
    await page.getByLabel('Nome completo').fill('Ana Silva');
    await page.getByLabel('Email').fill('ana@exemplo.com');
    await page.getByLabel('WhatsApp').fill('5511999999999');
    await page.getByLabel('Observações').fill('Prefiro atendimento online.');
    await page.getByRole('button', { name: 'Revisar solicitação' }).click();

    await expect(page.getByRole('heading', { name: 'Revise sua solicitação' })).toBeVisible();
    await expect(page.getByText('Ana Silva', { exact: true })).toBeVisible();
    expect(pagina.solicitacaoEnviada()).toBeNull();
    await page.getByRole('button', { name: 'Confirmar solicitação' }).click();

    await expect.poll(() => pagina.solicitacaoEnviada()).not.toBeNull();
    await expect(page.getByText('Solicitação enviada para análise.')).toBeVisible();
    await expect(page.getByText(/Este pedido ainda não confirma a consulta/i)).toBeVisible();
    await expect(page.getByText('pacienteId')).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('permite rotacionar o link e decidir solicitacoes pendentes na agenda', async ({ page }) => {
    const agenda = await prepararAgendaInterna(page);

    await page.goto('/agenda');

    await expect(page.getByRole('heading', { name: 'Agenda', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Link público de agendamento' })).toBeVisible();
    await expect(page.getByText(/token bruto não é persistido/i)).toBeVisible();
    await page.getByRole('button', { name: 'Rotacionar link' }).click();
    await expect(page.getByText('invalida a URL pública anterior')).toBeVisible();
    await page.getByRole('button', { name: 'Confirmar rotação' }).click();

    await expect.poll(() => agenda.rotacionouLink()).toBe(true);
    await expect(page.getByText('https://octaclin.local/agendar/token-rotacionado')).toBeVisible();

    const solicitacaoAna = page.locator('article').filter({ hasText: 'Ana Silva' });
    await expect(solicitacaoAna).toBeVisible();
    await expect(solicitacaoAna.getByLabel('Paciente para aprovar')).toHaveValue('');
    await expect(solicitacaoAna.getByRole('button', { name: 'Aprovar solicitação' })).toBeDisabled();
    await solicitacaoAna.getByLabel('Paciente para aprovar').selectOption('paciente-1');
    await expect(solicitacaoAna.getByRole('button', { name: 'Aprovar solicitação' })).toBeEnabled();
    await solicitacaoAna.getByRole('button', { name: 'Aprovar solicitação' }).click();

    await expect.poll(() => agenda.aprovouSolicitacao()).toBe(true);
    await expect(page.getByText('Solicitação aprovada e convertida em consulta.')).toBeVisible();

    const solicitacaoMarcos = page.locator('article').filter({ hasText: 'Marcos Lima' });
    await solicitacaoMarcos.getByRole('button', { name: 'Recusar solicitação' }).click();

    await expect.poll(() => agenda.recusouSolicitacao()).toBe(true);
    await expect(page.getByText('Solicitação recusada.')).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });
});

test('agenda só diz que copiou o link quando o navegador copiou', async ({ page }) => {
  await prepararAgendaInterna(page);
  await page.addInitScript(() => {
    window.copiados = [];
    window.negar = true;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (texto) => { if (window.negar) throw new Error('negado'); window.copiados.push(texto); } } });
  });
  await page.goto('/agenda');
  await page.getByRole('button', { name: 'Rotacionar link' }).click();
  await page.getByRole('button', { name: 'Confirmar rotação' }).click();
  await expect(page.getByText('https://octaclin.local/agendar/token-rotacionado')).toBeVisible();
  const copiar = page.getByRole('button', { name: 'Copiar link', exact: true }).last();
  await copiar.click();
  await expect(page.getByText('Não foi possível copiar. Selecione o endereço atual na tela e copie.')).toBeVisible();
  await expect(page.getByText('Link público copiado.')).toHaveCount(0);
  await page.evaluate(() => { window.negar = false; });
  await copiar.click();
  await expect(page.getByText('Link público copiado.')).toBeVisible();
  await expect(page.getByText(/Não foi possível copiar/)).toHaveCount(0);
  expect(await page.evaluate(() => window.copiados)).toEqual(['https://octaclin.local/agendar/token-rotacionado']);
});

test('agenda lembra a visão escolhida neste aparelho, sem guardar mais nada', async ({ page }) => {
  await prepararAgendaInterna(page);
  await page.goto('/agenda');
  const visoes = page.getByLabel('Visualização da agenda');
  await visoes.getByRole('button', { name: 'Lista', exact: true }).click();
  await expect(visoes.getByRole('button', { name: 'Lista', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(visoes.getByRole('button', { name: 'Lista', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => Object.entries(localStorage).filter(([chave]) => chave.includes('agenda')))).toEqual([['octaclin:agenda:visao', 'lista']]);
  // Valor que não é visão da agenda volta ao padrão da tela.
  await page.evaluate(() => localStorage.setItem('octaclin:agenda:visao', 'outra'));
  await page.reload();
  await expect(visoes.getByRole('button', { pressed: true })).toHaveText(/dia|semana/i);
});

test('sem horário escolhido, a revisão leva de volta aos horários e diz o motivo ali', async ({ page }) => {
  await prepararPaginaPublica(page);
  await page.goto('/agendar/token-publico');
  await page.getByLabel('Nome completo').fill('Ana Sintética');
  await page.getByLabel('Email').fill('ana@example.test');
  await page.getByRole('button', { name: 'Revisar solicitação' }).click();
  const primeiro = page.getByRole('button', { name: 'Selecionar 10:00 em 03/08/2026' });
  await expect(primeiro).toBeFocused();
  await expect(primeiro).toHaveAccessibleDescription('Selecione um horário antes de enviar a solicitação.');
  const motivo = page.getByRole('alert').filter({ hasText: 'Selecione um horário antes' });
  await expect(motivo).toBeInViewport();
  await primeiro.click();
  await expect(motivo).toHaveCount(0);
  await expect(page.getByLabel('Nome completo')).toHaveValue('Ana Sintética');
});
