/** Dados sintéticos do painel de Operações, usados por mais de um teste. */
export const resumoOperacionalFixture = {
  outbox: { pendente: 3, processando: 1, processado: 42, falhou: 2 },
  mobile: { sincronizado: 5, erro: 0 }
};

export const alertasOperacionaisFixture = {
  status: 'critico',
  geradoEm: '2026-08-20T13:00:00.000Z',
  resumo: { total: 2, criticos: 1, atencao: 1, informativos: 0 },
  itens: [
    {
      id: 'fila.outbox.pendente.atrasado',
      severidade: 'critico',
      origem: 'fila',
      titulo: 'Outbox com eventos pendentes atrasados',
      mensagem: 'Eventos sintéticos acima da janela operacional esperada.',
      acaoSugerida: 'Verificar fila, processador de outbox e central de falhas.',
      metrica: 'outbox_pendente_atrasado',
      valor: 4
    },
    {
      id: 'integracao.comunicacoes.falhas',
      severidade: 'atencao',
      origem: 'integracao',
      titulo: 'Falhas de comunicação aguardam tratamento',
      mensagem: 'Falhas sintéticas reprocessáveis na central de comunicações.',
      acaoSugerida: 'Abrir a área Comunicações do painel operacional.',
      valor: 1
    }
  ]
};

export const alertasOperacionaisVaziosFixture = {
  status: 'ok',
  geradoEm: '2026-08-20T13:00:00.000Z',
  resumo: { total: 0, criticos: 0, atencao: 0, informativos: 0 },
  itens: []
};

export const rolloutOperacionalFixture = {
  status: 'ok',
  decisaoSugerida: 'promover',
  geradoEm: '2026-08-20T18:00:00.000Z',
  release: { commit: 'sintetico0001', servicoId: 'configurado', ambiente: 'sintetico', papelProcesso: 'all' },
  health: { status: 'ok', checks: { backend: 'ok', banco: 'ok', migracoes: 'ok', redis: 'ok' } },
  telemetria: {
    processo: { iniciadoEm: '2026-08-20T17:00:00.000Z', uptimeSegundos: 3600 },
    http: {
      total: 240,
      sucesso: 238,
      errosCliente: 2,
      errosServidor: 0,
      taxaErro5xx: 0,
      duracaoMediaMs: 120,
      duracaoP95Ms: 430,
      amostrasDuracao: 240,
      porRota: []
    },
    tracesRecentes: [
      {
        requestId: 'req-sintetico-1',
        horario: '2026-08-20T18:00:00.000Z',
        metodo: 'GET',
        rota: '/health/pronto',
        statusCode: 200,
        duracaoMs: 32,
        resultado: 'sucesso'
      }
    ]
  },
  filas: [
    { nome: 'notificacoes', status: 'ok', esperando: 2, ativas: 1, atrasadas: 0, falharam: 0, pausada: false },
    { nome: 'google_calendar', status: 'degradado', esperando: 0, ativas: 0, atrasadas: 0, falharam: 0, pausada: false },
    { nome: 'automacoes', status: 'ok', esperando: 1, ativas: 0, atrasadas: 0, falharam: 0, pausada: false }
  ],
  flags: {
    configuracaoValida: true,
    flags: [
      { chave: 'ia.clinica', habilitada: false, origem: 'padrao' },
      { chave: 'mobile.sync', habilitada: false, origem: 'padrao' }
    ]
  }
};

export const featureFlagsOperacoesFixture = {
  configuracaoValida: true,
  flags: [
    { chave: 'ia.clinica', habilitada: false, origem: 'padrao' },
    { chave: 'mobile.sync', habilitada: false, origem: 'padrao' }
  ]
};

export const tenantsOperacoesFixture = {
  itens: [
    {
      id: '00000000-0000-4000-8000-000000000101',
      nome: 'Clínica Sintética Um',
      slug: 'clinica-sintetica-um',
      status: 'ativo',
      cicloVidaStatus: 'ativo_assistido',
      planoId: 'profissional',
      assinaturaStatus: 'ativa',
      provisionamentoReferencia: 'contrato-sintetico-001',
      proprietarioEmailMascarado: 'p***@octaclin.test',
      conviteStatus: 'pendente',
      criadoEm: '2026-08-10T12:00:00.000Z',
      atualizadoEm: '2026-08-18T12:00:00.000Z'
    },
    {
      id: '00000000-0000-4000-8000-000000000102',
      nome: 'Clínica Sintética Dois',
      slug: 'clinica-sintetica-dois',
      status: 'ativo',
      cicloVidaStatus: 'encerramento_pendente',
      planoId: 'clinica',
      assinaturaStatus: 'ativa',
      provisionamentoReferencia: 'contrato-sintetico-002',
      proprietarioEmailMascarado: 'g***@octaclin.test',
      conviteStatus: 'aceito',
      criadoEm: '2026-08-11T12:00:00.000Z',
      atualizadoEm: '2026-08-19T12:00:00.000Z'
    }
  ],
  total: 2
};

export const falhasOutboxFixture = [
  {
    id: 'outbox-sintetico-1',
    tipo: 'agenda.consulta.criada',
    tentativas: 3,
    erro: 'Tempo esgotado sintético no consumidor.',
    mensagemId: 'mensagem-sintetica-1',
    criadoEm: '2026-08-20T12:00:00.000Z'
  }
];

export const sincronizacoesMobileFixture = [
  {
    id: 'sincronizacao-sintetica-1',
    tipo: 'checkin',
    status: 'sincronizado',
    idLocal: 'local-sintetico-1',
    recursoId: 'recurso-sintetico-1',
    criadoEm: '2026-08-20T12:10:00.000Z'
  }
];

export const auditoriaOperacionalFixture = [
  {
    id: 'auditoria-sintetica-1',
    acao: 'pacientes.listar_dados_sensiveis',
    recursoTipo: 'paciente',
    recursoId: 'paciente-sintetico-1',
    usuarioId: 'usuario-sintetico-1',
    ip: '203.0.113.10',
    userAgent: 'Mozilla/5.0 (sintetico)',
    metadados: { filtro: 'ativos' },
    criadoEm: '2026-08-20T11:00:00.000Z'
  }
];

export const falhasComunicacaoFixture = {
  itens: [
    {
      id: 'mensagem:mensagem-sintetica-1',
      origem: 'mensagem',
      canal: 'email',
      tipo: 'agenda.consulta.lembrete',
      referenciaId: 'mensagem-sintetica-1',
      erro: 'Servidor de e-mail sintético indisponível.',
      criadoEm: '2026-08-20T12:00:00.000Z',
      reprocessavel: true,
      tentativas: 2,
      resumo: 'contato-sintetico@octaclin.test'
    }
  ],
  total: 1,
  pagina: 1,
  limite: 25,
  resumo: { total: 1, email: 1, whatsapp: 0, googleCalendar: 0, outbox: 0, outras: 0, reprocessaveis: 1 }
};

export const falhasComunicacaoVaziasFixture = {
  itens: [],
  total: 0,
  pagina: 1,
  limite: 25,
  resumo: { total: 0, email: 0, whatsapp: 0, googleCalendar: 0, outbox: 0, outras: 0, reprocessaveis: 0 }
};

export const protocoloLgpdFixture = 'LGPD-SINTETICO-1';

export const solicitacoesLgpdFixture = {
  itens: [
    {
      protocolo: protocoloLgpdFixture,
      pacienteId: 'paciente-sintetico-1',
      usuarioPacienteId: 'usuario-paciente-sintetico-1',
      tipo: 'retificacao',
      status: 'recebida',
      detalhes: 'Atualizar contato sintético cadastrado.',
      abertoEm: '2026-08-20T10:00:00.000Z',
      atualizadoEm: '2026-08-20T10:00:00.000Z'
    },
    {
      protocolo: 'LGPD-SINTETICO-2',
      pacienteId: 'paciente-sintetico-2',
      usuarioPacienteId: 'usuario-paciente-sintetico-2',
      tipo: 'exclusao',
      status: 'concluida',
      detalhes: 'Exclusão sintética concluída.',
      abertoEm: '2026-08-18T10:00:00.000Z',
      atualizadoEm: '2026-08-19T10:00:00.000Z',
      responsavelId: 'usuario-sintetico-1',
      ultimaTratativa: 'Encerrada com evidência sintética.'
    }
  ],
  total: 2,
  pagina: 1,
  limite: 25
};

export const detalheLgpdFixture = {
  protocolo: protocoloLgpdFixture,
  pacienteId: 'paciente-sintetico-1',
  usuarioPacienteId: 'usuario-paciente-sintetico-1',
  tipo: 'retificacao',
  status: 'em_tratamento',
  detalhes: 'Atualizar contato sintético cadastrado.',
  abertoEm: '2026-08-20T10:00:00.000Z',
  atualizadoEm: '2026-08-20T11:00:00.000Z',
  responsavelId: 'usuario-sintetico-1',
  ultimaTratativa: 'Validando cadastro sintético.',
  historico: [
    {
      id: 'consentimento-sintetico-1',
      tipo: 'solicitacao_lgpd_retificacao',
      status: 'recebida',
      detalhes: 'Atualizar contato sintético cadastrado.',
      criadoEm: '2026-08-20T10:00:00.000Z'
    },
    {
      id: 'tratativa-sintetica-1',
      tipo: 'tratativa_lgpd',
      status: 'em_tratamento',
      detalhes: 'Validando cadastro sintético.',
      responsavelId: 'usuario-sintetico-1',
      criadoEm: '2026-08-20T11:00:00.000Z'
    }
  ]
};

export const retencaoLgpdFixture = {
  versao: '2026-10',
  geradoEm: '2026-08-20T12:00:00.000Z',
  politicas: [
    {
      id: 'auditoria_operacional',
      rotulo: 'Auditoria operacional',
      entidade: 'user_action_logs',
      campoData: 'criadoEm',
      diasRetencao: 3650,
      acao: 'arquivar_exportar',
      baseLegal: 'Obrigação legal e exercício regular de direitos',
      descricao: 'Registros sensíveis são preservados por 10 anos antes do arquivo controlado.'
    },
    {
      id: 'outbox_processado',
      rotulo: 'Outbox processado',
      entidade: 'outbox_eventos',
      campoData: 'criadoEm',
      diasRetencao: 180,
      acao: 'excluir',
      baseLegal: 'Minimização operacional',
      descricao: 'Eventos processados ficam elegíveis para limpeza após 180 dias.'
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
        corteEm: '2016-08-20T12:00:00.000Z',
        vencidos: 7
      },
      {
        politicaId: 'outbox_processado',
        rotulo: 'Outbox processado',
        acao: 'excluir',
        diasRetencao: 180,
        corteEm: '2026-02-21T12:00:00.000Z',
        vencidos: 4
      }
    ]
  }
};

export const retencaoLgpdVaziaFixture = {
  versao: '2026-10',
  geradoEm: '2026-08-20T12:00:00.000Z',
  politicas: [],
  resumo: { totalVencidos: 0, itens: [] }
};

export const solicitacoesAssinaturaFixture = {
  itens: [
    {
      tenantId: 'tenant-sintetico-1',
      acao: 'upgrade',
      status: 'pendente',
      planoAtualId: 'profissional',
      planoAtual: 'Profissional',
      planoDesejado: 'clinica',
      observacao: 'Mais usuários administrativos sintéticos.',
      solicitadoPorUsuarioId: 'usuario-sintetico-2',
      solicitadoEm: '2026-08-20T10:00:00.000Z'
    },
    {
      tenantId: 'tenant-sintetico-2',
      acao: 'downgrade',
      status: 'concluida',
      planoAtualId: 'clinica',
      planoAtual: 'Clínica',
      planoDesejado: 'profissional',
      planoAplicadoId: 'profissional',
      observacao: 'Ajuste sintético de plano.',
      solicitadoPorUsuarioId: 'usuario-sintetico-3',
      solicitadoEm: '2026-08-18T10:00:00.000Z',
      resolvidoPorUsuarioId: 'usuario-sintetico-1',
      resolvidoEm: '2026-08-19T10:00:00.000Z'
    }
  ],
  total: 2,
  pagina: 1,
  limite: 25
};

export const paginadoVazioFixture = { itens: [], total: 0, pagina: 1, limite: 25 };
