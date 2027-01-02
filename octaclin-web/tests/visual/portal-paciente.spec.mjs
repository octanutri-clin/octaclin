import { expect, test } from '@playwright/test';

const portalPaciente = {
  paciente: {
    id: 'paciente-1',
    nome: 'Ana Paula',
    statusAdesao: 'aderente',
    ultimoCheckinEm: '2026-07-20T12:00:00.000Z'
  },
  perfil: {
    contato: 'ana@example.com',
    email: 'ana@example.com',
    whatsapp: '5511999999999',
    preferenciasContato: { email: true, whatsapp: true },
    dataNascimento: '1990-04-15',
    profissionalResponsavelId: 'profissional-1',
    ultimoCheckinEm: '2026-07-20T12:00:00.000Z'
  },
  resumo: {
    consultasProximas: 1,
    formulariosPendentes: 1,
    formulariosRespondidos: 1,
    mensagensRecentes: 1,
    tarefasPendentes: 1,
    materiaisDisponiveis: 1,
    checkinsRecentes: 1,
    notificacoesPendentes: 1,
    notificacoesHistorico: 2
  },
  evolucaoPeso: [
    { data: '2026-05-10', pesoKg: 82.4 },
    { data: '2026-06-14', pesoKg: 80.1 },
    { data: '2026-07-19', pesoKg: 78.6 }
  ],
  progresso: {
    metricas: [{
      id: 'imc', rotulo: 'IMC', unidade: 'kg/m²',
      pontos: [
        { data: '2026-06-14', valor: 25.2, origem: 'Avaliação antropométrica' },
        { data: '2026-07-19', valor: 24.8, origem: 'Avaliação antropométrica' }
      ]
    }],
    marcos: [{ titulo: 'Registrar água diariamente', status: 'em_andamento', criadoEm: '2026-07-22T12:00:00.000Z' }]
  },
  consultasProximas: [
    {
      id: 'consulta-1',
      titulo: 'Consulta nutricional',
      inicioEm: '2026-08-10T13:00:00.000Z',
      fimEm: '2026-08-10T13:50:00.000Z',
      status: 'agendada',
      local: 'Online',
      googleEventHtmlLink: 'https://calendar.google.com/event'
    }
  ],
  formulariosPendentes: [
    {
      envioId: 'envio-1',
      questionarioId: 'questionario-1',
      titulo: 'Check-in semanal',
      status: 'enviado',
      expiraEm: '2026-08-12T12:00:00.000Z',
      linkFormulario: 'https://app.octaclin.test/formularios/token'
    }
  ],
  formulariosRespondidos: [
    {
      respostaId: '00000000-0000-0000-0000-000000000001',
      envioId: 'envio-2',
      questionarioId: 'questionario-2',
      titulo: 'Recordatorio alimentar',
      status: 'respondido',
      respondidoEm: '2026-07-19T12:05:00.000Z',
      finalizadoEm: '2026-07-19T12:05:00.000Z',
      scoreFinal: '87.40'
    }
  ],
  mensagensRecentes: [
    {
      id: 'mensagem-1',
      titulo: 'Consulta agendada',
      texto: 'Sua consulta foi agendada.',
      status: 'enviado',
      criadoEm: '2026-07-20T14:00:00.000Z',
      enviadoEm: '2026-07-20T14:01:00.000Z'
    }
  ],
  notificacoesPaciente: [
    {
      id: 'mensagem-pendente-1',
      canal: 'whatsapp',
      titulo: 'Lembrete de consulta',
      texto: 'Sua consulta será amanha.',
      status: 'pendente',
      evento: 'agenda.consulta.lembrete',
      criadoEm: '2026-07-21T14:00:00.000Z',
      agendadoPara: '2026-08-09T13:00:00.000Z'
    },
    {
      id: 'mensagem-1',
      canal: 'email',
      titulo: 'Consulta agendada',
      texto: 'Sua consulta foi agendada.',
      status: 'enviado',
      evento: 'agenda.consulta.agendada',
      criadoEm: '2026-07-20T14:00:00.000Z',
      enviadoEm: '2026-07-20T14:01:00.000Z'
    }
  ],
  tarefasAcompanhamento: [
    {
      id: 'tarefa-1',
      titulo: 'Registrar agua diariamente',
      descricao: 'Meta de 2 litros por dia.',
      categoria: 'meta',
      prioridade: 'alta',
      status: 'pendente',
      vencimentoEm: '2026-08-05T12:00:00.000Z',
      criadoEm: '2026-07-22T12:00:00.000Z',
      atualizadoEm: '2026-07-22T12:00:00.000Z'
    }
  ],
  materiaisDisponiveis: [
    {
      id: 'envio-material-1',
      materialId: 'material-1',
      titulo: 'Guia de hidratação',
      tipo: 'link',
      categoria: 'Habitos',
      resumo: 'Orientacoes para hidratar melhor.',
      url: 'https://materiais.octaclin.test/hidratacao',
      observacao: 'Ler antes da proxima consulta.',
      status: 'enviado',
      enviadoEm: '2026-07-22T13:00:00.000Z',
      criadoEm: '2026-07-22T13:00:00.000Z',
      atualizadoEm: '2026-07-22T13:00:00.000Z'
    }
  ],
  diariosRecentes: [
    {
      id: 'diario-1',
      pacienteId: 'paciente-1',
      tipo: 'humor',
      humor: 'bem',
      adesaoPlano: 80,
      sintomas: 'Sono leve',
      observacoes: 'Consegui seguir o plano no almoco.',
      registradoEm: '2026-07-23T10:00:00.000Z'
    }
  ],
  lgpd: {
    versaoAtual: '2026-07',
    ultimoAceiteEm: '2026-07-10T10:00:00.000Z',
    documentosLegais: [
      {
        tipo: 'termos_uso',
        titulo: 'Termos de uso',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Regras de acesso e uso adequado do OctaClin.',
        obrigatorio: true,
        aceito: true,
        aceitoEm: '2026-07-10T10:00:00.000Z'
      },
      {
        tipo: 'politica_privacidade',
        titulo: 'Política de privacidade',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Como seus dados pessoais e de saude sao tratados.',
        obrigatorio: true,
        aceito: false
      },
      {
        tipo: 'consentimento_lgpd',
        titulo: 'Consentimento LGPD',
        versao: '2026-07',
        perfil: 'paciente',
        resumo: 'Autorizacao para tratamento de dados no acompanhamento clinico.',
        obrigatorio: true,
        aceito: true,
        aceitoEm: '2026-07-10T10:00:00.000Z'
      }
    ],
    consentimentos: [
      {
        id: 'consentimento-1',
        tipo: 'primeiro_acesso_paciente',
        versao: '2026-07',
        aceitoEm: '2026-07-10T10:00:00.000Z',
        metadados: { origem: 'primeiro_acesso' }
      }
    ],
    solicitacoes: [
      {
        protocolo: 'LGPD-123',
        pacienteId: 'paciente-1',
        tipo: 'retificacao',
        status: 'em_tratamento',
        detalhes: 'Atualizar telefone cadastrado.',
        abertoEm: '2026-07-22T10:00:00.000Z',
        atualizadoEm: '2026-07-22T12:00:00.000Z',
        ultimaTratativa: 'Validando cadastro.',
        ultimaResposta: 'Atualizacao da solicitacao LGPD LGPD-123'
      }
    ]
  }
};

async function prepararPortal(page) {
  let registrouCheckin = false;
  let carregamentos = 0;
  let mensagemPortalEnviada = false;

  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Patient', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/portal'), domain: 'localhost', path: '/' }
  ]);

  await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
    carregamentos += 1;
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(portalPaciente) });
  });
  await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares', (route) => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [], total: 0, pagina: 1, limite: 10 })
  }));
  await page.route((url) => url.pathname.startsWith('/api/portal/paciente/planos-alimentares/'), (route) => route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Plano indisponível.' }) }));
  await page.route((url) => url.pathname === '/api/portal/paciente/conversa', async (route) => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: 'null' });
  });
  await page.route((url) => url.pathname === '/api/portal/paciente/conversa/mensagens', async (route) => {
    const payload = route.request().postDataJSON();
    mensagemPortalEnviada = payload.texto === 'Preciso tirar uma dúvida sobre meu plano.';
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'conversa-1',
        status: 'aguardando_clinica',
        ultimaMensagemEm: '2026-09-30T15:00:00.000Z',
        prazoRespostaEm: '2026-10-01T15:00:00.000Z',
        atrasada: false,
        mensagens: [{
          id: 'mensagem-portal-1',
          autor: 'paciente',
          texto: payload.texto,
          criadoEm: '2026-09-30T15:00:00.000Z'
        }]
      })
    });
  });
  await page.route('**/api/portal/paciente/formularios-respondidos/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        respostaId: '00000000-0000-0000-0000-000000000001',
        envioId: 'envio-2',
        questionarioId: 'questionario-2',
        titulo: 'Recordatorio alimentar',
        descricao: 'Resumo da resposta',
        scoreFinal: '87.40',
        finalizadoEm: '2026-07-19T12:05:00.000Z',
        respostas: [
          {
            perguntaId: 'pergunta-1',
            enunciado: 'Como foi sua adesao ao plano alimentar?',
            tipo: 'texto_longo',
            obrigatoria: true,
            ordem: 1,
            valor: 'Mantive boa adesão durante a semana.'
          }
        ]
      })
    });
  });
  await page.route((url) => url.pathname === '/api/portal/paciente/lgpd/exportacao', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        formato: 'octaclin.lgpd.exportacao_paciente.v1',
        geradoEm: '2026-07-22T12:00:00.000Z',
        titular: { pacienteId: 'paciente-1', nome: 'Ana Paula', email: 'ana@example.com' },
        escopo: {
          origem: 'portal_paciente',
          categorias: ['perfil', 'consultas', 'formularios', 'comunicacoes', 'acompanhamento', 'lgpd'],
          observacoes: ['Exportacao gerada a partir dos dados vinculados ao usuario autenticado.']
        },
        pacote: {
          perfil: { paciente: portalPaciente.paciente, perfil: portalPaciente.perfil },
          consultas: portalPaciente.consultasProximas,
          formularios: { pendentes: portalPaciente.formulariosPendentes, respondidos: [] },
          comunicacoes: { mensagens: portalPaciente.mensagensRecentes, notificacoes: portalPaciente.notificacoesPaciente },
          acompanhamento: {
            tarefas: portalPaciente.tarefasAcompanhamento,
            materiais: portalPaciente.materiaisDisponiveis,
            diarios: portalPaciente.diariosRecentes
          },
          lgpd: portalPaciente.lgpd
        },
        integridade: {
          algoritmo: 'sha256',
          hash: '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
        },
        dados: portalPaciente
      })
    });
  });
  await page.route((url) => url.pathname === '/api/portal/paciente/lgpd/solicitacoes', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        protocolo: 'LGPD-123',
        pacienteId: 'paciente-1',
        tipo: 'retificacao',
        status: 'recebida',
        criadoEm: '2026-07-22T12:10:00.000Z'
      })
    });
  });

  await page.route((url) => url.pathname === '/api/portal/paciente/checkins', async (route) => {
    const payload = route.request().postDataJSON();
    registrouCheckin =
      payload.humor === 'muito_bem' &&
      payload.adesaoPlano === 90 &&
      payload.sintomas === 'Sem sintomas relevantes.' &&
      payload.observacoes === 'Mantive o plano no cafe da manha.';
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'diario-2',
        pacienteId: 'paciente-1',
        tipo: 'humor',
        humor: 'muito_bem',
        adesaoPlano: 90,
        sintomas: 'Sem sintomas relevantes.',
        observacoes: 'Mantive o plano no cafe da manha.',
        registradoEm: '2026-07-23T12:00:00.000Z'
      })
    });
  });

  return {
    carregamentos: () => carregamentos,
    registrouCheckin: () => registrouCheckin,
    mensagemPortalEnviada: () => mensagemPortalEnviada
  };
}

async function prepararSessaoPaciente(page) {
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Patient', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/portal'), domain: 'localhost', path: '/' }
  ]);
}

async function assertSemOverflowHorizontal(page) {
  const medidas = await page.evaluate(() => ({
    larguraDocumento: document.documentElement.scrollWidth,
    larguraViewport: document.documentElement.clientWidth
  }));

  expect(medidas.larguraDocumento).toBeLessThanOrEqual(medidas.larguraViewport + 1);
}

test.describe('portal do paciente', () => {
  test('aplica preferências do plano e imprime todas as substituições liberadas', async ({ page }) => {
    await prepararPortal(page);
    const payload = {
      ...portalPaciente,
      planoAlimentar: {
        id: 'plano-pa05', titulo: 'Plano com preferências', numeroVersao: 3,
        publicadoEm: '2026-10-10T12:00:00.000Z', apresentacaoEstado: 'configurada',
        preferenciasApresentacao: {
          horario: false, macros: false, medidasCaseiras: false, orientacoes: false,
          substituicoesExpandidas: false, modoCompacto: true
        },
        refeicoes: [{ id: 'refeicao-pa05', nome: 'Lanche sintético', horarioLocal: '15:30', orientacoes: 'Orientação escondida', itens: [{
          id: 'item-pa05', descricao: 'Alimento principal', quantidade: 2, unidade: 'unidades', porcaoGramas: 75,
          substituicoesVisiveisInicialmente: 1, substituicoes: [
            { id: 'alt-1', descricao: 'Alternativa aprovada 1', quantidade: 1, unidade: 'unidade', porcaoGramas: 75, preferida: false },
            { id: 'alt-2', descricao: 'Alternativa aprovada 2', quantidade: 1, unidade: 'unidade', porcaoGramas: 80, preferida: true }
          ]
        }]}]
      }
    };
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    });
    await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ id: payload.planoAlimentar.id, titulo: payload.planoAlimentar.titulo, numeroVersao: payload.planoAlimentar.numeroVersao, publicadoEm: payload.planoAlimentar.publicadoEm }], total: 1, pagina: 1, limite: 10 }) }));
    await page.route((url) => url.pathname === `/api/portal/paciente/planos-alimentares/${payload.planoAlimentar.id}`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload.planoAlimentar) }));
    await page.addInitScript(() => { window.__pa05Impressao = 0; window.print = () => { window.__pa05Impressao += 1; }; });

    await page.goto('/portal/plano');
    await expect(page.getByRole('heading', { name: 'Plano com preferências' })).toBeVisible();
    await expect(page.getByText('Alimento principal', { exact: true })).toBeVisible();
    await expect(page.getByRole('list', { name: 'Itens de Lanche sintético' }).getByText('75 g', { exact: true })).toBeVisible();
    await expect(page.getByText('2 unidades')).toHaveCount(0);
    await expect(page.getByText('15:30')).toHaveCount(0);
    await expect(page.getByText('Orientação escondida')).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Metas do plano' })).toHaveCount(0);
    await expect(page.getByRole('radio', { name: /Alternativa aprovada/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver substituições (2)' }).click();
    await expect(page.getByRole('radio', { name: /Alternativa aprovada 1/ })).toBeVisible();
    await expect(page.getByRole('radio', { name: /Alternativa aprovada 2/ })).toHaveCount(0);
    await page.getByRole('button', { name: 'Ver mais 1 opção' }).click();
    await expect(page.getByRole('radio', { name: /Alternativa aprovada 2/ })).toBeVisible();

    await page.getByRole('button', { name: 'Imprimir ou salvar PDF' }).click();
    await expect.poll(() => page.evaluate(() => window.__pa05Impressao)).toBe(1);
    await page.emulateMedia({ media: 'print' });
    const folha = page.locator('.folha-documento');
    await expect(folha.getByText(/Alternativa aprovada 1 — 75 g/)).toBeVisible();
    await expect(folha.getByText(/Alternativa aprovada 2 — 80 g/)).toBeVisible();
  });

  for (const substituicoesExpandidas of [false, true]) {
    test(`PA05 preserva escolha atual e limite com substituições inicialmente ${substituicoesExpandidas ? 'abertas' : 'recolhidas'}`, async ({ page }) => {
      await prepararPortal(page);
      const payload = {
        ...portalPaciente,
        planoAlimentar: {
          id: 'plano-pa05-escolha', titulo: 'Plano sintético com escolha', numeroVersao: 1,
          publicadoEm: '2026-10-10T12:00:00.000Z', apresentacaoEstado: 'configurada',
          preferenciasApresentacao: { horario: true, macros: true, medidasCaseiras: true, orientacoes: true, substituicoesExpandidas, modoCompacto: false },
          refeicoes: [{ id: 'refeicao-pa05-escolha', nome: 'Lanche', itens: [{
            id: 'item-pa05-escolha', descricao: 'Principal sintético', quantidade: 1, unidade: 'porção', porcaoGramas: 100,
            substituicoesVisiveisInicialmente: 1, escolhaAtualSubstituicaoId: 'alt-escolhida',
            substituicoes: [
              { id: 'alt-primeira', descricao: 'Alternativa inicial', quantidade: 1, unidade: 'porção', porcaoGramas: 90, preferida: false },
              { id: 'alt-demais', descricao: 'Alternativa adicional', quantidade: 1, unidade: 'porção', porcaoGramas: 95, preferida: false },
              { id: 'alt-escolhida', descricao: 'Alternativa escolhida', quantidade: 1, unidade: 'porção', porcaoGramas: 80, preferida: false }
            ]
          }]}]
        }
      };
      await page.route((url) => url.pathname === '/api/portal/paciente', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) }));
      await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ id: payload.planoAlimentar.id, titulo: payload.planoAlimentar.titulo, numeroVersao: payload.planoAlimentar.numeroVersao, publicadoEm: payload.planoAlimentar.publicadoEm }], total: 1, pagina: 1, limite: 10 }) }));
      await page.route((url) => url.pathname === `/api/portal/paciente/planos-alimentares/${payload.planoAlimentar.id}`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload.planoAlimentar) }));
      await page.goto('/portal/plano');
      const escolhida = page.getByRole('radio', { name: /Alternativa escolhida/ });
      await expect(escolhida).toBeVisible();
      await expect(escolhida).toHaveAttribute('aria-checked', 'true');
      await expect(page.getByRole('radio', { name: /Principal sintético/ })).toBeVisible();
      await expect(page.getByRole('radio', { name: /Alternativa adicional/ })).toHaveCount(0);
      if (!substituicoesExpandidas) await page.getByRole('button', { name: /Ver substituições/ }).click();
      await expect(page.getByRole('radio', { name: /Alternativa inicial/ })).toBeVisible();
      await expect(page.getByRole('radio', { name: /Alternativa adicional/ })).toHaveCount(0);
      await page.getByRole('button', { name: 'Ver mais 1 opção' }).click();
      await expect(page.getByRole('radio', { name: /Alternativa adicional/ })).toBeVisible();
      await expect(escolhida).toHaveAttribute('aria-checked', 'true');
    });
  }

  // Etapa A UX paciente 2026-12-07 (PUX-01/PUX-02): falha de rede ao registrar a troca não afirma que nada
  // foi registrado nem mostra o texto técnico do navegador.
  test('PA05 troca sem resposta por falha de rede diz que o resultado não foi confirmado', async ({ page }) => {
    await prepararPortal(page);
    const payload = {
      ...portalPaciente,
      planoAlimentar: {
        id: 'plano-pa05-rede', titulo: 'Plano sintético de troca', numeroVersao: 1,
        publicadoEm: '2026-10-10T12:00:00.000Z', apresentacaoEstado: 'configurada',
        preferenciasApresentacao: { horario: true, macros: true, medidasCaseiras: true, orientacoes: true, substituicoesExpandidas: true, modoCompacto: false },
        refeicoes: [{ id: 'refeicao-pa05-rede', nome: 'Lanche', itens: [{
          id: 'item-pa05-rede', descricao: 'Principal sintético', quantidade: 1, unidade: 'porção', porcaoGramas: 100,
          substituicoesVisiveisInicialmente: 2,
          substituicoes: [{ id: 'alt-rede', descricao: 'Alternativa sintética', quantidade: 1, unidade: 'porção', porcaoGramas: 90, preferida: false }]
        }]}]
      }
    };
    await page.route((url) => url.pathname === '/api/portal/paciente', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) }));
    await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ id: payload.planoAlimentar.id, titulo: payload.planoAlimentar.titulo, numeroVersao: payload.planoAlimentar.numeroVersao, publicadoEm: payload.planoAlimentar.publicadoEm }], total: 1, pagina: 1, limite: 10 }) }));
    await page.route((url) => url.pathname === `/api/portal/paciente/planos-alimentares/${payload.planoAlimentar.id}`, (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload.planoAlimentar) }));
    await page.route((url) => url.pathname === '/api/portal/paciente/plano-alimentar/itens/item-pa05-rede/escolha', (route) => route.abort('internetdisconnected'));
    await page.goto('/portal/plano');
    await page.getByRole('radio', { name: /Alternativa sintética/ }).click();
    await page.getByRole('button', { name: 'Confirmar troca' }).click();
    const aviso = page.getByRole('status').filter({ hasText: 'Não conseguimos confirmar se sua troca foi registrada.' });
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText('Quando a internet voltar, toque em “Atualizar plano”');
    await expect(aviso).toContainText('Se não aparecer, escolha de novo.');
    await expect(page.getByText(/não foi registrada|Failed to fetch|NetworkError|Load failed/)).toHaveCount(0);
  });

  test('paciente inicia conversa segura e recebe confirmação de fila da clínica', async ({ page }) => {
    const portal = await prepararPortal(page);
    await page.goto('/portal/mensagens');

    await page.getByLabel('Nova mensagem').fill('Preciso tirar uma dúvida sobre meu plano.');
    await page.getByRole('button', { name: 'Enviar mensagem' }).click();

    await expect(page.getByText('Mensagem enviada à equipe da clínica.')).toBeVisible();
    await expect(page.getByText('Sua mensagem está aguardando a resposta da clínica.')).toBeVisible();
    await expect(page.getByText('Preciso tirar uma dúvida sobre meu plano.')).toBeVisible();
    expect(portal.mensagemPortalEnviada()).toBe(true);
  });

  test('avisos mostram o canal, sem o código interno do evento', async ({ page }) => {
    await prepararPortal(page);
    await page.goto('/portal/mensagens');

    const avisos = page.locator('#notificacoes');
    await expect(avisos.getByText('Lembrete de consulta').first()).toBeVisible();
    await expect(avisos.getByText('WhatsApp', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/agenda\.consulta/)).toHaveCount(0);
  });

  test('aviso de plano publicado abre a seção do plano alimentar', async ({ page }) => {
    await prepararPortal(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...portalPaciente,
          planoAlimentar: {
            id: 'plano-1', titulo: 'Plano vigente', numeroVersao: 1,
            publicadoEm: '2026-09-28T12:00:00.000Z', refeicoes: []
          },
          notificacoesPaciente: [{
            id: 'aviso-plano-1',
            canal: 'portal',
            titulo: 'Seu plano alimentar está disponível',
            texto: 'Um novo plano alimentar está disponível no portal. Acesse a seção Plano alimentar para consultá-lo.',
            status: 'enviado',
            evento: 'plano_publicado_portal',
            criadoEm: '2026-09-28T12:00:00.000Z'
          }]
        })
      });
    });
    await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ itens: [{ id: 'plano-1', titulo: 'Plano vigente', numeroVersao: 1, publicadoEm: '2026-09-28T12:00:00.000Z' }], total: 1, pagina: 1, limite: 10 }) }));
    await page.route((url) => url.pathname === '/api/portal/paciente/planos-alimentares/plano-1', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'plano-1', titulo: 'Plano vigente', numeroVersao: 1, publicadoEm: '2026-09-28T12:00:00.000Z', refeicoes: [] }) }));

    await page.goto('/portal/mensagens');
    const aviso = page.getByRole('article').filter({ hasText: 'Seu plano alimentar está disponível' });
    await expect(aviso.getByRole('link', { name: 'Consultar plano alimentar' })).toBeVisible();
    await aviso.getByRole('link', { name: 'Consultar plano alimentar' }).click();
    await expect(page).toHaveURL(/\/portal\/plano$/);
    await expect(page.getByRole('heading', { name: 'Plano vigente' })).toBeVisible();
  });

  test('aviso de material não visualizado leva de volta ao portal do paciente', async ({ page }) => {
    await prepararPortal(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ...portalPaciente,
          notificacoesPaciente: [{
            id: 'aviso-material-1',
            canal: 'portal',
            titulo: 'Material disponível no portal',
            texto: 'Um material educativo enviado pela equipe continua disponível no portal.',
            status: 'enviado',
            evento: 'material_nao_visualizado_portal',
            criadoEm: '2026-09-28T12:00:00.000Z'
          }]
        })
      });
    });

    await page.goto('/portal/mensagens');
    const aviso = page.getByRole('article').filter({ hasText: 'Material disponível no portal' });
    await expect(aviso.getByRole('link', { name: 'Acessar materiais no portal' })).toBeVisible();
    await aviso.getByRole('link', { name: 'Acessar materiais no portal' }).click();
    await expect(page).toHaveURL(/\/portal$/);
    await expect(page.getByRole('heading', { name: 'Portal do paciente' })).toBeVisible();
  });

  test('mantem a pagina inicial focada nas tres prioridades e sem scores clinicos', async ({ page }) => {
    const portal = await prepararPortal(page);
    await page.goto('/portal');

    await expect(page.getByRole('heading', { name: 'Portal do paciente' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Seu acompanhamento hoje' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Próxima ação' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Próxima consulta' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Plano em andamento' })).toBeVisible();
    await expect(page.getByText('1 tarefas e 1 materiais')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Ver plano' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Registro de hábitos' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Meu perfil' })).toHaveCount(0);
    await expect(page.getByText(/score\s+87[,.]40/i)).toHaveCount(0);
    expect(portal.carregamentos()).toBe(1);
    await assertSemOverflowHorizontal(page);
  });

  test('prioriza tarefa com vencimento mais proximo do que o formulario pendente', async ({ page }) => {
    await prepararSessaoPaciente(page);
    const payload = {
      ...portalPaciente,
      formulariosPendentes: [
        { ...portalPaciente.formulariosPendentes[0], expiraEm: '2026-12-01T12:00:00.000Z' }
      ],
      tarefasAcompanhamento: [
        { ...portalPaciente.tarefasAcompanhamento[0], titulo: 'Enviar exames de sangue', vencimentoEm: '2026-09-15T12:00:00.000Z', status: 'pendente' }
      ]
    };
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    });

    await page.goto('/portal');

    const cartaoProximaAcao = page.getByRole('heading', { name: 'Próxima ação' }).locator('..').locator('..');
    await expect(cartaoProximaAcao.getByText('Enviar exames de sangue')).toBeVisible();
    await expect(cartaoProximaAcao.getByRole('link', { name: 'Ver no plano' })).toBeVisible();
    await expect(cartaoProximaAcao.getByText('Check-in semanal')).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('paciente conclui uma tarefa do plano apos confirmar, e orientacao nao pode ser concluida', async ({ page }) => {
    let chamouConcluir = false;
    const payload = {
      ...portalPaciente,
      tarefasAcompanhamento: [
        { ...portalPaciente.tarefasAcompanhamento[0] },
        {
          id: 'tarefa-2',
          titulo: 'Ler material sobre hidratação',
          categoria: 'orientacao',
          prioridade: 'media',
          status: 'pendente',
          criadoEm: '2026-07-22T12:00:00.000Z',
          atualizadoEm: '2026-07-22T12:00:00.000Z'
        }
      ]
    };
    await prepararSessaoPaciente(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(payload) });
    });
    await page.route((url) => url.pathname === '/api/portal/paciente/tarefas/tarefa-1/concluir', async (route) => {
      chamouConcluir = true;
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...payload.tarefasAcompanhamento[0], status: 'concluida', concluidoEm: '2026-08-01T12:00:00.000Z' })
      });
    });

    await page.goto('/portal/plano');

    const cartaoTarefaMeta = page.locator('article', { hasText: 'Registrar agua diariamente' });
    const cartaoTarefaOrientacao = page.locator('article', { hasText: 'Ler material sobre hidratação' });
    const botaoConcluirMeta = cartaoTarefaMeta.getByRole('button', { name: 'Marcar como concluída' });
    // Espera o conteudo real carregar antes de checar ausencia: um `toHaveCount(0)`
    // checado cedo demais passa de forma vazia com a pagina ainda em carregamento.
    await expect(botaoConcluirMeta).toBeVisible();
    await expect(cartaoTarefaOrientacao.getByRole('button', { name: 'Marcar como concluída' })).toHaveCount(0);

    await botaoConcluirMeta.click();
    const dialogo = page.getByRole('alertdialog', { name: 'Concluir tarefa' });
    await expect(dialogo).toBeVisible();
    expect(chamouConcluir).toBe(false);

    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
    expect(chamouConcluir).toBe(false);

    await cartaoTarefaMeta.getByRole('button', { name: 'Marcar como concluída' }).click();
    await page.getByRole('alertdialog', { name: 'Concluir tarefa' }).getByRole('button', { name: 'Concluir tarefa' }).click();

    await expect.poll(() => chamouConcluir).toBe(true);
    await expect(page.getByText('Tarefa concluída.')).toBeVisible();
    await expect(cartaoTarefaMeta).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('paciente marca material educativo como lido', async ({ page }) => {
    let chamouVisualizacao = false;
    await prepararSessaoPaciente(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(portalPaciente) });
    });
    await page.route(
      (url) => url.pathname === '/api/portal/paciente/materiais/envio-material-1/visualizacao',
      async (route) => {
        chamouVisualizacao = true;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ...portalPaciente.materiaisDisponiveis[0],
            status: 'visualizado',
            visualizadoEm: '2026-08-01T12:00:00.000Z'
          })
        });
      }
    );

    await page.goto('/portal/plano');

    const cartaoMaterial = page.locator('article', { hasText: 'Guia de hidratação' });
    const botaoMarcarLido = cartaoMaterial.getByRole('button', { name: 'Marcar como lido' });
    await expect(botaoMarcarLido).toBeVisible();

    await botaoMarcarLido.click();

    await expect.poll(() => chamouVisualizacao).toBe(true);
    await expect(cartaoMaterial.getByText(/Lido em/)).toBeVisible();
    await expect(botaoMarcarLido).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('mostra a curva de peso sem numero clinico derivado junto', async ({ page }) => {
    await prepararPortal(page);
    await page.goto('/portal/checkins');

    await expect(page.getByRole('heading', { name: 'Sua evolução de peso' })).toBeVisible();
    // Rotulo direto do ultimo ponto.
    const curva = page.getByRole('img', { name: /Evolução de Peso em kg/ });
    await expect(curva).toBeVisible();

    // A alternativa textual e obrigatoria: o grafico nao pode ser o unico caminho.
    await page.locator('figure').filter({ has: page.getByRole('img', { name: /Evolução de Peso em kg/ }) })
      .getByText('Ver valores em tabela').click();
    await expect(page.getByRole('cell', { name: '82,4' })).toBeVisible();
    await expect(page.getByRole('cell', { name: '78,6' })).toBeVisible();

    // Regra da Fase 161: peso e do paciente, leitura clinica derivada nao.
    for (const proibido of ['Eutrofia', 'Sobrepeso', 'Risco']) {
      await expect(page.getByText(proibido, { exact: false })).toHaveCount(0);
    }
    await assertSemOverflowHorizontal(page);
  });

  test('mostra apenas metricas e metas compartilhadas no progresso', async ({ page }) => {
    await prepararPortal(page);
    await page.goto('/portal/checkins');

    await expect(page.getByRole('heading', { name: 'Seu progresso compartilhado' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Metas destacadas' })).toBeVisible();
    await expect(page.getByText('Registrar água diariamente')).toBeVisible();
    const marco = page.getByRole('listitem').filter({ hasText: 'Registrar água diariamente' });
    await expect(marco.getByText(/Em andamento/)).toBeVisible();
    await expect(marco.getByText(/Meta definida pela equipe/)).toBeVisible();
    await expect(page.getByText('Avaliação antropométrica')).toBeVisible();
    for (const proibido of ['detalhe interno', 'Eutrofia', 'fórmula aplicada']) {
      await expect(page.getByText(proibido, { exact: false })).toHaveCount(0);
    }
    await assertSemOverflowHorizontal(page);
  });

  test('explicita quando nenhuma metrica ou meta foi compartilhada', async ({ page }) => {
    await prepararPortal(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ...portalPaciente, progresso: { metricas: [], marcos: [] } })
      });
    });
    await page.goto('/portal/checkins');

    await expect(page.getByText('Nenhuma métrica adicional foi compartilhada até agora.')).toBeVisible();
    await expect(page.getByText('Nenhuma meta foi destacada para aparecer aqui.')).toBeVisible();
  });

  test('navega por rotas reais com um unico carregamento do portal', async ({ page }, testInfo) => {
    const portal = await prepararPortal(page);
    await page.goto('/portal');

    if (testInfo.project.name === 'mobile-chromium') {
      const navegacao = page.getByRole('navigation', { name: 'Navegação mobile do portal' });
      await expect(navegacao.getByRole('link')).toHaveCount(5);
      await expect(navegacao.getByRole('link', { name: 'Mais', exact: true })).toBeVisible();
      await navegacao.getByRole('link', { name: 'Agenda', exact: true }).click();
    } else {
      await page.getByRole('navigation', { name: 'Navegação do portal' }).getByRole('link', { name: 'Agenda', exact: true }).click();
    }

    await expect(page).toHaveURL(/\/portal\/agenda$/);
    await expect(page.getByRole('heading', { name: 'Próximas consultas' })).toBeVisible();

    const navegacao = page.getByRole('navigation', {
      name: testInfo.project.name === 'mobile-chromium' ? 'Navegação mobile do portal' : 'Navegação do portal'
    });
    await navegacao.getByRole('link', { name: 'Registro de hábitos', exact: true }).click();
    await expect(page).toHaveURL(/\/portal\/checkins$/);
    await expect(page.getByRole('heading', { name: 'Registro de hábitos' })).toBeVisible();

    await page.getByLabel('Humor de hoje').selectOption('muito_bem');
    await page.getByLabel('Adesão ao plano').fill('90');
    await page.getByLabel('Sintomas ou sinais').fill('Sem sintomas relevantes.');
    await page.getByLabel('Observações do dia').fill('Mantive o plano no cafe da manha.');
    await page.getByRole('button', { name: 'Registrar hábitos' }).click();
    await expect.poll(() => portal.registrouCheckin()).toBe(true);

    await navegacao.getByRole('link', { name: 'Mais', exact: true }).click();
    await expect(page).toHaveURL(/\/portal\/mais$/);
    await expect(page.locator('#conteudo-principal').getByRole('link', { name: 'Conquistas e círculos', exact: true })).toHaveAttribute('href', '/portal/gamificacao');
    await expect(page.locator('#conteudo-principal').getByRole('link', { name: 'Privacidade', exact: true })).toHaveAttribute('href', '/portal/privacidade');
    await page.locator('#conteudo-principal').getByRole('link', { name: 'Formulários', exact: true }).click();
    await expect(page).toHaveURL(/\/portal\/formularios$/);
    await expect(page.getByRole('heading', { name: 'Formulários pendentes' })).toBeVisible();
    await page.getByRole('button', { name: 'Ver respostas' }).click();
    await expect(page.getByText('Mantive boa adesão durante a semana.')).toBeVisible();
    await expect(page.getByText(/score\s+87[,.]40/i)).toHaveCount(0);

    expect(portal.carregamentos()).toBe(1);
    await assertSemOverflowHorizontal(page);
  });

  test('mantem a jornada de privacidade na rota dedicada', async ({ page }) => {
    await prepararPortal(page);
    await page.goto('/portal/privacidade');

    await expect(page.getByRole('heading', { name: 'Privacidade' })).toBeVisible();
    await page.getByRole('button', { name: 'Baixar meus dados' }).click();
    await expect(page.getByText('Exportação LGPD completa gerada para Ana Paula. Código de conferência: 0123456789ab.')).toBeVisible();
    await page.getByLabel('Tipo de solicitação LGPD').selectOption('retificacao');
    await page.getByLabel('Detalhes da solicitação').fill('Atualizar telefone cadastrado.');
    await page.getByRole('button', { name: 'Enviar solicitação LGPD' }).click();
    await expect(page.getByText('Solicitação LGPD registrada: LGPD-123.')).toBeVisible();

    await assertSemOverflowHorizontal(page);
  });

  test('exige confirmacao explicita antes de desmarcar uma consulta', async ({ page }) => {
    let chamouDesmarcar = false;
    const portal = await prepararPortal(page);
    await page.route((url) => url.pathname === '/api/portal/paciente/consultas/consulta-1/desmarcar', async (route) => {
      chamouDesmarcar = true;
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({}) });
    });

    await page.goto('/portal/agenda');
    await page.getByRole('button', { name: 'Desmarcar', exact: true }).click();

    const dialogo = page.getByRole('alertdialog', { name: 'Desmarcar consulta' });
    await expect(dialogo).toBeVisible();
    expect(chamouDesmarcar).toBe(false);

    await dialogo.getByRole('button', { name: 'Cancelar' }).click();
    await expect(dialogo).toHaveCount(0);
    expect(chamouDesmarcar).toBe(false);

    await page.getByRole('button', { name: 'Desmarcar', exact: true }).click();
    await page.getByRole('alertdialog', { name: 'Desmarcar consulta' }).getByRole('button', { name: 'Desmarcar consulta' }).click();

    await expect.poll(() => chamouDesmarcar).toBe(true);
    await expect(page.getByText('Consulta desmarcada.')).toBeVisible();
    expect(portal.carregamentos()).toBe(2);
    await assertSemOverflowHorizontal(page);
  });

  test('exibe estado de erro acionavel quando o portal nao carrega', async ({ page }) => {
    await prepararSessaoPaciente(page);
    await page.route((url) => url.pathname === '/api/portal/paciente', async (route) => {
      await route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ mensagem: 'Serviço temporariamente indisponível.' })
      });
    });

    await page.goto('/portal');

    await expect(page.getByRole('heading', { name: 'Portal indisponível' })).toBeVisible();
    await expect(page.getByText('Serviço temporariamente indisponível.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tentar novamente' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });
});
