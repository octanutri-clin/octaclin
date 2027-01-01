import { ProcessadorNotificacoes } from './processador-notificacoes';
import { versaoAvisoConsulta } from '../../agenda/dominio/aviso-consulta';
import { revisaoTemplateMensagem } from '../dominio/revisao-mensagem';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { TemplateMensagemOrm } from '../infraestrutura/template-mensagem.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { OcorrenciaFollowupAgendaOrm } from '../../agenda/infraestrutura/ocorrencia-followup-agenda.orm';
import { PoliticaFollowupAgendaOrm } from '../../agenda/infraestrutura/politica-followup-agenda.orm';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import * as origemAcompanhamento from './validar-origem-lembrete-acompanhamento';

function criarProcessador(adaptadorEmail: { enviar: jest.Mock }, tipoCanal: string = 'email', aprovado = true) {
  const mensagem = {
    id: 'mensagem-1',
    tenantId: 'tenant-1',
    canalId: 'canal-1',
    templateId: 'template-1',
    status: 'pendente',
    pacienteId: undefined as string | undefined,
    chaveIdempotencia: undefined as string | undefined,
    conteudoCriptografado: undefined as Buffer | undefined,
    erro: undefined as string | undefined,
    tentativaExternaEm: undefined as Date | undefined,
    payload: { destino: 'paciente@example.com' } as Record<string, unknown>
  };
  const canal = { id: 'canal-1', tenantId: 'tenant-1', tipo: tipoCanal, ativo: true };
  const template = { id: 'template-1', tenantId: 'tenant-1', canal: tipoCanal, aprovado,
    codigoExterno: 'octaclin_inicial_lembrete_tarefa', conteudo: { idioma: 'pt_BR' } as Record<string, unknown> };
  const repositorioMensagens = {
    update: jest.fn(async () => ({ affected: 1 })),
    findOne: jest.fn(async () => mensagem),
    save: jest.fn(async (entrada: Record<string, unknown>) => entrada),
    // R4-691-39 (rodada 23): última saída do mesmo aviso por consulta e canal; vazia por padrão.
    find: jest.fn(async (_consulta?: unknown): Promise<Record<string, unknown>[]> => [])
  };
  const repositorioCanais = {
    findOneByOrFail: jest.fn(async () => canal)
  };
  const repositorioTemplates = {
    findOneByOrFail: jest.fn(async () => template),
    // R4-691-52: releitura depois do lock de envio do aviso.
    findOne: jest.fn(async (consulta?: { where?: { id?: string } }): Promise<Record<string, unknown> | null> =>
      !consulta?.where?.id || consulta.where.id === template.id ? template : null)
  };
  // Tenant sem usuario ativo: a falha de envio nao tem destinatario e o
  // publicador da Fase 210 sai antes de escrever. Quem cobre o fan-out em si e
  // registrar-notificacao.spec.ts.
  const repositorioUsuarios = { find: jest.fn(async () => []) };
  const consulta = { id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', inicioEm: new Date(Date.now() + 86400000), status: 'agendada', followupPoliticaId: 'politica-1', notificacoes: {} };
  const ocorrencia = { id: 'ocorrencia-1', tenantId: 'tenant-1', consultaId: 'consulta-1', politicaId: 'politica-1', status: 'enfileirada', chaveIdempotencia: 'chave-1', politicaVersao: 1, condicao: 'somente_se_nao_confirmada' };
  const politica = { id: 'politica-1', tenantId: 'tenant-1', ativo: true, versao: 1 };
  const paciente = { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' as string, contatoCriptografado: Buffer.from(JSON.stringify({ email: 'paciente@example.com', preferencias: { email: true, whatsapp: false } })) };
  const repoConsulta = { findOne: jest.fn(async () => consulta) };
  const repoOcorrencia = { findOne: jest.fn(async () => ocorrencia), update: jest.fn(async () => undefined) };
  const repoPolitica = { findOne: jest.fn(async () => politica) };
  const repoPaciente = { findOne: jest.fn(async () => paciente) };
  const gerenciador = {
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === MensagemNotificacaoOrm) return repositorioMensagens;
      if (entidade === CanalNotificacaoOrm) return repositorioCanais;
      if (entidade === TemplateMensagemOrm) return repositorioTemplates;
      if (entidade === UsuarioOrm) return repositorioUsuarios;
      if (entidade === AgendaConsultaOrm) return repoConsulta;
      if (entidade === OcorrenciaFollowupAgendaOrm) return repoOcorrencia;
      if (entidade === PoliticaFollowupAgendaOrm) return repoPolitica;
      if (entidade === PacienteOrm) return repoPaciente;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    }),
    query: jest.fn(async (_sql: string, _parametros?: unknown[]): Promise<unknown[]> => [])
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const adaptadorPlaceholder = { enviar: jest.fn() };
  const criptografia = {
    criptografar: jest.fn((valor: string) => Buffer.from(valor, 'utf8')),
    descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8')),
    gerarChaveAvisoConsulta: jest.fn((tenantId: string, marca: { consultaId: string; tipo: string; versao: string }) =>
      `chave:${tenantId}:${marca.consultaId}:${marca.tipo}:${marca.versao}`)
  };
  const processador = new ProcessadorNotificacoes(
    executorTenant as never,
    adaptadorPlaceholder as never,
    adaptadorEmail as never,
    adaptadorPlaceholder as never,
    criptografia as never
  );

  return { processador, mensagem, canal, repositorioMensagens, repositorioTemplates, adaptadorPlaceholder, consulta, ocorrencia, paciente, repoOcorrencia, repoConsulta, template, gerenciador };
}

describe('ProcessadorNotificacoes', () => {
  afterEach(() => jest.restoreAllMocks());

  it.each(['DELETION_PENDING', 'DELETED'])(
    'CV-02a (R4-684-12): mensagem já na outbox não sai quando a ficha está em %s',
    async (estado) => {
      const email = { enviar: jest.fn() };
      const { processador, mensagem, paciente } = criarProcessador(email);
      mensagem.pacienteId = 'paciente-1';
      mensagem.payload = { destino: 'paciente@example.com', consultaId: 'consulta-1' };
      paciente.statusCicloVida = estado;
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('cancelado');
      expect(mensagem.erro).toBe('ficha_indisponivel');
    }
  );

  it('CV-02a (R4-684-12): ficha que aceita escrita segue para o envio', async () => {
    const email = { enviar: jest.fn(async () => ({ id: 'provedor-1' })) };
    const { processador, mensagem } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.payload = { destino: 'paciente@example.com', consultaId: 'consulta-1' };
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).toHaveBeenCalledTimes(1);
    expect(mensagem.status).toBe('enviado');
  });

  it('CV-02a (R4-684-12): follow-up suprimido pela ficha marca a ocorrência como suprimida', async () => {
    const email = { enviar: jest.fn() };
    const { processador, mensagem, consulta, paciente, repoOcorrencia } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'chave-1';
    mensagem.payload = { evento: 'agenda.consulta.followup', consultaId: 'consulta-1', consultaInicioEm: consulta.inicioEm.toISOString(), destino: 'paciente@example.com' };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ followupOcorrenciaId: 'ocorrencia-1' }));
    paciente.statusCicloVida = 'DELETION_PENDING';
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('ficha_indisponivel');
    expect(repoOcorrencia.update).toHaveBeenCalledWith({ id: 'ocorrencia-1', tenantId: 'tenant-1' }, expect.objectContaining({ status: 'suprimida', motivo: 'ficha_indisponivel' }));
  });

  it('cancela lembrete de acompanhamento quando a origem mudou antes da entrega', async () => {
    jest.spyOn(origemAcompanhamento, 'validarOrigemLembreteAcompanhamento').mockResolvedValue(null);
    const email = { enviar: jest.fn() };
    const { processador, mensagem } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'tarefa-acompanhamento:tarefa-a:1:email';
    mensagem.payload = { evento: 'automacao.regra.template', destino: 'paciente@example.com' };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ origemAcompanhamento: {
      tipo: 'tarefa', recursoId: 'tarefa-a', chaveIdempotencia: 'tarefa-acompanhamento:tarefa-a:1'
    } }));
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('origem_indisponivel');
  });

  it('cancela lembrete cifrado ilegível sem chamar o provedor', async () => {
    const email = { enviar: jest.fn() };
    const { processador, mensagem } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'tarefa-acompanhamento:tarefa-a:1:email';
    mensagem.payload = { evento: 'automacao.regra.template', destino: 'paciente@example.com' };
    mensagem.conteudoCriptografado = Buffer.from('payload invalido');
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('origem_invalida');
  });
  it('suprime follow-up depois de cancelamento antes de chamar o adaptador', async () => {
    const email = { enviar: jest.fn() };
    const { processador, mensagem, consulta, repoOcorrencia } = criarProcessador(email);
    consulta.status = 'cancelada';
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'chave-1';
    mensagem.payload = { evento: 'agenda.consulta.followup', consultaId: 'consulta-1', consultaInicioEm: consulta.inicioEm.toISOString() };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ followupOcorrenciaId: 'ocorrencia-1' }));
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(repoOcorrencia.update).toHaveBeenCalledWith({ id: 'ocorrencia-1', tenantId: 'tenant-1' }, expect.objectContaining({ status: 'suprimida' }));
  });

  it('respeita opt-out alterado depois do enfileiramento', async () => {
    const email = { enviar: jest.fn() };
    const { processador, mensagem, consulta, paciente } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'chave-1';
    mensagem.payload = { evento: 'agenda.consulta.followup', consultaId: 'consulta-1', consultaInicioEm: consulta.inicioEm.toISOString(), destino: 'paciente@example.com' };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ followupOcorrenciaId: 'ocorrencia-1' }));
    paciente.contatoCriptografado = Buffer.from(JSON.stringify({ email: 'paciente@example.com', preferencias: { email: false, whatsapp: false } }));
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('preferencia_alterada');
  });
  it.each([['a sala mudou', 'https://sala.exemplo.test/nova', false], ['a sala é a mesma', 'https://sala.exemplo.test/antiga', true]])(
    'R4-788-29: etapa do calendário na fila e %s, com o mesmo início', async (_nome, linkTeleconsulta, sai) => {
      const email = { enviar: jest.fn(async () => ({ id: 'envio-1' })) };
      const { processador, mensagem, consulta, paciente, repoOcorrencia } = criarProcessador(email);
      paciente.contatoCriptografado = Buffer.from(JSON.stringify({ email: 'paciente@example.com', preferencias: { horarioPermitido: { inicio: '00:00', fim: '23:59' } } }));
      mensagem.pacienteId = 'paciente-1';
      mensagem.chaveIdempotencia = 'chave-1';
      mensagem.payload = { evento: 'agenda.consulta.followup', consultaId: 'consulta-1', consultaInicioEm: consulta.inicioEm.toISOString(), destino: 'paciente@example.com', modalidade: 'online' };
      mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ followupOcorrenciaId: 'ocorrencia-1', linkTeleconsulta: 'https://sala.exemplo.test/antiga' }));
      Object.assign(consulta, { modalidade: 'online', linkTeleconsulta });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(sai ? 1 : 0);
      if (!sai) {
        expect(mensagem).toMatchObject({ status: 'cancelado', erro: 'consulta_alterada' });
        expect(repoOcorrencia.update).toHaveBeenCalledWith({ id: 'ocorrencia-1', tenantId: 'tenant-1' }, { status: 'suprimida', motivo: 'consulta_alterada' });
      }
    });
  it('nao envia mensagem de excecao removida com a mesma versao do padrao', async () => {
    const email = { enviar: jest.fn() };
    const { processador, mensagem, consulta, ocorrencia } = criarProcessador(email);
    mensagem.pacienteId = 'paciente-1';
    mensagem.chaveIdempotencia = 'chave-1';
    mensagem.payload = { evento: 'agenda.consulta.followup', consultaId: 'consulta-1', consultaInicioEm: consulta.inicioEm.toISOString() };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ followupOcorrenciaId: 'ocorrencia-1' }));
    ocorrencia.politicaId = 'excecao-removida';
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('politica_alterada');
  });
  describe('R4-703-10: o job na primeira execução não reivindica falha sem autorização explícita', () => {
    const preparar = (status: 'pendente' | 'falhou', reenvioExplicito?: boolean) => {
      const email = { enviar: jest.fn(async () => ({ id: 'envio-1' })) };
      const criado = criarProcessador(email);
      criado.mensagem.status = status;
      (criado.mensagem as Record<string, unknown>).reenvioExplicito = reenvioExplicito;
      // UPDATE condicional sintético: aplica igualdade e `In` no estado gravado, como o banco.
      criado.repositorioMensagens.update.mockImplementation((async (where: Record<string, unknown>) => {
        const linha = criado.mensagem as Record<string, unknown>;
        const confere = Object.entries(where).every(([campo, valor]) => {
          const operador = valor as { _type?: string; _value?: unknown[] } | undefined;
          if (operador && typeof operador === 'object' && operador._type === 'in') return (operador._value ?? []).includes(linha[campo]);
          if (operador && typeof operador === 'object' && operador._type === 'isNull') return linha[campo] == null;
          // Raw do payload: espelha `payload -> 'chave' IS NULL`, verdadeiro só com a chave ausente (JSON null é rastro);
          // o SQL real é provado no PostgreSQL.
          if (operador && typeof operador === 'object' && operador._type === 'raw' && campo === 'payload') {
            const payload = (linha.payload ?? {}) as Record<string, unknown>;
            return !Object.prototype.hasOwnProperty.call(payload, 'resultadoEnvio') && !Object.prototype.hasOwnProperty.call(payload, 'idExterno');
          }
          return linha[campo] === valor;
        });
        return { affected: confere ? 1 : 0 };
      }) as never);
      return { ...criado, email };
    };
    const job = (attemptsMade: number) => ({ data: { tenantId: 'tenant-1', mensagemId: 'mensagem-1' }, attemptsMade }) as never;

    it('falhou com tentativa externa, sem reenvio explícito e attemptsMade 0 (recuperação despachada ou retry tardio): não sai', async () => {
      const { processador, email, mensagem } = preparar('falhou');
      mensagem.tentativaExternaEm = new Date('2026-12-15T10:00:00.000Z');
      await processador.process(job(0));
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('falhou');
    });

    it('falhou com reenvio explícito e attemptsMade 0: sai (retomada autorizada)', async () => {
      const { processador, email } = preparar('falhou', true);
      await processador.process(job(0));
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    it('falhou com attemptsMade 1: nova tentativa do próprio job continua reivindicando', async () => {
      const { processador, email } = preparar('falhou');
      await processador.process(job(1));
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    it('R4-703-12: falhou sem tentativa externa (falha anterior ao provedor) e attemptsMade 0: sai', async () => {
      const { processador, email } = preparar('falhou');
      await processador.process(job(0));
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    for (const [descricao, evidencia] of [
      ['enviado_em', { enviadoEm: new Date('2026-01-10T10:00:00.000Z') }],
      ['status de entrega do provedor', { statusEntregaWhatsapp: 'failed' }],
      ['id externo no resultado do envio', { payload: { destino: 'paciente@example.com', resultadoEnvio: { idExterno: 'wamid.sintetico' } } }],
      ['id externo no payload', { payload: { destino: 'paciente@example.com', idExterno: 'wamid.sintetico' } }],
      // R4-703-14: linha já gravada com a chave em JSON null segue a política conservadora do PostgreSQL.
      ['resultadoEnvio gravado como JSON null', { payload: { destino: 'paciente@example.com', resultadoEnvio: null } }],
      ['idExterno gravado como JSON null', { payload: { destino: 'paciente@example.com', idExterno: null } }]
    ] as const) {
      it(`R4-703-13: falhou legado sem marca, mas com ${descricao}, não sai sem autorização`, async () => {
        const { processador, email, mensagem } = preparar('falhou');
        Object.assign(mensagem, evidencia);
        await processador.process(job(0));
        expect(email.enviar).not.toHaveBeenCalled();
        expect(mensagem.status).toBe('falhou');
      });
    }

    it('R4-703-12: fallback direto da outbox falha antes do provedor; o job novo, com o Redis de volta, continua', async () => {
      const { processador, email, mensagem, gerenciador } = preparar('pendente');
      const repositorioCanais = gerenciador.getRepository(CanalNotificacaoOrm as never) as { findOneByOrFail: jest.Mock };
      repositorioCanais.findOneByOrFail.mockRejectedValueOnce(new Error('banco sintetico indisponivel'));
      // Rodada 1: Redis fora, a outbox processa direto e a falha acontece antes do adaptador.
      await processador.processarMensagem('tenant-1', mensagem.id, { propagarErro: false });
      expect(mensagem.status).toBe('falhou');
      expect(mensagem.tentativaExternaEm).toBeUndefined();
      expect(email.enviar).not.toHaveBeenCalled();
      // Rodada 2: Redis de volta, a outbox publica um job novo (attemptsMade 0) para o mesmo id.
      await processador.process(job(0));
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    it('pendente com attemptsMade 0: sai normalmente', async () => {
      const { processador, email } = preparar('pendente');
      await processador.process(job(0));
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });
  });

  it('deve persistir falha e nao propagar erro quando solicitado', async () => {
    const erro = new Error('SMTP indisponivel');
    const { processador, mensagem, repositorioMensagens } = criarProcessador({
      enviar: jest.fn(async () => {
        throw erro;
      })
    });

    await expect(
      processador.processarMensagem('tenant-1', 'mensagem-1', { propagarErro: false })
    ).resolves.toBeUndefined();

    expect(mensagem.status).toBe('falhou');
    expect(mensagem.erro).toBe('SMTP indisponivel');
    expect(repositorioMensagens.save).toHaveBeenCalledWith(expect.objectContaining({ status: 'falhou' }));
  });

  it('deve persistir falha e propagar erro por padrao', async () => {
    const erro = new Error('SMTP indisponivel');
    const { processador, mensagem } = criarProcessador({
      enviar: jest.fn(async () => {
        throw erro;
      })
    });

    await expect(processador.processarMensagem('tenant-1', 'mensagem-1')).rejects.toThrow('SMTP indisponivel');

    expect(mensagem.status).toBe('falhou');
  });

  it('nao chama o adaptador quando outra instancia ja reivindicou a mensagem', async () => {
    const adaptadorEmail = { enviar: jest.fn(async () => ({ idExterno: 'email-1' })) };
    const { processador, repositorioMensagens } = criarProcessador(adaptadorEmail);
    repositorioMensagens.update.mockResolvedValue({ affected: 0 });

    await processador.processarMensagem('tenant-1', 'mensagem-1');

    expect(adaptadorEmail.enviar).not.toHaveBeenCalled();
  });

  it('nao envia WhatsApp pendente quando o template perdeu aprovacao apos enfileirar', async () => {
    const adaptador = { enviar: jest.fn(async () => ({ idExterno: 'wa-1' })) };
    const { processador, mensagem, adaptadorPlaceholder } = criarProcessador(adaptador, 'whatsapp', false);

    await expect(processador.processarMensagem('tenant-1', 'mensagem-1', { propagarErro: false })).resolves.toBeUndefined();

    expect(mensagem.status).toBe('falhou');
    expect(mensagem.erro).toContain('aprovado');
    expect(adaptadorPlaceholder.enviar).not.toHaveBeenCalled();
  });

  it('envia WhatsApp pendente quando o template continua aprovado', async () => {
    const adaptadorEmail = { enviar: jest.fn() };
    const { processador, mensagem, adaptadorPlaceholder } = criarProcessador(adaptadorEmail, 'whatsapp', true);
    adaptadorPlaceholder.enviar.mockResolvedValue({ idExterno: 'wa-1' });

    await expect(processador.processarMensagem('tenant-1', 'mensagem-1')).resolves.toBeUndefined();

    expect(mensagem.status).toBe('enviado');
    expect(adaptadorPlaceholder.enviar).toHaveBeenCalledTimes(1);
  });

  it('canal push registra falha explicita em vez de sucesso silencioso', async () => {
    const adaptadorEmail = { enviar: jest.fn(async () => ({ idExterno: 'email-1' })) };
    const { processador, mensagem, adaptadorPlaceholder } = criarProcessador(adaptadorEmail, 'push');

    await expect(
      processador.processarMensagem('tenant-1', 'mensagem-1', { propagarErro: false })
    ).resolves.toBeUndefined();

    expect(mensagem.status).toBe('falhou');
    expect(mensagem.erro).toBeTruthy();
    expect(adaptadorPlaceholder.enviar).not.toHaveBeenCalled();
  });

  it('canal com tipo desconhecido registra falha explicita em vez de sucesso silencioso', async () => {
    const adaptadorEmail = { enviar: jest.fn(async () => ({ idExterno: 'email-1' })) };
    const { processador, mensagem, adaptadorPlaceholder } = criarProcessador(adaptadorEmail, 'sms');

    await expect(
      processador.processarMensagem('tenant-1', 'mensagem-1', { propagarErro: false })
    ).resolves.toBeUndefined();

    expect(mensagem.status).toBe('falhou');
    expect(mensagem.erro).toBeTruthy();
    expect(adaptadorPlaceholder.enviar).not.toHaveBeenCalled();
  });
});

describe('ProcessadorNotificacoes · R4-691-20: aviso de agenda obsoleto não sai pela outbox nem pelo retry', () => {
  afterEach(() => jest.restoreAllMocks());

  /** Rodada 27: a busca de explícitas é a consulta cujo filtro (objeto ou lista) pede `reenvioExplicito: true`. */
  function ehBuscaExplicita(consulta: unknown): boolean {
    const where = (consulta as { where?: unknown }).where;
    return (Array.isArray(where) ? where : [where]).some((item) => (item as Record<string, unknown> | undefined)?.reenvioExplicito === true);
  }

  /** Rodada 27: simula uma página do banco (ordem por id, cursor `id > x` e/ou OFFSET) sobre o conjunto atual. */
  function paginaSimulada<T extends { id: string }>(conjunto: T[], consulta: unknown): T[] {
    const busca = consulta as { where: Record<string, unknown>; skip?: number; take?: number };
    const operadores: { type?: string; value?: unknown }[] = [];
    const coletar = (op: unknown) => {
      const atual = op as { type?: string; value?: unknown } | undefined;
      if (!atual || typeof atual !== 'object') return;
      operadores.push(atual);
      if (atual.type === 'and' && Array.isArray(atual.value)) atual.value.forEach(coletar);
    };
    coletar(busca.where.id);
    const cursor = operadores.find((op) => op.type === 'moreThan')?.value as string | undefined;
    const ordenado = [...conjunto].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .filter((linha) => cursor === undefined || linha.id > cursor);
    const inicio = busca.skip ?? 0;
    return ordenado.slice(inicio, inicio + (busca.take ?? ordenado.length));
  }

  function prepararAviso(tipo: 'agendamento' | 'cancelamento', status: 'pendente' | 'falhou') {
    const email = { enviar: jest.fn(async () => ({ id: 'provedor-1' })) };
    const contexto = criarProcessador(email);
    const { mensagem, consulta } = contexto;
    Object.assign(consulta, {
      fimEm: new Date(consulta.inicioEm.getTime() + 50 * 60000),
      timezone: 'America/Sao_Paulo',
      modalidade: 'online',
      linkTeleconsulta: 'https://sala.exemplo.test/sala-a',
      titulo: 'Consulta sintetica',
      payload: { pacienteNome: 'Paciente Sintetico' },
      status: tipo === 'cancelamento' ? 'cancelada' : 'agendada'
    });
    mensagem.pacienteId = 'paciente-1';
    mensagem.status = status;
    mensagem.payload = { destino: 'paciente@example.com', consultaId: 'consulta-1' };
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({
      assunto: tipo === 'cancelamento' ? 'Consulta cancelada - OctaClin' : 'Consulta agendada - OctaClin',
      avisoConsulta: tipo,
      versaoAviso: versaoAvisoConsulta(consulta as never, tipo),
      revisaoTemplate: revisaoTemplateMensagem(contexto.template as never)
    }));
    return { ...contexto, email };
  }

  it('primeiro envio via outbox: consulta remarcada depois da gravação suprime o aviso antigo', async () => {
    const { processador, mensagem, consulta, email } = prepararAviso('agendamento', 'pendente');
    consulta.inicioEm = new Date(consulta.inicioEm.getTime() + 2 * 3600000);
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('conteudo_obsoleto');
  });

  it('nova tentativa de mensagem que falhou: link trocado com o mesmo horário suprime o aviso', async () => {
    const { processador, mensagem, consulta, email } = prepararAviso('agendamento', 'falhou');
    Object.assign(consulta, { linkTeleconsulta: 'https://sala.exemplo.test/sala-b' });
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.erro).toBe('conteudo_obsoleto');
  });

  it('confirmação de consulta cancelada depois da gravação não sai', async () => {
    const { processador, mensagem, consulta, email } = prepararAviso('agendamento', 'pendente');
    consulta.status = 'cancelada';
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.erro).toBe('conteudo_obsoleto');
  });

  it.each([
    ['agendamento', -1, 'cancelado', 'consulta_passada'],
    ['agendamento', 60_000, 'enviado', undefined],
    ['cancelamento', -1, 'enviado', undefined]
  ] as const)('R4-788-05: aviso de %s com início em %i ms: %s', async (tipo, faltam, status, erro) => {
    const { processador, mensagem, consulta, email } = prepararAviso(tipo, 'pendente');
    consulta.inicioEm = new Date(Date.now() + faltam);
    const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString());
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({
      ...conteudo, versaoAviso: versaoAvisoConsulta(consulta as never, tipo), consultaInicioEm: consulta.inicioEm.toISOString()
    }));
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(mensagem.status).toBe(status);
    expect(mensagem.erro).toBe(erro);
    expect(email.enviar).toHaveBeenCalledTimes(status === 'enviado' ? 1 : 0);
  });

  it('controles: aviso vigente de agendamento e de cancelamento saem, com a consulta lida sob lock compartilhado', async () => {
    for (const tipo of ['agendamento', 'cancelamento'] as const) {
      const { processador, mensagem, email, repoConsulta } = prepararAviso(tipo, 'pendente');
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(repoConsulta.findOne).toHaveBeenCalledWith({
        where: { id: 'consulta-1', tenantId: 'tenant-1' },
        lock: { mode: 'pessimistic_read' }
      });
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('enviado');
    }
  });

  it('guarda da ficha continua antes da vigência', async () => {
    const { processador, mensagem, paciente, email } = prepararAviso('agendamento', 'pendente');
    paciente.statusCicloVida = 'DELETION_PENDING';
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.erro).toBe('ficha_indisponivel');
  });

  it('R4-691-23: mensagem legada sem versão não sai, mesmo com horário igual e só a sala trocada', async () => {
    const { processador, mensagem, consulta, email } = prepararAviso('agendamento', 'pendente');
    mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({
      assunto: 'Consulta agendada - OctaClin',
      consultaInicioEm: consulta.inicioEm.toISOString(),
      consultaFimEm: new Date(consulta.inicioEm.getTime() + 50 * 60000).toISOString(),
      modalidade: 'online',
      linkTeleconsulta: 'https://sala.exemplo.test/sala-antiga'
    }));
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.status).toBe('cancelado');
    expect(mensagem.erro).toBe('aviso_sem_versao');
  });

  it('R4-691-26: template alterado depois da gravação (consulta inalterada) não combina configuração nova com parâmetros antigos', async () => {
    const { processador, mensagem, template, email } = prepararAviso('agendamento', 'pendente');
    template.conteudo = { idioma: 'en_US', parametros: ['dataConsulta', 'nomePaciente'] };
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.erro).toBe('template_alterado');
  });

  describe('R4-691-45: a ficha é relida depois do lock da consulta, antes do provedor', () => {
    for (const estado of ['DELETION_PENDING', 'DELETED'] as const) {
      it(`ficha que vai para ${estado} enquanto o worker espera a consulta: não envia`, async () => {
        const { processador, mensagem, email, repoConsulta, paciente, consulta } = prepararAviso('agendamento', 'pendente');
        repoConsulta.findOne.mockImplementation(async () => {
          paciente.statusCicloVida = estado;
          return consulta;
        });
        await processador.processarMensagem('tenant-1', mensagem.id);
        expect(email.enviar).not.toHaveBeenCalled();
        expect(mensagem.status).toBe('cancelado');
        expect(mensagem.erro).toBe('ficha_indisponivel');
      });
    }
  });

  describe('R4-691-38: a tentativa externa fica registrada mesmo se uma tentativa posterior suprimir o aviso', () => {
    it('falha do provedor marca a tentativa; o retry suprimido pelo template mantém a marca', async () => {
      const { processador, mensagem, template, email } = prepararAviso('cancelamento', 'pendente');
      email.enviar.mockRejectedValueOnce(new Error('resultado externo incerto'));
      await processador.processarMensagem('tenant-1', mensagem.id, { propagarErro: false });
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('falhou');
      expect(mensagem.tentativaExternaEm).toBeInstanceOf(Date);

      template.conteudo = { idioma: 'en_US', parametros: ['dataConsulta', 'nomePaciente'] };
      await processador.processarMensagem('tenant-1', mensagem.id, { propagarErro: false });
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('cancelado');
      expect(mensagem.erro).toBe('template_alterado');
      expect(mensagem.tentativaExternaEm).toBeInstanceOf(Date);
    });

    it('controle: supressão antes de qualquer envio não marca tentativa', async () => {
      const { processador, mensagem, template, email } = prepararAviso('cancelamento', 'pendente');
      template.conteudo = { idioma: 'en_US', parametros: ['dataConsulta', 'nomePaciente'] };
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('cancelado');
      expect(mensagem.tentativaExternaEm ?? null).toBeNull();
    });

    it('controle: envio com sucesso também registra a tentativa', async () => {
      const { processador, mensagem, email } = prepararAviso('cancelamento', 'pendente');
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('enviado');
      expect(mensagem.tentativaExternaEm).toBeInstanceOf(Date);
    });
  });

  describe('R4-691-39 (rodada 23): um aviso lógico por vez, sob lock por consulta e canal', () => {
    /** T3 explícito com o mesmo conteúdo cifrado (mesma versão e revisão de template) da mensagem dada. */
    const explicitoDe = (mensagem: { conteudoCriptografado?: Buffer; templateId: string; payload: Record<string, unknown> }) => ({
      id: 'mensagem-3', chaveAvisoLogico: chaveDe(mensagem), templateId: mensagem.templateId, reenvioExplicito: true,
      payload: { ...mensagem.payload }, conteudoCriptografado: mensagem.conteudoCriptografado
    });
    const chaveDe = (mensagem: { conteudoCriptografado?: Buffer }) => {
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, string>;
      return `chave:tenant-1:consulta-1:${conteudo.avisoConsulta}:${conteudo.versaoAviso}`;
    };

    /** T3 (explícito) conclui enquanto T4 espera o lock: só fica visível depois que o lock é concedido. */
    function corrida(chaveT3: (mensagem: { conteudoCriptografado?: Buffer }) => string) {
      const contexto = prepararAviso('agendamento', 'pendente');
      let lockConcedido = false;
      contexto.gerenciador.query.mockImplementation(async (sql: string) => {
        if (sql.includes('pg_advisory_xact_lock')) lockConcedido = true;
        return [];
      });
      // Só a busca da última saída devolve T3; a busca de explícito pendente (rodada 24) não acha nada.
      contexto.repositorioMensagens.find.mockImplementation(async (consulta: unknown) =>
        lockConcedido && Array.isArray((consulta as { where: unknown }).where)
          ? [{ id: 'mensagem-3', chaveAvisoLogico: chaveT3(contexto.mensagem) }] : []);
      return contexto;
    }

    it('automático que perde a corrida para uma entrega do mesmo aviso não chama o provedor', async () => {
      const { processador, mensagem, email, repositorioMensagens } = corrida(chaveDe);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('cancelado');
      expect(mensagem.erro).toBe('aviso_ja_entregue');
      expect(mensagem.tentativaExternaEm ?? null).toBeNull();
      const [consulta] = repositorioMensagens.find.mock.calls[0] as unknown as [{ where: Record<string, unknown>[]; take: number }];
      // Conta entrega confirmada e tentativa externa sem confirmação, exceto a própria mensagem.
      expect(consulta.where).toHaveLength(2);
      expect(consulta.where[0]).toEqual(expect.objectContaining({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-1', status: 'enviado' }));
      expect(consulta.where[1]).toEqual(expect.objectContaining({ tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-1' }));
      expect(consulta.take).toBe(200);
    });

    it('o lock usa só tenant, consulta e canal (nada da versão) e vem antes da leitura das outras saídas', async () => {
      const { processador, mensagem, gerenciador, repositorioMensagens } = corrida(chaveDe);
      await processador.processarMensagem('tenant-1', mensagem.id);
      const lock = gerenciador.query.mock.calls.find(([sql]) => String(sql).includes('pg_advisory_xact_lock'));
      expect(lock?.[1]).toEqual(['aviso-consulta:tenant-1:consulta-1:canal-1']);
      expect(gerenciador.query.mock.invocationCallOrder[0]).toBeLessThan(repositorioMensagens.find.mock.invocationCallOrder[0]);
    });

    it('controle: reenvio explícito sai mesmo com entrega anterior do mesmo aviso (e também espera o lock)', async () => {
      const { processador, mensagem, email, gerenciador } = corrida(chaveDe);
      Object.assign(mensagem, { reenvioExplicito: true });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(gerenciador.query).toHaveBeenCalledWith(expect.stringContaining('pg_advisory_xact_lock'), expect.any(Array));
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('enviado');
    });

    it('controle A → B → A: a última saída é de outra versão; o aviso atual sai', async () => {
      const { processador, mensagem, email } = corrida(() => `chave:tenant-1:consulta-1:agendamento:${'b'.repeat(64)}`);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('enviado');
    });

    it('R4-691-39 (rodada 24): automático que pega o lock antes do explícito pendente do mesmo aviso não sai', async () => {
      const contexto = prepararAviso('agendamento', 'pendente');
      const { processador, mensagem, email, repositorioMensagens } = contexto;
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) => {
        const where = (consulta as { where: Record<string, unknown> | Record<string, unknown>[] }).where;
        // Nenhuma saída ainda; só a solicitação explícita T3 pendente com a mesma chave.
        return !Array.isArray(where) && where.reenvioExplicito === true
          ? [{ ...explicitoDe(mensagem), status: 'pendente' }] : [];
      });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('cancelado');
      // R4-691-51: a explícita ainda não saiu; o motivo não diz que houve entrega.
      expect(mensagem.erro).toBe('aviso_explicito_pendente');
      const explicita = repositorioMensagens.find.mock.calls.map(([consulta]) => (consulta as { where: unknown }).where)
        .find((where) => !Array.isArray(where) && (where as Record<string, unknown>).reenvioExplicito === true) as Record<string, unknown>;
      expect(explicita).toEqual(expect.objectContaining({
        tenantId: 'tenant-1', avisoConsultaId: 'consulta-1', canalId: 'canal-1', chaveAvisoLogico: chaveDe(mensagem)
      }));
      expect((explicita.status as { value: string[] }).value).toEqual(['pendente', 'processando']);
    });

    it('R4-691-51: explícito pendente com template já ultrapassado não cala o automático vigente', async () => {
      const { processador, mensagem, email, repositorioMensagens } = prepararAviso('agendamento', 'pendente');
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, unknown>;
      const obsoleto = { ...explicitoDe(mensagem), status: 'pendente',
        conteudoCriptografado: Buffer.from(JSON.stringify({ ...conteudo, revisaoTemplate: 'revisao-anterior' })) };
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) =>
        Array.isArray((consulta as { where: unknown }).where) ? [] : [obsoleto]);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(mensagem.status).toBe('enviado');
    });

    it('R4-691-51/54: explícito pendente cujo próprio template não existe mais não cala o automático', async () => {
      const { processador, mensagem, email, repositorioMensagens } = prepararAviso('agendamento', 'pendente');
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) =>
        Array.isArray((consulta as { where: unknown }).where) ? []
          : [{ ...explicitoDe(mensagem), templateId: 'template-antigo', status: 'pendente' }]);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    for (const caso of ['editado', 'removido'] as const) {
      it(`R4-691-52: template ${caso} durante a espera do lock de envio: o aviso não sai com a revisão anterior`, async () => {
        const { processador, mensagem, email, gerenciador, repositorioTemplates, template } = prepararAviso('agendamento', 'pendente');
        gerenciador.query.mockImplementation(async (sql: string) => {
          if (sql.includes('pg_advisory_xact_lock')) {
            repositorioTemplates.findOne.mockResolvedValue(
              caso === 'removido' ? null : { ...template, conteudo: { idioma: 'en_US' } });
          }
          return [];
        });
        await processador.processarMensagem('tenant-1', mensagem.id);
        expect(email.enviar).not.toHaveBeenCalled();
        expect(mensagem.status).toBe('cancelado');
        expect(mensagem.erro).toBe('template_alterado');
      });
    }

    it('R4-691-52 (rodada 26): aprovação do WhatsApp revogada durante a espera do lock não chama o provedor', async () => {
      const { processador, mensagem, email, canal, gerenciador, repositorioTemplates, template, adaptadorPlaceholder } = prepararAviso('agendamento', 'pendente');
      canal.tipo = 'whatsapp';
      gerenciador.query.mockImplementation(async (sql: string) => {
        // Mesmo nome, código e conteúdo (mesma revisão): só a aprovação muda.
        if (sql.includes('pg_advisory_xact_lock')) repositorioTemplates.findOne.mockResolvedValue({ ...template, aprovado: false });
        return [];
      });
      // Mesma regra da checagem inicial: falha operacional (o erro sobe para o retry quando propagado).
      await expect(processador.processarMensagem('tenant-1', mensagem.id, { propagarErro: false })).resolves.toBeUndefined();
      expect(adaptadorPlaceholder.enviar).not.toHaveBeenCalled();
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('falhou');
      expect(mensagem.erro).toBe('Template WhatsApp não aprovado para envio.');
      expect(mensagem.tentativaExternaEm).toBeUndefined();
    });

    it('R4-691-52 (rodada 26, controle): WhatsApp ainda aprovado depois do lock sai', async () => {
      const { processador, mensagem, canal, adaptadorPlaceholder } = prepararAviso('agendamento', 'pendente');
      canal.tipo = 'whatsapp';
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, unknown>;
      mensagem.conteudoCriptografado = Buffer.from(JSON.stringify({ ...conteudo, destino: '5500000000000' }));
      adaptadorPlaceholder.enviar.mockResolvedValue({ id: 'provedor-1' });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(adaptadorPlaceholder.enviar).toHaveBeenCalledTimes(1);
    });

    it('R4-691-54: explícito pendente válido com outro template (selecionado antes) também cala o automático', async () => {
      const { processador, mensagem, email, repositorioMensagens, repositorioTemplates, template } = prepararAviso('agendamento', 'pendente');
      const outro = { ...template, id: 'template-2', nome: 'Outro modelo' };
      repositorioTemplates.findOne.mockImplementation(async (consulta?: { where?: { id?: string } }) =>
        consulta?.where?.id === 'template-2' ? outro : template);
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, unknown>;
      const t3 = { ...explicitoDe(mensagem), templateId: 'template-2', status: 'pendente',
        conteudoCriptografado: Buffer.from(JSON.stringify({ ...conteudo, revisaoTemplate: revisaoTemplateMensagem(outro as never) })) };
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) =>
        Array.isArray((consulta as { where: unknown }).where) ? [] : [t3]);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.erro).toBe('aviso_explicito_pendente');
    });

    it('R4-691-54: explícito válido fora da primeira página de candidatos também cala o automático', async () => {
      const { processador, mensagem, email, repositorioMensagens } = prepararAviso('agendamento', 'pendente');
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, unknown>;
      const obsoletos = Array.from({ length: 20 }, (_, i) => ({ ...explicitoDe(mensagem), id: `a-obsoleto-${String(i).padStart(2, '0')}`,
        status: 'pendente', conteudoCriptografado: Buffer.from(JSON.stringify({ ...conteudo, revisaoTemplate: 'revisao-anterior' })) }));
      const valido = { ...explicitoDe(mensagem), id: 'b-valido', status: 'pendente' };
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) =>
        ehBuscaExplicita(consulta) ? paginaSimulada([...obsoletos, valido], consulta) : []);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.erro).toBe('aviso_explicito_pendente');
    });

    it('R4-691-54 (rodada 27): obsoleto da primeira página cancelado durante a busca não faz pular o explícito válido', async () => {
      const { processador, mensagem, email, repositorioMensagens } = prepararAviso('agendamento', 'pendente');
      const conteudo = JSON.parse(mensagem.conteudoCriptografado!.toString('utf8')) as Record<string, unknown>;
      const obsoletos = Array.from({ length: 20 }, (_, i) => ({ ...explicitoDe(mensagem), id: `a-obsoleto-${String(i).padStart(2, '0')}`,
        status: 'pendente', conteudoCriptografado: Buffer.from(JSON.stringify({ ...conteudo, revisaoTemplate: 'revisao-anterior' })) }));
      const valido = { ...explicitoDe(mensagem), id: 'b-valido', status: 'pendente' };
      let conjunto = [...obsoletos, valido];
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) => {
        if (!ehBuscaExplicita(consulta)) return [];
        const pagina = paginaSimulada(conjunto, consulta);
        // A conferência de outro reprocessamento (fora do advisory lock) cancela um item já lido da primeira página.
        conjunto = conjunto.filter((linha) => linha.id !== 'a-obsoleto-00');
        return pagina;
      });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.erro).toBe('aviso_explicito_pendente');
    });

    it('R4-691-52 (rodada 27): aprovação do WhatsApp revogada durante a busca de explícitos não chama o provedor', async () => {
      const { processador, mensagem, email, canal, repositorioMensagens, repositorioTemplates, template, adaptadorPlaceholder } = prepararAviso('agendamento', 'pendente');
      canal.tipo = 'whatsapp';
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) => {
        if (ehBuscaExplicita(consulta)) repositorioTemplates.findOne.mockResolvedValue({ ...template, aprovado: false });
        return [];
      });
      await expect(processador.processarMensagem('tenant-1', mensagem.id, { propagarErro: false })).resolves.toBeUndefined();
      expect(adaptadorPlaceholder.enviar).not.toHaveBeenCalled();
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('falhou');
      expect(mensagem.erro).toBe('Template WhatsApp não aprovado para envio.');
      expect(mensagem.tentativaExternaEm).toBeUndefined();
    });

    it('R4-691-52 (rodada 27): template editado durante a busca de explícitos não sai com a revisão anterior', async () => {
      const { processador, mensagem, email, repositorioMensagens, repositorioTemplates, template } = prepararAviso('agendamento', 'pendente');
      repositorioMensagens.find.mockImplementation(async (consulta: unknown) => {
        if (ehBuscaExplicita(consulta)) repositorioTemplates.findOne.mockResolvedValue({ ...template, conteudo: { idioma: 'en_US' } });
        return [];
      });
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).not.toHaveBeenCalled();
      expect(mensagem.status).toBe('cancelado');
      expect(mensagem.erro).toBe('template_alterado');
    });

    it('R4-691-52 (controle): template igual depois do lock; o adaptador recebe o template relido', async () => {
      const { processador, mensagem, email, repositorioTemplates, template } = prepararAviso('agendamento', 'pendente');
      const relido = { ...template };
      repositorioTemplates.findOne.mockResolvedValue(relido);
      await processador.processarMensagem('tenant-1', mensagem.id);
      const [[envio]] = email.enviar.mock.calls as unknown as [[{ template: unknown }]];
      expect(envio.template).toBe(relido);
    });

    it('R4-691-39 (rodada 24, controle): o explícito não se cala diante de outro explícito nem do automático pendente', async () => {
      const { processador, mensagem, email, repositorioMensagens } = prepararAviso('agendamento', 'pendente');
      Object.assign(mensagem, { reenvioExplicito: true });
      repositorioMensagens.find.mockResolvedValue([{ id: 'mensagem-3', chaveAvisoLogico: chaveDe(mensagem), status: 'pendente' }]);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
    });

    for (const explicito of [false, true]) {
      for (const estado of ['DELETION_PENDING', 'DELETED']) {
        it(`R4-691-45 (rodada 24): ficha em ${estado} durante a espera do lock de envio (${explicito ? 'explícito' : 'automático'}) não sai`, async () => {
          const { processador, mensagem, email, gerenciador, paciente } = prepararAviso('agendamento', 'pendente');
          Object.assign(mensagem, { reenvioExplicito: explicito });
          gerenciador.query.mockImplementation(async (sql: string) => {
            if (sql.includes('pg_advisory_xact_lock')) paciente.statusCicloVida = estado;
            return [];
          });
          await processador.processarMensagem('tenant-1', mensagem.id);
          expect(email.enviar).not.toHaveBeenCalled();
          expect(mensagem.status).toBe('cancelado');
          expect(mensagem.erro).toBe('ficha_indisponivel');
        });
      }
    }

    it('controle: mensagem sem marca de aviso não toma o lock nem consulta outras saídas', async () => {
      const email = { enviar: jest.fn(async () => ({ id: 'provedor-1' })) };
      const { processador, mensagem, gerenciador, repositorioMensagens } = criarProcessador(email);
      await processador.processarMensagem('tenant-1', mensagem.id);
      expect(email.enviar).toHaveBeenCalledTimes(1);
      expect(gerenciador.query).not.toHaveBeenCalled();
      expect(repositorioMensagens.find).not.toHaveBeenCalled();
    });
  });

  it('conteúdo ilegível de mensagem ligada a consulta não é enviado às cegas', async () => {
    const { processador, mensagem, email } = prepararAviso('agendamento', 'pendente');
    mensagem.conteudoCriptografado = Buffer.from('nao-json');
    await processador.processarMensagem('tenant-1', mensagem.id);
    expect(email.enviar).not.toHaveBeenCalled();
    expect(mensagem.erro).toBe('conteudo_ilegivel');
  });
});
