import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function prepararSessaoCliente(page, opcoes = {}) {
  const statusAssinatura = opcoes.statusAssinatura ?? 'trial';
  await page.context().addCookies([
    { name: 'octaclin_access_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_refresh_token', value: 'fake', domain: 'localhost', path: '/' },
    { name: 'octaclin_papel', value: 'Client', domain: 'localhost', path: '/' },
    { name: 'octaclin_destino_inicial', value: encodeURIComponent('/cliente'), domain: 'localhost', path: '/' }
  ]);

  await page.route('**/api/auth/session', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        autenticado: true,
        apiUrl: 'http://localhost:3001',
        tenantSlug: 'clinica-carla',
        email: 'gestor@octaclin.local',
        expiraEm: '2026-07-22T15:00:00.000Z',
        papel: 'Client',
        permissoes: [
          'cliente.acessar',
          'cliente.assinatura.ler',
          'cliente.usuarios.ler',
          'cliente.usuarios.convidar',
          'cliente.usuarios.desativar',
          'cliente.usuarios.gerenciar',
          'cliente.convites.gerenciar',
          'cliente.configuracoes.gerenciar'
        ],
        destinoInicial: '/cliente'
      })
    });
  });

  await page.route('**/api/cliente/resumo', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        conta: {
          tenantId: 'tenant-1',
          nome: 'Clínica Octa Real',
          slug: 'clinica-octa-real',
          status: 'ativo',
          criadoEm: '2026-07-01T10:00:00.000Z',
          atualizadoEm: '2026-07-20T10:00:00.000Z'
        },
        assinatura: {
          plano: 'Profissional',
          planoId: 'profissional',
          status: statusAssinatura,
          origem: 'manual_admin',
          renovacaoEm: '2026-08-22T00:00:00.000Z',
          limites: {
            usuariosAdministrativos: 3,
            pacientes: 100,
            mensagensMes: 1000,
            formulariosAtivos: 20,
            armazenamentoMb: 2048
          },
          uso: {
            usuariosAdministrativos: 3,
            pacientes: 82,
            mensagensMes: 790,
            formulariosAtivos: 12,
            armazenamentoMb: 640
          },
          alertas: [
            {
              recurso: 'usuariosAdministrativos',
              uso: 3,
              limite: 3,
              percentual: 100,
              status: 'excedido'
            }
          ]
        },
        usuarios: {
          totalAtivos: 4,
          clientes: 1,
          profissionais: 2,
          pacientes: 1
        },
        acesso: {
          usuarioId: 'cliente-1',
          papel: 'Client',
          escopoDados: 'conta_cliente',
          destinoInicial: '/cliente'
        }
      })
    });
  });

  await page.route('**/api/cliente/painel-operacao**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        mes: route.request().url().includes('mes=2026-08') ? '2026-08' : '2026-09',
        timezone: 'America/Sao_Paulo',
        pacientes: { novos: 2, ativos: 5, emRisco: 1 },
        retorno: {
          pacientesElegiveis: 10,
          pacientesSemProximaConsulta: 4,
          percentualSemProximaConsulta: 40,
          pacientesComHistorico: 3,
          intervaloMedianoDias: 21
        },
        faltasPorHorario: {
          desfechos: 10,
          faltas: 5,
          taxaFalta: 50,
          faixas: [{ inicioHora: 10, fimHora: 12, desfechos: 6, faltas: 3, taxaFalta: 50 }],
          possuiFaixasSuprimidas: true
        },
        respostaFormularios: { respostasValidas: 4, medianaSegundos: 43200 },
        consultasSemProfissional: 0,
        profissionais: [{
          id: 'prof-1', nome: 'Profissional Exemplo', pacientesResponsaveis: 5,
          consultas: 2, concluidas: 1, faltas: 1, canceladas: 1, taxaConclusao: 50, taxaNoShow: 50, arquivado: true,
          minutosDisponiveis: 120, minutosOcupados: 120, ocupacaoPercentual: 100,
          consultasForaExpediente: 0
        }, {
          id: 'prof-2', nome: 'Profissional Sem Desfecho', pacientesResponsaveis: 0,
          consultas: 1, concluidas: 0, faltas: 0, canceladas: 0,
          taxaConclusao: null, taxaNoShow: null, arquivado: false,
          minutosDisponiveis: 60, minutosOcupados: 0, ocupacaoPercentual: 0,
          consultasForaExpediente: 0
        }]
      })
    });
  });

  await page.route('**/api/cliente/assinatura/interesse', async (route) => {
    const corpo = JSON.parse(route.request().postData() ?? '{}');
    expect(corpo).toEqual({
      acao: 'upgrade',
      planoDesejado: 'clinica',
      observacao: 'Solicitação feita pelo portal do cliente.'
    });
    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        tenantId: 'tenant-1',
        acao: 'upgrade',
        status: 'pendente',
        planoAtualId: 'profissional',
        planoAtual: 'Profissional',
        planoDesejado: 'clinica',
        observacao: 'Solicitação feita pelo portal do cliente.',
        solicitadoEm: '2026-07-22T10:00:00.000Z'
      })
    });
  });

  await page.route('**/api/cliente/usuarios', async (route) => {
    if (route.request().method() === 'GET') {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          itens: [
            {
              id: 'cliente-1',
              tenantId: 'tenant-1',
              email: 'gestor@octaclin.local',
              role: 'Client',
              ativo: true,
              ultimoLoginEm: '2026-07-21T10:00:00.000Z',
              criadoEm: '2026-07-01T10:00:00.000Z',
              atualizadoEm: '2026-07-21T10:00:00.000Z'
            },
            {
              id: 'colaborador-1',
              tenantId: 'tenant-1',
              email: 'agenda@octaclin.local',
              role: 'Collaborator',
              ativo: true,
              criadoEm: '2026-07-12T10:00:00.000Z',
              atualizadoEm: '2026-07-20T10:00:00.000Z'
            }
          ],
          total: 2
        })
      });
      return;
    }

    await route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'novo-1',
        tenantId: 'tenant-1',
        email: 'novo@octaclin.local',
        role: 'Collaborator',
        ativo: true,
        criadoEm: '2026-07-22T10:00:00.000Z',
        atualizadoEm: '2026-07-22T10:00:00.000Z'
      })
    });
  });

  await page.route('**/api/cliente/usuarios/colaborador-1', async (route) => {
    const corpo = JSON.parse(route.request().postData() ?? '{}');
    expect(corpo).toEqual({ role: 'Professional', nomeProfissional: 'Dra. Agenda' });
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 'colaborador-1',
        tenantId: 'tenant-1',
        email: 'agenda@octaclin.local',
        role: 'Professional',
        ativo: true,
        criadoEm: '2026-07-12T10:00:00.000Z',
        atualizadoEm: '2026-08-01T10:00:00.000Z'
      })
    });
  });

  await page.route('**/api/cliente/usuarios/convites/historico', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'token-3',
            usuarioId: 'profissional-1',
            tenantId: 'tenant-1',
            email: 'prof@octaclin.local',
            role: 'Professional',
            status: 'usado',
            expiraEm: '2026-07-31T10:00:00.000Z',
            criadoEm: '2026-07-24T09:00:00.000Z',
            usadoEm: '2026-07-24T10:00:00.000Z',
            criadoPorUsuarioId: 'cliente-1'
          },
          {
            id: 'token-2',
            usuarioId: 'colaborador-1',
            tenantId: 'tenant-1',
            email: 'agenda@octaclin.local',
            role: 'Collaborator',
            status: 'pendente',
            expiraEm: '2026-07-30T10:00:00.000Z',
            criadoEm: '2026-07-23T10:00:00.000Z',
            reenviadoPorUsuarioId: 'cliente-2'
          },
          {
            id: 'token-1',
            usuarioId: 'colaborador-1',
            tenantId: 'tenant-1',
            email: 'agenda@octaclin.local',
            role: 'Collaborator',
            status: 'revogado',
            expiraEm: '2026-07-29T10:00:00.000Z',
            criadoEm: '2026-07-22T10:00:00.000Z',
            revogadoEm: '2026-07-23T09:00:00.000Z',
            criadoPorUsuarioId: 'cliente-1',
            revogadoPorUsuarioId: 'cliente-2',
            motivoRevogacao: 'reenviado'
          }
        ],
        total: 3
      })
    });
  });

  await page.route('**/api/cliente/usuarios/convites', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        itens: [
          {
            id: 'token-1',
            usuarioId: 'colaborador-1',
            tenantId: 'tenant-1',
            email: 'agenda@octaclin.local',
            role: 'Collaborator',
            status: 'pendente',
            expiraEm: '2026-07-29T10:00:00.000Z',
            criadoEm: '2026-07-22T10:00:00.000Z',
            criadoPorUsuarioId: 'cliente-1'
          }
        ],
        total: 1
      })
    });
  });

  await page.route('**/api/cliente/configuracoes', async (route) => {
    if (route.request().method() === 'PATCH') {
      const corpo = JSON.parse(route.request().postData() ?? '{}');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tenantId: 'tenant-1',
          slug: 'clinica-octa-real',
          status: 'ativo',
          atualizadoEm: '2026-07-22T10:00:00.000Z',
          ...corpo
        })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tenantId: 'tenant-1',
        nome: 'Clínica Octa Real',
        slug: 'clinica-octa-real',
        status: 'ativo',
        timezone: 'America/Sao_Paulo',
        idioma: 'pt-BR',
        slaRespostaPacienteHoras: 24,
        canaisPadrao: {
          email: true,
          whatsapp: true,
          googleCalendar: true
        },
        marca: {
          nomeExibido: 'Clínica Octa Real',
          emailRemetente: 'contato@octaclin.com.br',
          corPrimaria: '#197d8f'
        },
        atualizadoEm: '2026-07-20T10:00:00.000Z'
      })
    });
  });

  await page.route('**/api/cliente/perfil-empresa', async (route) => {
    if (route.request().method() === 'PATCH') {
      const corpo = JSON.parse(route.request().postData() ?? '{}');
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          tenantId: 'tenant-1',
          atualizadoEm: '2026-07-22T10:00:00.000Z',
          ...corpo
        })
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        tenantId: 'tenant-1',
        tipoPessoa: 'pj',
        documento: '12.345.678/0001-90',
        nomeLegal: 'OctaClin Consultoria LTDA',
        nomeFantasia: 'OctaClin Prime',
        inscricaoEstadual: 'isento',
        inscricaoMunicipal: '123456',
        responsavel: {
          nome: 'Carla Octa',
          email: 'carla@octaclin.com.br',
          telefone: '5511999990000',
          cargo: 'Diretora'
        },
        endereco: {
          cep: '01310-100',
          logradouro: 'Avenida Paulista',
          numero: '1000',
          complemento: 'cj 101',
          bairro: 'Bela Vista',
          cidade: 'Sao Paulo',
          uf: 'SP',
          pais: 'BR'
        },
        contatos: {
          emailFinanceiro: 'financeiro@octaclin.com.br',
          telefoneFinanceiro: '5511888880000',
          whatsappAtendimento: '5511992362080',
          emailAtendimento: 'atendimento@octaclin.com.br'
        },
        fiscal: {
          prepararRecibos: true,
          observacoes: 'Emitir recibos em nome do responsavel financeiro.'
        },
        atualizadoEm: '2026-07-20T10:00:00.000Z'
      })
    });
  });
}

test('FOOD04 gestor com capacidade específica vê somente grupos compartilhados e não os administra por padrão', async ({ page }) => {
  await prepararSessaoCliente(page);
  await page.route('**/api/auth/session', async route => route.fulfill({ json: {
    autenticado: true, apiUrl: 'http://localhost:3001', tenantSlug: 'clinica-carla', email: 'gestor@example.test',
    expiraEm: '2026-10-22T12:00:00.000Z', papel: 'Client', destinoInicial: '/cliente',
    permissoes: ['cliente.acessar', 'cliente.assinatura.ler', 'grupos_substituicoes.administrar']
  } }));
  const grupoId = '10000000-0000-4000-8000-000000000091';
  let corpoConsulta;
  await page.route(url => url.pathname === '/api/planos-alimentares/grupos-substituicoes-administracao/consulta', async route => {
    corpoConsulta = route.request().postDataJSON();
    await route.fulfill({ json: { itens: [{ id: grupoId, nome: 'Grupo compartilhado sintético', categoria: 'Lanche', etiquetas: [], escopo: 'clinica', estado: 'ativo', revisao: 1, quantidadeEntradas: 1, podeEditar: false, favorito: false }], total: 1, pagina: 1, limite: 25 } });
  });
  await page.goto('/cliente', { waitUntil: 'domcontentloaded' });
  const abaGrupos = page.getByRole('tab', { name: 'Grupos alimentares' });
  await expect(abaGrupos).toBeVisible();
  await abaGrupos.click();
  const biblioteca = page.getByRole('region', { name: 'Administração de grupos compartilhados' });
  await expect(biblioteca).toBeVisible();
  await expect(biblioteca).toContainText('Grupos compartilhados da clínica');
  await expect(biblioteca.getByRole('button', { name: 'Novo grupo' })).toHaveCount(0);
  await expect(biblioteca.getByLabel('Escopo')).toHaveCount(0);
  await expect(biblioteca.getByLabel('Somente favoritos')).toHaveCount(0);
  await expect(biblioteca.getByRole('button', { name: /Grupo pessoal/ })).toHaveCount(0);
  expect(corpoConsulta).toMatchObject({ estado: 'ativo' });
  await biblioteca.getByRole('button', { name: 'Abrir' }).click();
  await expect(biblioteca.getByRole('button', { name: 'Duplicar para pessoal' })).toHaveCount(0);
  await expect(biblioteca.getByRole('button', { name: 'Compartilhar com clínica' })).toHaveCount(0);
});

test('FOOD04 gestor sem capacidade específica não recebe aba nem consulta administrativa', async ({ page }) => {
  await prepararSessaoCliente(page);
  let consultasAdministrativas = 0;
  await page.route('**/api/planos-alimentares/grupos-substituicoes-administracao/**', async route => {
    consultasAdministrativas += 1;
    await route.fulfill({ status: 403, json: { message: 'Acesso negado' } });
  });
  await page.goto('/cliente', { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('tab', { name: 'Grupos alimentares' })).toHaveCount(0);
  expect(consultasAdministrativas).toBe(0);
});

async function assertSemOverflowHorizontal(page) {
  const medidas = await page.evaluate(() => ({
    larguraDocumento: document.documentElement.scrollWidth,
    larguraViewport: document.documentElement.clientWidth
  }));

  expect(medidas.larguraDocumento).toBeLessThanOrEqual(medidas.larguraViewport + 1);
}

test.describe('portal do cliente', () => {
  test('Fase 302 permite triagem LGPD e rascunho sem decisão final ou envio', async ({ page }) => {
    await prepararSessaoCliente(page);
    let estado = 'recebida';
    let triagens = 0;
    await page.route('**/api/cliente/lgpd/solicitacoes**', async (route) => {
      const url = new URL(route.request().url());
      const metodo = route.request().method();
      const pedido = {
        protocolo: 'LGPD-EXEMPLO', tipo: 'retificacao', status: estado,
        detalhes: 'Corrigir um dado cadastral de exemplo.',
        abertoEm: '2026-10-01T10:00:00.000Z', atualizadoEm: '2026-10-01T10:00:00.000Z',
        historico: [{ tipo: 'solicitacao', status: 'recebida', criadoEm: '2026-10-01T10:00:00.000Z' }]
      };
      if (metodo === 'POST' && url.pathname.endsWith('/assumir')) {
        estado = 'em_tratamento';
        triagens += 1;
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...pedido, status: estado }) });
        return;
      }
      if (metodo === 'POST' && url.pathname.endsWith('/rascunho')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          protocolo: pedido.protocolo, status: estado,
          rascunho: 'Recebemos seu pedido. Esta resposta será revisada antes do envio.', envioAutomatico: false
        }) });
        return;
      }
      if (url.pathname.endsWith('/LGPD-EXEMPLO')) {
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(pedido) });
        return;
      }
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        itens: [{ ...pedido, possuiDetalhes: true }], pagina: 1, limite: 20, temMais: false
      }) });
    });
    await page.goto('/cliente');
    await page.getByRole('tablist', { name: 'Áreas da conta' }).getByRole('tab', { name: 'Privacidade' }).click();
    const painel = page.getByRole('tabpanel', { name: 'Privacidade' });
    await expect(painel.getByText('LGPD-EXEMPLO')).toBeVisible();
    await painel.getByRole('button', { name: 'Ver pedido' }).click();
    await expect(painel.getByText('Corrigir um dado cadastral de exemplo.')).toBeVisible();
    await expect(painel.getByText(/01\/10\/2026,? 07:00 \(horário de Brasília\)/).first()).toBeVisible();
    await expect(painel.getByText('UTC')).toHaveCount(0);
    await painel.getByRole('button', { name: 'Iniciar tratativa' }).click();
    await expect(painel.getByRole('button', { name: 'Iniciar tratativa' })).toHaveCount(0);
    expect(triagens).toBe(1);
    await painel.getByRole('button', { name: 'Preparar rascunho' }).click();
    await expect(painel.getByText('Esta mensagem não foi enviada ao paciente.')).toBeVisible();
    await expect(painel.getByRole('textbox', { name: 'Rascunho para revisão' })).toHaveValue(/Esta resposta será revisada/);
    await expect(painel.getByRole('button', { name: /concluir|indeferir|excluir|enviar/i })).toHaveCount(0);
    await assertSemOverflowHorizontal(page);
  });

  test('configura lembretes desligados por padrão sem retroagir', async ({ page }) => {
    await prepararSessaoCliente(page);
    let salvo;
    await page.route('**/api/cliente/lembretes-acompanhamento', async (route) => {
      if (route.request().method() === 'PATCH') {
        salvo = await route.request().postDataJSON();
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...salvo,
          plano: { ...salvo.plano, ativadoEm: '2026-09-30T12:00:00Z' } }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        plano: { ativo: false, intervaloDias: 7 }, tarefas: { ativo: false, antecedenciaHoras: 24 }
      }) });
    });
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Preferências' }).click();
    const secao = page.getByRole('heading', { name: 'Lembretes de acompanhamento' }).locator('..');
    await expect(secao.getByText(/Desligados por padrão/)).toBeVisible();
    await secao.getByRole('checkbox', { name: 'Enviar lembretes do plano' }).check();
    await secao.getByRole('spinbutton', { name: 'Intervalo em dias' }).fill('10');
    await secao.getByRole('button', { name: 'Salvar lembretes' }).click();
    await expect(secao.getByText(/Lembretes atualizados/)).toBeVisible();
    expect(salvo).toEqual({ plano: { ativo: true, intervaloDias: 10 },
      tarefas: { ativo: false, antecedenciaHoras: 24 } });
  });
  test('PB-27 consulta auditoria, filtra, pagina e mostra vazio sem overflow', async ({ page }) => {
    await prepararSessaoCliente(page);
    const chamadas = [];
    await page.route('**/api/cliente/auditoria**', async (route) => {
      const query = new URL(route.request().url()).searchParams;
      chamadas.push(query.toString());
      const pagina = Number(query.get('pagina') ?? 1);
      await route.fulfill({ json: { itens: pagina === 2 || query.get('acao') === 'sem.resultados' ? [] : [
        { criadoEm: '2026-09-01T12:00:00Z', usuarioId: '10000000-0000-4000-8000-000000000001', acao: 'pacientes.criar', recursoTipo: 'paciente' },
        { criadoEm: '2026-09-01T11:00:00Z', usuarioId: null, acao: 'cliente.auditoria.consultar', recursoTipo: 'auditoria' }
      ], pagina, limite: 25, temMais: pagina === 1 } });
    });
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Auditoria', exact: true }).click();
    const painel = page.getByRole('tabpanel', { name: 'Auditoria', exact: true });
    await expect(painel.getByText('pacientes.criar', { exact: true })).toBeVisible();
    await expect(painel.getByText('Sistema ou usuário indisponível')).toBeVisible();
    await expect(painel.getByRole('button', { name: 'Anterior', exact: true })).toBeDisabled();
    expect((await new AxeBuilder({ page }).include('#conta-cliente-auditoria-painel').analyze()).violations).toEqual([]);
    await assertSemOverflowHorizontal(page);
    await painel.getByRole('button', { name: 'Próxima', exact: true }).click();
    await expect(painel.getByText('Página 2')).toBeVisible();
    await expect(painel.getByText('Nenhum registro encontrado para os filtros selecionados.')).toBeVisible();
    await expect(painel.getByRole('button', { name: 'Próxima', exact: true })).toBeDisabled();
    await painel.getByLabel('Ação', { exact: true }).fill('sem.resultados');
    await painel.getByLabel('Data inicial', { exact: true }).fill('2026-09-01');
    await painel.getByLabel('Data final', { exact: true }).fill('2026-09-02');
    await painel.getByRole('button', { name: 'Filtrar', exact: true }).click();
    await expect(painel.getByText('Página 1')).toBeVisible();
    expect(chamadas.at(-1)).toContain('acao=sem.resultados');
    expect(chamadas.at(-1)).toContain('inicio=2026-09-01');
    await painel.getByRole('button', { name: 'Limpar filtros', exact: true }).click();
    await expect(painel.getByText('pacientes.criar', { exact: true })).toBeVisible();
    await expect(painel.getByLabel('Ação', { exact: true })).toHaveValue('');
  });

  test('acessos de integração só aparecem depois de lidos, para não salvar tudo desmarcado', async ({ page }) => {
    await prepararSessaoCliente(page);
    let falhar = true;
    await page.route('**/api/cliente/usuarios', (route) => route.fulfill({ json: { total: 1, itens: [{ id: 'prof-1', tenantId: 'tenant-1', email: 'profissional@exemplo.test',
      role: 'Professional', ativo: true, criadoEm: '2026-07-12T10:00:00.000Z', atualizadoEm: '2026-07-20T10:00:00.000Z' }] } }));
    await page.route('**/api/cliente/integracoes/permissoes-profissionais', (route) => falhar ? route.abort('internetdisconnected') : route.fulfill({ json: [] }));
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Equipe', exact: true }).click();
    const acessos = page.locator('#permissoes-integracoes');
    await expect(acessos.getByRole('alert')).toContainText('Falha ao carregar acessos de integração. Confira sua internet e tente novamente.');
    await expect(acessos.getByRole('checkbox')).toHaveCount(0);
    await expect(acessos.getByRole('button', { name: /salvar/i })).toHaveCount(0);
    falhar = false;
    await acessos.getByRole('button', { name: 'Tentar novamente' }).click();
    await expect(acessos.getByRole('checkbox').first()).toBeVisible();
  });

  test('PB-27 permite recuperar falha da auditoria sem mostrar erro interno', async ({ page }) => {
    await prepararSessaoCliente(page);
    let falhar = true;
    await page.route('**/api/cliente/auditoria**', async (route) => {
      await route.fulfill(falhar ? { status: 503, json: { mensagem: 'detalhe-interno-sintetico' } } : { json: { itens: [], pagina: 1, limite: 25, temMais: false } });
    });
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Auditoria', exact: true }).click();
    const painel = page.getByRole('tabpanel', { name: 'Auditoria', exact: true });
    await expect(painel.getByRole('alert')).toContainText('Não foi possível consultar a auditoria.');
    await expect(page.getByText('detalhe-interno-sintetico')).toHaveCount(0);
    falhar = false;
    await painel.getByRole('button', { name: 'Tentar novamente', exact: true }).click();
    await expect(painel.getByText('Nenhum registro encontrado para os filtros selecionados.')).toBeVisible();
  });

  test('Fase 301 mostra indicadores mensais e conclusão por profissional sem dados de paciente', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Operação' }).click();
    const painel = page.getByRole('tabpanel', { name: 'Operação' });
    await expect(painel.getByRole('heading', { name: 'Operação da clínica' })).toBeVisible();
    await expect(painel.getByText('Alta prioridade de acompanhamento')).toBeVisible();
    await expect(painel.getByRole('row', { name: /Profissional Exemplo/ })).toBeVisible();
    await expect(painel.getByRole('columnheader', { name: 'Conclusão' })).toBeVisible();
    await expect(painel.getByRole('columnheader', { name: 'Canceladas' })).toBeVisible();
    await expect(painel.getByRole('row', { name: /Profissional Exemplo/ }).getByText('(Arquivado)')).toBeVisible();
    await expect(painel.getByRole('row', { name: /Profissional Exemplo/ }).getByText('50%')).toHaveCount(2);
    await expect(painel.getByRole('row', { name: /Profissional Sem Desfecho/ }).getByText('Sem dados')).toHaveCount(2);
    await expect(painel.getByText('tenant-1')).toHaveCount(0);
    await painel.getByLabel('Mês', { exact: true }).fill('2026-08');
    await expect(painel.getByText('2026-08 (America/Sao_Paulo)')).toBeVisible();
  });

  test('Fase 306 mostra somente indicadores agregados com janelas, bases e supressão explicadas', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');
    await page.getByRole('tab', { name: 'Operação' }).click();
    const painel = page.getByRole('tabpanel', { name: 'Operação' });
    const retorno = painel.getByRole('region', { name: 'Indicadores agregados de retorno e formulários' });
    await expect(retorno.getByText('21 dias')).toBeVisible();
    await expect(retorno.getByText(/base com 3 pacientes/)).toBeVisible();
    await expect(retorno.getByText(/40% entre 10 pacientes ativos com consulta concluída nos últimos 90 dias/)).toBeVisible();
    await expect(retorno.getByText('12 h')).toBeVisible();
    await expect(painel.getByRole('heading', { name: 'Faltas por horário' })).toBeVisible();
    await expect(painel.getByRole('row', { name: /10:00–12:00/ })).toContainText('50%');
    await expect(painel.getByText(/Algumas faixas foram ocultadas/)).toBeVisible();
    await expect(painel.getByText('paciente-1')).toHaveCount(0);
    await expect(painel.getByText('tenant-1')).toHaveCount(0);
  });

  test('recarregar volta para a mesma área, e o endereço não abre o que a pessoa não pode ver', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');
    const areas = page.getByRole('tablist', { name: 'Áreas da conta' });
    await areas.getByRole('tab', { name: 'Equipe' }).click();
    await expect(page).toHaveURL(/\?area=equipe$/);
    await page.reload();
    await expect(areas.getByRole('tab', { name: 'Equipe' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#gestao-usuarios').getByRole('heading', { name: 'Gerenciar usuários' })).toBeVisible();

    for (const area of ['financeiro', 'grupos', 'inexistente']) {
      await page.goto(`/cliente?area=${area}`);
      await expect(page.getByRole('heading', { name: 'Ativação da clínica' })).toBeVisible();
      await expect(areas.getByRole('tab', { name: 'Ativação' })).toHaveAttribute('aria-selected', 'true');
    }
  });

  test('divide a conta por tarefas e nao expoe identificadores internos', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');

    const areas = page.getByRole('tablist', { name: 'Áreas da conta' });
    for (const nome of ['Ativação', 'Assinatura', 'Consumo', 'Equipe', 'Preferências', 'Marca', 'Integrações', 'Dados fiscais']) {
      await expect(areas.getByRole('tab', { name: nome })).toBeVisible();
    }

    await expect(areas.getByRole('tab', { name: 'Ativação' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByRole('heading', { name: 'Ativação da clínica' })).toBeVisible();
    await expect(page.getByText('tenant-1')).toHaveCount(0);
    await expect(page.getByText('cliente-1')).toHaveCount(0);
    await expect(page.getByText('conta_cliente')).toHaveCount(0);
    await expect(page.getByText('manual_admin')).toHaveCount(0);

    await areas.getByRole('tab', { name: 'Assinatura' }).click();
    await expect(page.locator('#assinatura').getByText('Renova em 22/08/26')).toBeVisible();

    await areas.getByRole('tab', { name: 'Consumo' }).click();
    await expect(page.locator('#assinatura').getByText('Mensagens no mês')).toBeVisible();

    await areas.getByRole('tab', { name: 'Equipe' }).click();
    await expect(page.locator('#gestao-usuarios').getByRole('heading', { name: 'Gerenciar usuários' })).toBeVisible();
    await page.getByLabel('Permissão de agenda@octaclin.local').selectOption('Professional');
    await page.getByLabel('Nome profissional de agenda@octaclin.local').fill('Dra. Agenda');
    await page.getByRole('button', { name: 'Salvar acesso de agenda@octaclin.local' }).click();
    await expect(page.getByText('Permissões do usuário atualizadas. O novo acesso vale no próximo login.')).toBeVisible();

    await areas.getByRole('tab', { name: 'Marca' }).click();
    await expect(page.getByRole('heading', { name: 'Identidade da clínica' })).toBeVisible();

    await areas.getByRole('tab', { name: 'Dados fiscais' }).click();
    await expect(page.locator('#perfil-fiscal').getByRole('heading', { name: 'Perfil fiscal' })).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('guia de ativacao leva para cada configuracao e orienta o conteudo inicial', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');

    const areas = page.getByRole('tablist', { name: 'Áreas da conta' });
    let ativacao = page.getByRole('tabpanel', { name: 'Ativação' });
    await expect(ativacao.getByRole('heading', { name: 'Ativação da clínica' })).toBeVisible();
    await expect(ativacao.getByText('Prepare o conteúdo inicial da equipe clínica')).toBeVisible();
    await expect(ativacao.getByText(/modelo de plano, catálogo de alimentos, mensagem de acompanhamento e material educativo/)).toBeVisible();
    await expect(ativacao.getByRole('article', { name: 'Equipe com acesso' }).getByText('Pendente')).toBeVisible();

    await ativacao.getByRole('button', { name: 'Completar dados da clínica' }).click();
    await expect(areas.getByRole('tab', { name: 'Preferências' })).toHaveAttribute('aria-selected', 'true');

    await areas.getByRole('tab', { name: 'Ativação' }).click();
    ativacao = page.getByRole('tabpanel', { name: 'Ativação' });
    await ativacao.getByRole('button', { name: 'Gerenciar equipe' }).click();
    await expect(areas.getByRole('tab', { name: 'Equipe' })).toHaveAttribute('aria-selected', 'true');

    await areas.getByRole('tab', { name: 'Ativação' }).click();
    ativacao = page.getByRole('tabpanel', { name: 'Ativação' });
    await ativacao.getByRole('button', { name: 'Configurar comunicações' }).click();
    await expect(areas.getByRole('tab', { name: 'Preferências' })).toHaveAttribute('aria-selected', 'true');

    await areas.getByRole('tab', { name: 'Ativação' }).click();
    ativacao = page.getByRole('tabpanel', { name: 'Ativação' });
    await ativacao.getByRole('button', { name: 'Completar dados fiscais' }).click();
    await expect(areas.getByRole('tab', { name: 'Dados fiscais' })).toHaveAttribute('aria-selected', 'true');
  });

  for (const caso of [
    { aba: 'Dados fiscais', cartao: '#perfil-fiscal', api: '**/api/cliente/perfil-empresa', salvar: 'Salvar perfil fiscal', campo: 'Nome fantasia' },
    { aba: 'Preferências', cartao: '#configuracoes', api: '**/api/cliente/configuracoes', salvar: 'Salvar configurações', campo: 'Nome da clínica' }
  ]) {
    test(`${caso.aba}: sem a leitura, não deixa salvar um formulário em branco por cima dos dados da clínica`, async ({ page }) => {
      await prepararSessaoCliente(page);
      let falhar = true;
      await page.route(caso.api, (rota) => falhar ? rota.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ mensagem: 'Falha sintética.' }) }) : rota.fallback());
      await page.goto('/cliente');
      await page.getByRole('tab', { name: caso.aba }).click();
      const cartao = page.locator(caso.cartao);
      await expect(cartao.getByRole('alert')).toBeVisible();
      await expect(cartao.getByRole('button', { name: caso.salvar })).toHaveCount(0);
      falhar = false;
      await cartao.getByRole('button', { name: 'Tentar novamente' }).click();
      await expect(cartao.getByLabel(caso.campo, { exact: true })).not.toHaveValue('');
      await expect(cartao.getByRole('button', { name: caso.salvar })).toBeEnabled();
      await expect(cartao.getByRole('alert')).toHaveCount(0);
    });

    test(`${caso.aba}: avisa antes de sair da página com alteração não salva`, async ({ page }) => {
      await prepararSessaoCliente(page);
      await page.goto('/cliente');
      await page.getByRole('tab', { name: caso.aba }).click();
      const campo = page.locator(caso.cartao).getByLabel(caso.campo, { exact: true });
      await campo.fill('Clínica sintética alterada');
      const perguntas = [];
      page.on('dialog', (dialogo) => { perguntas.push(dialogo.type()); void dialogo.accept(); });
      await page.reload();
      expect(perguntas).toEqual(['beforeunload']);
      // Sem nada alterado, a página recarrega sem perguntar.
      await expect(page.getByRole('tab', { name: caso.aba })).toBeVisible();
      await page.reload();
      expect(perguntas).toHaveLength(1);
    });
  }

  test('renderiza base de conta sem expor console ou portal do paciente', async ({ page }, testInfo) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente', { waitUntil: 'domcontentloaded', timeout: 30000 });

    await expect(page.getByRole('heading', { name: 'Portal do cliente' })).toBeVisible();
    const areas = page.getByRole('tablist', { name: 'Áreas da conta' });
    await expect(areas).toBeVisible();
    const resumoConta = page.locator('#conta');
    await expect(resumoConta.getByText('Resumo da conta')).toBeVisible();
    await expect(resumoConta.getByText('Clínica Octa Real')).toBeVisible();
    await expect(resumoConta.getByText('Profissional')).toBeVisible();
    await expect(page.getByText('4 usuários ativos')).toBeVisible();

    await areas.getByRole('tab', { name: 'Equipe' }).click();
    await expect(page.getByText('2 profissionais')).toBeVisible();
    await expect(page.getByText('1 paciente')).toBeVisible();
    const gestaoUsuarios = page.locator('#gestao-usuarios');
    await expect(gestaoUsuarios.getByRole('heading', { name: 'Gerenciar usuários' })).toBeVisible();
    await expect(gestaoUsuarios.getByRole('button', { name: 'Convidar usuário' })).toBeVisible();
    await expect(gestaoUsuarios.getByText('Link de primeiro acesso enviado por email')).toBeVisible();
    await expect(gestaoUsuarios.getByText('Senha inicial')).toHaveCount(0);
    await expect(gestaoUsuarios.getByText('gestor@octaclin.local')).toBeVisible();
    await expect(gestaoUsuarios.locator('span').filter({ hasText: 'agenda@octaclin.local' })).toBeVisible();
    await expect(gestaoUsuarios.getByLabel('Permissão de agenda@octaclin.local')).toHaveValue('Collaborator');
    const convitesUsuarios = page.locator('#convites-usuarios');
    await expect(convitesUsuarios.getByRole('heading', { name: 'Convites pendentes' })).toBeVisible();
    await expect(convitesUsuarios.getByText('agenda@octaclin.local')).toBeVisible();
    await expect(convitesUsuarios.getByText('Expira em 29/07/26')).toBeVisible();
    await expect(convitesUsuarios.getByRole('button', { name: 'Reenviar convite para agenda@octaclin.local' })).toBeVisible();
    await expect(convitesUsuarios.getByRole('button', { name: 'Revogar convite de agenda@octaclin.local' })).toBeVisible();
    const historicoConvites = page.locator('#historico-convites');
    await expect(historicoConvites.getByRole('heading', { name: 'Histórico de convites' })).toBeVisible();
    await expect(historicoConvites.getByRole('link', { name: 'Exportar CSV' })).toHaveAttribute(
      'href',
      '/api/cliente/usuarios/convites/historico/exportar.csv'
    );
    await expect(historicoConvites.getByText('3 eventos de convite')).toBeVisible();
    await expect(historicoConvites.getByText('prof@octaclin.local')).toBeVisible();
    await expect(historicoConvites.getByText('Usado em 24/07/26')).toBeVisible();
    await expect(historicoConvites.getByText('Convite reenviado', { exact: true })).toBeVisible();
    await expect(historicoConvites.getByText('Convite revogado', { exact: true })).toBeVisible();
    await expect(page.getByText('Acesso profissional separado')).toBeVisible();

    await areas.getByRole('tab', { name: 'Assinatura' }).click();
    const assinatura = page.locator('#assinatura');
    await expect(assinatura.getByText('Profissional')).toBeVisible();
    await expect(assinatura.getByText('Renova em 22/08/26')).toBeVisible();
    await expect(assinatura.getByText('Plano recomendado')).toBeVisible();
    await expect(assinatura.locator('p').filter({ hasText: /^Clínica$/ })).toBeVisible();
    await expect(assinatura.getByRole('button', { name: 'Solicitar upgrade para Clínica' })).toBeVisible();
    await expect(assinatura.getByRole('button', { name: 'Pedir revisão de limite' })).toBeVisible();
    await assinatura.getByRole('button', { name: 'Solicitar upgrade para Clínica' }).click();
    await expect(assinatura.getByText('Solicitação de upgrade enviada.')).toBeVisible();

    await areas.getByRole('tab', { name: 'Consumo' }).click();
    await expect(assinatura.getByText('Usuários administrativos', { exact: true })).toBeVisible();
    await expect(assinatura.getByText('3 / 3')).toBeVisible();
    await expect(assinatura.getByText('Limite atingido')).toBeVisible();
    await expect(assinatura.getByText('Mensagens no mês')).toBeVisible();
    await expect(assinatura.getByText('790 / 1000')).toBeVisible();

    await areas.getByRole('tab', { name: 'Preferências' }).click();
    const configuracoes = page.locator('#configuracoes');
    await expect(configuracoes.getByRole('heading', { name: 'Preferências da conta' })).toBeVisible();
    await expect(configuracoes.getByLabel('Nome da clínica')).toHaveValue('Clínica Octa Real');
    await expect(configuracoes.getByLabel('Timezone')).toHaveValue('America/Sao_Paulo');
    await expect(configuracoes.getByLabel('Idioma')).toHaveValue('pt-BR');
    await expect(configuracoes.getByLabel('Prazo de resposta ao paciente (horas corridas)')).toHaveValue('24');
    await configuracoes.getByRole('button', { name: 'Salvar configurações' }).click();
    await expect(configuracoes.getByText('Configurações salvas.')).toBeVisible();

    await areas.getByRole('tab', { name: 'Marca' }).click();
    await expect(configuracoes.getByLabel('Email remetente')).toHaveValue('contato@octaclin.com.br');
    await configuracoes.getByLabel('Nome exibido').fill('Octa Prime');
    await configuracoes.getByRole('button', { name: 'Salvar configurações' }).click();

    await areas.getByRole('tab', { name: 'Integrações' }).click();
    await expect(configuracoes.getByRole('checkbox', { name: 'Email' })).toBeChecked();
    await expect(configuracoes.getByRole('checkbox', { name: 'WhatsApp' })).toBeChecked();
    await configuracoes.getByRole('checkbox', { name: 'WhatsApp' }).uncheck();
    await configuracoes.getByRole('button', { name: 'Salvar configurações' }).click();
    await expect(configuracoes.getByText('Configurações salvas.')).toBeVisible();

    await areas.getByRole('tab', { name: 'Dados fiscais' }).click();
    const perfilFiscal = page.locator('#perfil-fiscal');
    await expect(perfilFiscal.getByRole('heading', { name: 'Perfil fiscal' })).toBeVisible();
    await expect(perfilFiscal.getByLabel('Tipo de pessoa')).toHaveValue('pj');
    await expect(perfilFiscal.getByLabel('Documento fiscal')).toHaveValue('12.345.678/0001-90');
    await expect(perfilFiscal.getByLabel('Nome legal')).toHaveValue('OctaClin Consultoria LTDA');
    await expect(perfilFiscal.getByRole('textbox', { name: 'Responsável', exact: true })).toHaveValue('Carla Octa');
    await expect(perfilFiscal.getByLabel('Email do responsável')).toHaveValue('carla@octaclin.com.br');
    await expect(perfilFiscal.getByLabel('Cidade')).toHaveValue('Sao Paulo');
    await expect(perfilFiscal.getByLabel('UF')).toHaveValue('SP');
    await expect(perfilFiscal.getByLabel('Email financeiro')).toHaveValue('financeiro@octaclin.com.br');
    await perfilFiscal.getByLabel('Nome fantasia').fill('OctaClin Fiscal');
    await perfilFiscal.getByLabel('Observações fiscais').fill('Recibos por consulta paga.');
    await perfilFiscal.getByRole('button', { name: 'Salvar perfil fiscal' }).click();
    await expect(perfilFiscal.getByText('Perfil fiscal salvo.')).toBeVisible();
    await expect(page.getByText('Portal do paciente')).toHaveCount(0);
    await expect(page.getByText('Console clínico')).toHaveCount(0);
    await assertSemOverflowHorizontal(page);

    const screenshot = await page.screenshot({ fullPage: true });
    await testInfo.attach(`${testInfo.project.name}-portal-cliente.png`, { body: screenshot, contentType: 'image/png' });
  });

  test('exibe bloqueio suave quando assinatura esta suspensa', async ({ page }) => {
    await prepararSessaoCliente(page, { statusAssinatura: 'suspensa' });
    await page.goto('/cliente');

    const areas = page.getByRole('tablist', { name: 'Áreas da conta' });
    await areas.getByRole('tab', { name: 'Assinatura' }).click();
    const assinatura = page.locator('#assinatura');
    await expect(assinatura.getByText('Assinatura suspensa.')).toBeVisible();
    await expect(assinatura.getByText('Novas ações estão bloqueadas, mas os dados existentes continuam disponíveis.')).toBeVisible();
    await areas.getByRole('tab', { name: 'Equipe' }).click();
    await expect(page.locator('#gestao-usuarios').getByRole('button', { name: 'Assinatura bloqueada' })).toBeDisabled();
    await assertSemOverflowHorizontal(page);
  });

  test('exibe dados clinicos ao convidar um profissional', async ({ page }) => {
    await prepararSessaoCliente(page);
    await page.goto('/cliente');

    await page.getByRole('tablist', { name: 'Áreas da conta' }).getByRole('tab', { name: 'Equipe' }).click();
    const gestaoUsuarios = page.locator('#gestao-usuarios');
    await gestaoUsuarios.getByLabel('Papel').selectOption('Professional');

    await expect(gestaoUsuarios.getByLabel('Nome do profissional')).toBeVisible();
    await expect(gestaoUsuarios.getByLabel('Nome do profissional')).toHaveAttribute('required', '');
    await expect(gestaoUsuarios.getByLabel('Registro profissional')).toBeVisible();
    await expect(gestaoUsuarios.getByLabel('Especialidade')).toBeVisible();
    await expect(
      gestaoUsuarios.getByText('O convite também cria o perfil clínico e libera a agenda pessoal após o primeiro acesso.')
    ).toBeVisible();
    await assertSemOverflowHorizontal(page);
  });

  test('Fase 311 instala seletivamente e mantém a confirmação cancelável', async ({ page }) => {
    await prepararSessaoCliente(page);
    const chaves = [
      'material:plano-no-portal', 'material:registro-habitos', 'material:duvidas-consulta',
      'estrutura:tres-refeicoes', 'estrutura:cinco-refeicoes'
    ];
    let instalados = [];
    let chamadasPost = 0;
    const estado = () => ({
      tenantId: 'tenant-1', tenantNome: 'Clínica Sintética', versaoDisponivel: 2,
      ...(instalados.length ? { versaoInstalada: 2 } : {}),
      estado: instalados.length === 5 ? 'completo' : instalados.length ? 'parcial' : 'nao_instalado',
      podeInstalar: instalados.length < 5,
      itens: chaves.map((chave) => ({
        chave,
        tipo: chave.startsWith('material:') ? 'material' : 'estrutura',
        instalado: instalados.includes(chave),
        titulo: chave === 'estrutura:tres-refeicoes' ? 'Três refeições' : chave === 'estrutura:cinco-refeicoes' ? 'Cinco refeições' : chave,
        resumo: 'Conteúdo sintético para teste visual.',
        refeicoes: chave === 'estrutura:tres-refeicoes' ? [{ nome: 'Refeição 1', itens: [] }] : []
      }))
    });
    await page.route('**/api/cliente/kit-inicial', async (route) => {
      if (route.request().method() === 'POST') {
        chamadasPost += 1;
        const body = route.request().postDataJSON();
        expect(body).toEqual({ confirmacao: true, versao: 2, itens: ['estrutura:tres-refeicoes'] });
        instalados = [...new Set([...instalados, ...body.itens])];
        await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
          ...estado(), instalacao: { reutilizado: false, itensAdicionados: body.itens, materiaisCriados: 0, estruturasHabilitadas: body.itens }
        }) });
      } else await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(estado()) });
    });
    await page.goto('/cliente');
    await page.getByRole('tablist', { name: 'Áreas da conta' }).getByRole('tab', { name: 'Ativação' }).click();

    const checkbox = page.getByRole('checkbox', { name: 'Selecionar: Três refeições' });
    await expect(checkbox).toBeVisible();
    await checkbox.check();
    await page.getByRole('button', { name: 'Confirmar instalação (1)' }).click();
    await expect(page.getByRole('dialog', { name: 'Confirmar instalação do kit' })).toBeVisible();
    await page.getByRole('button', { name: 'Cancelar' }).click();
    expect(chamadasPost).toBe(0);
    await page.getByRole('button', { name: 'Confirmar instalação (1)' }).click();
    await page.getByRole('dialog', { name: 'Confirmar instalação do kit' }).getByRole('button', { name: 'Confirmar' }).click();
    await expect(page.getByText('Kit parcialmente instalado. Você pode completar os itens restantes.')).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Instalado: Três refeições' })).toBeChecked();
    expect(chamadasPost).toBe(1);
    await assertSemOverflowHorizontal(page);
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations).toEqual([]);
  });
});
