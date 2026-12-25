import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { GenericContainer, StartedTestContainer, Wait } from 'testcontainers';
import { DataSource } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { travarConsultaComFicha } from '../../agenda/aplicacao/ficha-da-consulta';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { ConsentimentoLgpdOrm } from '../../../infraestrutura/lgpd/consentimento-lgpd.orm';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { EVENTO_CONFERIR_COPIA, ProcessadorCopiasAnexo } from '../../mobile/aplicacao/processador-copias-anexo';
import { ServicoMobile } from '../../mobile/aplicacao/servico-mobile';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { AcompanhanteOrm } from '../../mobile/infraestrutura/acompanhante.orm';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { LogDiarioRapidoOrm } from '../../mobile/infraestrutura/log-diario-rapido.orm';
import { ServicoOperacoes } from '../../operacoes/aplicacao/servico-operacoes';
import { ServicoQuestionarios } from '../../questionarios/aplicacao/servico-questionarios';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { TERMO_GESTACAO } from '../dominio/contexto-gestacional';
import { ConsentimentoGestacaoOrm } from '../infraestrutura/consentimento-gestacao.orm';
import { ConversaPortalPacienteOrm, MensagemPortalPacienteOrm } from '../infraestrutura/conversa-portal-paciente.orm';
import { EvolucaoFotograficaArquivoOrm } from '../infraestrutura/evolucao-fotografica-arquivo.orm';
import { GestacaoPacienteOrm } from '../infraestrutura/gestacao-paciente.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { ServicoConversaPortalPaciente } from './servico-conversa-portal-paciente';
import { ServicoGestacoesPaciente } from './servico-gestacoes-paciente';
import { ServicoPortalPaciente } from './servico-portal-paciente';

/**
 * CV-02b lote 4: a disputa entre eliminar a ficha e gravar pelo portal, e o SQL dos filtros, só existem no banco.
 * Storage e antimalware são falsos e em memória; as tabelas vêm das entidades (`synchronize`) e a conexão é a do
 * dono: isolamento por tenant e RLS têm prova própria nas suítes de RLS.
 */
const executar = process.env.RLS_TESTCONTAINERS === 'true';
(executar ? describe : describe.skip)('Portal e anexos contra a eliminação da ficha (PostgreSQL descartável)', () => {
  const ESTADOS = ['ACTIVE', 'ARCHIVED', 'RETENTION_HELD', 'DELETION_PENDING', 'DELETED'] as const;
  const VISIVEIS = ['ACTIVE', 'ARCHIVED', 'RETENTION_HELD', 'DELETION_PENDING'];
  const criptografia = new CriptografiaDadosSensiveis();
  const PENDENTE = 'pendentes/anexo';
  let container: StartedTestContainer;
  let outra: Client;
  let fonte: DataSource;
  let executor: ExecutorTenant;
  let tenantId: string;
  let fichas: Record<string, { id: string; usuarioId: string }>;
  let objetos: Set<string>;
  let duranteInspecao: () => Promise<void>;
  let duranteAntimalware: () => Promise<void>;
  let duranteExclusao: () => Promise<void>;

  beforeAll(async () => {
    container = await new GenericContainer('postgres:15-alpine')
      .withEnvironment({ POSTGRES_USER: 'owner', POSTGRES_PASSWORD: 'owner-synthetic', POSTGRES_DB: 'portal_ciclo_test' })
      .withExposedPorts(5432)
      .withWaitStrategy(Wait.forLogMessage(/database system is ready to accept connections/i, 2))
      .start();
    const conexao = { host: container.getHost(), port: container.getMappedPort(5432), database: 'portal_ciclo_test' };
    outra = new Client({ ...conexao, user: 'owner', password: 'owner-synthetic' });
    await outra.connect();
    fonte = new DataSource({
      type: 'postgres', ...conexao, username: 'owner', password: 'owner-synthetic', synchronize: true, logging: false,
      entities: [PacienteOrm, ArquivoMidiaOrm, EvolucaoFotograficaArquivoOrm, LogDiarioRapidoOrm, AcompanhanteOrm, EnvioQuestionarioOrm,
        RespostaCheckinOrm, ConversaPortalPacienteOrm, MensagemPortalPacienteOrm, ConsentimentoLgpdOrm, GestacaoPacienteOrm, ConsentimentoGestacaoOrm, AgendaConsultaOrm,
        OutboxEventoOrm, ProfissionalOrm],
      extra: { max: 4, statement_timeout: 5000 }
    });
    await fonte.initialize();
    executor = new ExecutorTenant(fonte);
  }, 60000);

  afterAll(async () => {
    if (fonte?.isInitialized) await fonte.destroy();
    await outra?.end();
    await container?.stop();
  }, 30000);

  beforeEach(async () => {
    tenantId = randomUUID();
    objetos = new Set([PENDENTE]);
    falhaExclusao = false;
    duranteInspecao = duranteAntimalware = duranteExclusao = async () => undefined;
    fichas = {};
    for (const estado of ESTADOS) {
      fichas[estado] = { id: randomUUID(), usuarioId: randomUUID() };
      await fonte.getRepository(PacienteOrm).save({
        ...fichas[estado], tenantId, profissionalResponsavelId: randomUUID(), nomeCriptografado: criptografia.criptografar('Ficha sintética'),
        statusCicloVida: estado, buscaHashes: [], statusAdesao: 'ativo'
      } as never);
    }
  });

  const paciente = (estado: string) => ({ tenantId, usuarioId: fichas[estado].usuarioId, papel: 'Patient', emailHash: 'sintetico', permissoes: [] }) as never;
  const superAdmin = () => ({ tenantId, usuarioId: randomUUID(), papel: 'SuperAdmin', emailHash: 'sintetico', permissoes: ['pacientes.ler', 'comunicacoes.mensagens.ler', 'comunicacoes.mensagens.enviar'] }) as never;
  const estadosDe = (ids: string[]) => ESTADOS.filter((estado) => ids.includes(fichas[estado].id));
  const statusDaFicha = async () => (await fonte.getRepository(PacienteOrm).findOneByOrFail({ id: fichas.ACTIVE.id })).statusCicloVida;

  let falhaExclusao: boolean;
  const armazenamentoFalso = () => ({
      bucket: 'bucket-sintetico',
      criarUploadAssinado: async () => 'https://upload.example/sintetico',
      promoverObjeto: async (_bucket: string, _origem: string, destino: string) => { objetos.add(destino); },
      inspecionarObjeto: async () => {
        await duranteInspecao();
        return { tamanhoBytes: 10, mimeType: 'application/pdf', hashConteudo: 'hash-sintetico', conteudo: Buffer.from('%PDF-1.7') };
      },
      excluirObjeto: async (_bucket: string, chave: string) => { objetos.delete(chave); },
      excluirObjetoVerificado: async (_bucket: string, chave: string) => { objetos.delete(chave); await duranteExclusao(); },
      excluirTodasAsVersoes: async (_bucket: string, chave: string) => {
        if (falhaExclusao) throw new Error('storage indisponivel');
        objetos.delete(chave);
        await duranteExclusao();
      }
  });
  function mobile(exec: unknown = executor) {
    return new ServicoMobile(exec as ExecutorTenant, criptografia, {} as never, armazenamentoFalso() as never,
      { checarLimite: async () => ({ permitido: true, restante: null }) } as never,
      { garantirConteudoLimpo: () => duranteAntimalware() } as never);
  }
  async function criarAnexo(estado = 'ACTIVE', status = 'pendente') {
    const id = randomUUID();
    await fonte.getRepository(ArquivoMidiaOrm).save({ id, tenantId, pacienteId: fichas[estado].id, tipo: 'documento', categoria: 'documento',
      bucket: 'bucket-sintetico', chaveObjeto: PENDENTE, mimeType: 'application/pdf', tamanhoBytes: '10', status, metadados: {} } as never);
    return id;
  }
  const anexoGravado = (id: string) => fonte.getRepository(ArquivoMidiaOrm).findOneByOrFail({ id });

  /** A mesma ordem de `solicitarEliminacaoDadosLgpd`: trava a ficha, apaga as conversas e marca DELETED. */
  async function iniciarEliminacao() {
    await outra.query('begin');
    await outra.query('select id from pacientes where id = $1 for update', [fichas.ACTIVE.id]);
    await outra.query('delete from conversas_portal_paciente where paciente_id = $1', [fichas.ACTIVE.id]);
    await outra.query("update pacientes set status_ciclo_vida = 'DELETED' where id = $1", [fichas.ACTIVE.id]);
  }
  /** Inicia a escrita com a eliminação aberta, espera o banco mostrar a sessão bloqueada e só então confirma. */
  async function disputar(escrita: () => Promise<unknown>) {
    await iniciarEliminacao();
    const resultado = escrita().then((valor) => ({ valor }), (erro) => ({ erro }));
    try {
      await esperarBloqueio();
    } finally {
      await outra.query('commit');
    }
    return resultado;
  }
  async function esperarBloqueio() {
    const { rows: [{ pid }] } = await outra.query('select pg_backend_pid() as pid');
    for (let tentativa = 0; tentativa < 100; tentativa++) {
      const [{ total }] = await fonte.query('select count(*)::int as total from pg_stat_activity where $1 = any(pg_blocking_pids(pid))', [pid]);
      if (total > 0) return;
      await new Promise((resolver) => setTimeout(resolver, 20));
    }
    throw new Error('A escrita não esperou o lock da ficha.');
  }

  it('anexo: ficha eliminada durante a inspeção não ganha arquivo e a cópia da tentativa é apagada', async () => {
    const id = await criarAnexo();
    duranteInspecao = async () => { await iniciarEliminacao(); await outra.query('commit'); };
    await expect(mobile().confirmarUploadMidia(tenantId, id, paciente('ACTIVE'))).rejects.toMatchObject({ status: 404 });
    expect(await anexoGravado(id)).toMatchObject({ status: 'pendente', chaveObjeto: PENDENTE });
    expect([...objetos]).toEqual([PENDENTE]);
  });

  it('anexo: a gravação final espera a eliminação em andamento e recusa', async () => {
    const id = await criarAnexo();
    let liberar!: () => void, chegou!: () => void;
    const noAntimalware = new Promise<void>((resolver) => { chegou = resolver; });
    duranteAntimalware = () => { chegou(); return new Promise<void>((resolver) => { liberar = resolver; }); };
    const confirmacao = mobile().confirmarUploadMidia(tenantId, id, paciente('ACTIVE'));
    await noAntimalware;
    const resultado = await disputar(() => { liberar(); return confirmacao; });
    expect(resultado).toMatchObject({ erro: { status: 404 } });
    expect(await anexoGravado(id)).toMatchObject({ status: 'pendente', chaveObjeto: PENDENTE });
    expect([...objetos]).toEqual([PENDENTE]);
  }, 15000);

  it('anexo: com a gravação em andamento, a eliminação não pega a ficha antes do commit', async () => {
    const id = await criarAnexo();
    const disputas: unknown[] = [];
    const comDisputa = { executar: (tenant: string, operacao: (gerenciador: unknown) => Promise<unknown>) => executor.executar(tenant, async (gerenciador) => {
      const resultado = await operacao(gerenciador);
      disputas.push(await outra.query('select id from pacientes where id = $1 for update nowait', [fichas.ACTIVE.id]).catch((erro) => erro));
      return resultado;
    }) };
    await expect(mobile(comDisputa).confirmarUploadMidia(tenantId, id, paciente('ACTIVE'))).resolves.toMatchObject({ status: 'confirmado' });
    expect(disputas).toHaveLength(2);
    for (const disputa of disputas) expect(disputa).toMatchObject({ code: '55P03' });
  }, 15000);

  it('anexo: exclusão contra confirmação concorrente não apaga nem esconde o arquivo publicado', async () => {
    const id = await criarAnexo();
    const confirmacoes: unknown[] = [];
    duranteExclusao = async () => { confirmacoes.push(await mobile().confirmarUploadMidia(tenantId, id, superAdmin())); };
    await expect(mobile().excluirArquivoMidia(tenantId, id, superAdmin())).rejects.toMatchObject({ status: 409 });
    expect(confirmacoes).toMatchObject([{ status: 'confirmado' }]);
    const gravado = await anexoGravado(id);
    expect(gravado.status).toBe('confirmado');
    expect([...objetos]).toEqual([gravado.chaveObjeto]);
  });

  it('R4-742-01: reserva vencida confirmada enquanto a expiração esperava a linha continua publicada', async () => {
    const id = await criarAnexo();
    await fonte.query("update arquivos_midia set criado_em = now() - interval '25 hours' where id = $1", [id]);
    objetos.add('confirmados/vencedora');
    await outra.query('begin');
    await outra.query("update arquivos_midia set status = 'confirmado', chave_objeto = 'confirmados/vencedora' where id = $1", [id]);
    const reserva = mobile().solicitarUploadMidia(tenantId, { pacienteId: fichas.ACTIVE.id, tipo: 'documento', mimeType: 'application/pdf', tamanhoBytes: 10 } as never, superAdmin());
    try {
      await esperarBloqueio();
    } finally {
      await outra.query('commit');
    }
    await reserva;
    expect(await anexoGravado(id)).toMatchObject({ status: 'confirmado', chaveObjeto: 'confirmados/vencedora', excluidoEm: null });
    expect([...objetos]).toEqual([PENDENTE, 'confirmados/vencedora']);
  }, 15000);

  it('R4-742-02: cópia que não pôde ser apagada fica registrada e a conferência a remove depois, sem tocar a publicada', async () => {
    const eventos = fonte.getRepository(OutboxEventoOrm);
    const processador = new ProcessadorCopiasAnexo({} as never, executor, armazenamentoFalso() as never);
    const conferir = (minutos: number) => processador.processarTenant(tenantId, new Date(Date.now() + minutos * 60_000));
    const id = await criarAnexo();
    duranteAntimalware = async () => { throw new Error('conteudo recusado'); };
    falhaExclusao = true;
    await expect(mobile().confirmarUploadMidia(tenantId, id, superAdmin())).rejects.toThrow('conteudo recusado');
    const orfa = [...objetos].find((chave) => chave.startsWith('confirmados/'))!;
    expect(await eventos.findOneByOrFail({ tenantId })).toMatchObject({ status: 'pendente', payload: { arquivoId: id, chaveObjeto: orfa } });

    await conferir(1); // cedo demais: a tentativa ainda poderia estar em andamento
    expect(await eventos.findOneByOrFail({ tenantId })).toMatchObject({ status: 'pendente', tentativas: 0 });
    await conferir(11); // storage ainda fora: falha visível, sem perder a chave
    expect(await eventos.findOneByOrFail({ tenantId })).toMatchObject({ status: 'falhou', tentativas: 1, erro: 'exclusao_nao_confirmada' });
    expect(objetos).toContain(orfa);

    falhaExclusao = false;
    duranteAntimalware = async () => undefined;
    const publicado = await criarAnexo();
    await mobile().confirmarUploadMidia(tenantId, publicado, superAdmin());
    const { chaveObjeto } = await anexoGravado(publicado);
    // Mesmo que o encerramento da vencedora se perdesse, a conferência reconhece a chave publicada.
    await fonte.query("update outbox_eventos set status = 'pendente', processado_em = null where payload->>'chaveObjeto' = $1", [chaveObjeto]);
    await conferir(80);
    expect(objetos).not.toContain(orfa);
    expect(objetos).toContain(chaveObjeto);
    expect(await eventos.countBy({ tenantId, status: 'processado' })).toBe(1);

    // R4-742-07: a escrita que o storage só concluiu depois da primeira remoção também sai.
    objetos.add(orfa);
    await conferir(100); // dentro do intervalo entre conferências
    expect(objetos).toContain(orfa);
    await conferir(150);
    expect(objetos).not.toContain(orfa);
    expect(await eventos.countBy({ tenantId, status: 'processando' })).toBe(1);
    await conferir(25 * 60);
    expect(await eventos.countBy({ tenantId, status: 'processado' })).toBe(2);
    expect(objetos).toContain(chaveObjeto);
  });

  it('R4-742-09: reprocessar em Operações repete a conferência já, sem reabrir a publicação', async () => {
    const eventos = fonte.getRepository(OutboxEventoOrm);
    const processador = new ProcessadorCopiasAnexo({} as never, executor, armazenamentoFalso() as never);
    const id = await criarAnexo();
    falhaExclusao = true;
    duranteAntimalware = async () => {
      // A conferência recolhe a tentativa, falha, e a operação manda reprocessar enquanto a confirmação ainda roda.
      await processador.processarTenant(tenantId, new Date(Date.now() + 11 * 60_000));
      const { id: eventoId, status } = await eventos.findOneByOrFail({ tenantId });
      expect(status).toBe('falhou');
      await new ServicoOperacoes(executor, {} as never, {} as never, {} as never, {} as never).reprocessarOutbox(tenantId, eventoId);
    };
    await expect(mobile().confirmarUploadMidia(tenantId, id, superAdmin())).rejects.toMatchObject({ status: 409 });
    expect(await anexoGravado(id)).toMatchObject({ status: 'pendente', chaveObjeto: PENDENTE });
    falhaExclusao = false;
    await processador.processarTenant(tenantId, new Date(Date.now() + 12 * 60_000));
    expect([...objetos]).toEqual([PENDENTE]);
    expect(await eventos.findOneByOrFail({ tenantId })).toMatchObject({ status: 'processando', tentativas: 2 });
  });

  it.each([['falha', 'sucesso'], ['sucesso', 'falha']])('R4-742-11: conferência atrasada que termina em %s não decide pela nova, que termina em %s', async (atrasada, nova) => {
    const eventos = fonte.getRepository(OutboxEventoOrm);
    const id = randomUUID();
    await eventos.save({ id, tenantId, tipo: EVENTO_CONFERIR_COPIA, status: 'pendente', payload: { bucket: 'balde', chaveObjeto: `confirmados/${tenantId}/sintetica` } } as never);
    const terminar = (resultado: string) => { if (resultado === 'falha') throw new Error('storage fora'); };
    let liberar!: () => void, chegou!: () => void;
    const noStorage = new Promise<void>((resolver) => { chegou = resolver; });
    const excluirTodasAsVersoes = jest.fn()
      .mockImplementationOnce(async () => { chegou(); await new Promise<void>((resolver) => { liberar = resolver; }); terminar(atrasada); })
      .mockImplementationOnce(async () => terminar(nova));
    const processador = new ProcessadorCopiasAnexo({} as never, executor, { excluirTodasAsVersoes } as never);
    const em = (horas: number) => new Date(Date.now() + horas * 3_600_000);
    const primeira = processador.processarTenant(tenantId, em(25));
    await noStorage;
    await processador.processarTenant(tenantId, em(26.5)); // a primeira passou de uma hora: outra rodada assume e termina antes
    const esperado = { status: nova === 'falha' ? 'falhou' : 'processado', erro: nova === 'falha' ? 'exclusao_nao_confirmada' : null, tentativas: 2 };
    expect(await eventos.findOneByOrFail({ id })).toMatchObject(esperado);
    liberar();
    await primeira;
    expect(await eventos.findOneByOrFail({ id })).toMatchObject(esperado);
  });

  it('R4-742-11: a conferência atrasada não conclui enquanto a nova ainda apaga as versões', async () => {
    const eventos = fonte.getRepository(OutboxEventoOrm);
    const id = randomUUID();
    await eventos.save({ id, tenantId, tipo: EVENTO_CONFERIR_COPIA, status: 'pendente', payload: { bucket: 'balde', chaveObjeto: `confirmados/${tenantId}/sintetica` } } as never);
    const liberar: Array<(ok: boolean) => void> = [];
    const excluirTodasAsVersoes = jest.fn(() => new Promise<void>((resolver, rejeitar) => { liberar.push((ok) => ok ? resolver() : rejeitar(new Error('storage fora'))); }));
    const processador = new ProcessadorCopiasAnexo({} as never, executor, { excluirTodasAsVersoes } as never);
    const rodada = async (horas: number, chamadas: number) => {
      const fim = processador.processarTenant(tenantId, new Date(Date.now() + horas * 3_600_000));
      while (excluirTodasAsVersoes.mock.calls.length < chamadas) await new Promise((resolver) => setTimeout(resolver, 10));
      return { fim };
    };
    const primeira = await rodada(25, 1);
    const segunda = await rodada(26.5, 2);
    liberar[0](false);
    await primeira.fim;
    expect(await eventos.findOneByOrFail({ id })).toMatchObject({ status: 'processando' });
    liberar[1](true);
    await segunda.fim;
    expect(await eventos.findOneByOrFail({ id })).toMatchObject({ status: 'processado', erro: null });
  });

  it('R4-742-02: tentativa parada que a conferência recolheu não publica a chave apagada', async () => {
    const id = await criarAnexo();
    const processador = new ProcessadorCopiasAnexo({} as never, executor, armazenamentoFalso() as never);
    duranteAntimalware = () => processador.processarTenant(tenantId, new Date(Date.now() + 11 * 60_000));
    await expect(mobile().confirmarUploadMidia(tenantId, id, superAdmin())).rejects.toMatchObject({ status: 409 });
    expect(await anexoGravado(id)).toMatchObject({ status: 'pendente', chaveObjeto: PENDENTE });
    expect([...objetos]).toEqual([PENDENTE]);
  });

  it.each(['DELETED', 'transferida'])('R4-742-03: ficha %s entre a prova do usuário e a busca dos dependentes não vaza na listagem', async (mudanca) => {
    const profissional = { id: randomUUID(), usuarioId: randomUUID() };
    await fonte.getRepository(ProfissionalOrm).save({ ...profissional, tenantId, nomeCriptografado: criptografia.criptografar('Profissional sintético') } as never);
    await fonte.getRepository(PacienteOrm).update({ id: fichas.ACTIVE.id }, { profissionalResponsavelId: profissional.id });
    await criarAnexo('ACTIVE', 'confirmado');
    await fonte.getRepository(LogDiarioRapidoOrm).save({ id: randomUUID(), tenantId, pacienteId: fichas.ACTIVE.id, tipo: 'humor', valorCriptografado: criptografia.criptografar('{}'), registradoEm: new Date() } as never);
    await fonte.getRepository(AcompanhanteOrm).save({ id: randomUUID(), tenantId, pacienteId: fichas.ACTIVE.id, nomeCriptografado: criptografia.criptografar('Pessoa sintética'), pinHash: 'sintetico', ativo: true } as never);
    const equipe = { ...(superAdmin() as object), papel: 'Professional', usuarioId: profissional.usuarioId } as never;
    const dependentes: unknown[] = [ArquivoMidiaOrm, LogDiarioRapidoOrm, AcompanhanteOrm];
    // Muda a ficha imediatamente antes da busca dos dependentes, depois de qualquer consulta à ficha.
    const comMudanca = { executar: (tenant: string, operacao: (gerenciador: unknown) => Promise<unknown>) => executor.executar(tenant, (gerenciador) => operacao({
      query: gerenciador.query.bind(gerenciador),
      getRepository: (entidade: never) => {
        const repositorio = gerenciador.getRepository(entidade) as unknown as { find: (opcoes: unknown) => Promise<unknown[]> };
        if (!dependentes.includes(entidade)) return repositorio;
        return { find: async (opcoes: unknown) => {
          await outra.query(mudanca === 'DELETED' ? "update pacientes set status_ciclo_vida = 'DELETED' where id = $1"
            : 'update pacientes set profissional_responsavel_id = gen_random_uuid() where id = $1', [fichas.ACTIVE.id]);
          return repositorio.find(opcoes);
        } };
      }
    })) };
    const papeis = mudanca === 'DELETED' ? [equipe, superAdmin(), paciente('ACTIVE')] : [equipe];
    for (const usuario of papeis) {
      for (const listar of [(s: ServicoMobile) => s.listarDiarioRapido(tenantId, usuario), (s: ServicoMobile) => s.listarAcompanhantes(tenantId, usuario),
        (s: ServicoMobile) => s.listarArquivosMidia(tenantId, usuario), (s: ServicoMobile) => s.listarArquivosMidia(tenantId, usuario, fichas.ACTIVE.id)]) {
        await fonte.getRepository(PacienteOrm).update({ id: fichas.ACTIVE.id }, { statusCicloVida: 'ACTIVE', profissionalResponsavelId: profissional.id });
        await expect(listar(mobile())).resolves.toHaveLength(1);
        await expect(listar(mobile(comMudanca))).resolves.toEqual([]);
      }
    }
  }, 20000);

  it('consulta (backlog do lote 2): cancelar espera a eliminação travando a ficha antes da consulta e recusa', async () => {
    const consultaId = randomUUID();
    await fonte.getRepository(AgendaConsultaOrm).save({ id: consultaId, tenantId, pacienteId: fichas.ACTIVE.id, titulo: 'Consulta sintética', status: 'agendada',
      inicioEm: new Date(), fimEm: new Date() } as never);
    await iniciarEliminacao();
    const cancelamento = executor.executar(tenantId, (gerenciador) => travarConsultaComFicha(gerenciador, tenantId, consultaId, { finalidade: 'cancelamento' }))
      .catch((erro) => erro);
    try {
      await esperarBloqueio();
      // Quem espera a ficha ainda não segura a consulta: a eliminação poderia alterá-la sem deadlock.
      await outra.query('select id from agenda_consultas where id = $1 for update nowait', [consultaId]);
    } finally {
      await outra.query('commit');
    }
    await expect(cancelamento).resolves.toMatchObject({ status: 404 });
  }, 15000);

  it('listagens do app: nenhum papel recebe registro de ficha eliminada', async () => {
    for (const estado of ESTADOS) {
      await criarAnexo(estado, 'confirmado');
      await fonte.getRepository(LogDiarioRapidoOrm).save({ id: randomUUID(), tenantId, pacienteId: fichas[estado].id, tipo: 'humor',
        valorCriptografado: criptografia.criptografar('{}'), registradoEm: new Date() } as never);
    }
    const [arquivos, diarios] = [await mobile().listarArquivosMidia(tenantId, superAdmin()), await mobile().listarDiarioRapido(tenantId, superAdmin())];
    expect(estadosDe(arquivos.map((item) => item.pacienteId))).toEqual(VISIVEIS);
    expect(estadosDe(diarios.map((item) => item.pacienteId))).toEqual(VISIVEIS);
    await expect(mobile().listarArquivosMidia(tenantId, paciente('DELETION_PENDING'))).resolves.toHaveLength(1);
    await expect(mobile().listarArquivosMidia(tenantId, paciente('DELETED'))).rejects.toMatchObject({ status: 403 });
  });

  it('conversa: resposta da equipe durante a eliminação dá 404 e não deixa mensagem órfã', async () => {
    const conversaId = randomUUID();
    await fonte.getRepository(ConversaPortalPacienteOrm).save({ id: conversaId, tenantId, pacienteId: fichas.ACTIVE.id, profissionalResponsavelId: randomUUID(),
      status: 'aguardando_clinica', ultimaMensagemEm: new Date(), criadoEm: new Date(), atualizadoEm: new Date() } as never);
    const servico = new ServicoConversaPortalPaciente(executor, criptografia);
    await expect(disputar(() => servico.responderEquipe(tenantId, superAdmin(), conversaId, 'Resposta sintética')))
      .resolves.toMatchObject({ erro: { status: 404, message: 'Conversa não encontrada.' } });
    expect(await fonte.getRepository(MensagemPortalPacienteOrm).countBy({ tenantId })).toBe(0);
  }, 15000);

  describe('conversa segue o responsável atual da ficha, não a cópia gravada nela', () => {
    let conversa: string;
    let anterior: { id: string; usuarioId: string };
    let atual: { id: string; usuarioId: string };
    const servico = () => new ServicoConversaPortalPaciente(executor, criptografia);
    const como = ({ usuarioId }: { usuarioId: string }) => ({ ...(superAdmin() as object), usuarioId, papel: 'Professional' }) as never;
    const fila = async (quem: { usuarioId: string }) => (await servico().listarFila(tenantId, como(quem), false, 0, 'todas')).itens.map((item) => item.id);

    beforeEach(async () => {
      [anterior, atual] = [0, 1].map(() => ({ id: randomUUID(), usuarioId: randomUUID() }));
      for (const p of [anterior, atual]) await fonte.query('insert into profissionais (id, tenant_id, usuario_id, nome_criptografado) values ($1, $2, $3, $4)',
        [p.id, tenantId, p.usuarioId, criptografia.criptografar('Profissional sintético')]);
      conversa = randomUUID();
      await fonte.getRepository(PacienteOrm).update({ id: fichas.ACTIVE.id }, { profissionalResponsavelId: anterior.id });
      // Cada um tem outra ficha na carteira: ter algum paciente não dá acesso à conversa de outro.
      await fonte.getRepository(PacienteOrm).update({ id: fichas.DELETION_PENDING.id }, { profissionalResponsavelId: anterior.id });
      await fonte.getRepository(PacienteOrm).update({ id: fichas.DELETED.id }, { profissionalResponsavelId: atual.id });
      await fonte.getRepository(ConversaPortalPacienteOrm).save({ id: conversa, tenantId, pacienteId: fichas.ACTIVE.id, profissionalResponsavelId: anterior.id,
        status: 'aguardando_clinica', ultimaMensagemEm: new Date(), criadoEm: new Date(), atualizadoEm: new Date() } as never);
    });

    it('depois da troca, só o novo responsável lista, abre e responde', async () => {
      await expect(fila(anterior)).resolves.toEqual([conversa]);
      await expect(fila(atual)).resolves.toEqual([]);
      await fonte.getRepository(PacienteOrm).update({ id: fichas.ACTIVE.id }, { profissionalResponsavelId: atual.id });
      await expect(fila(anterior)).resolves.toEqual([]);
      await expect(fila(atual)).resolves.toEqual([conversa]);
      await expect(servico().obterConversaEquipe(tenantId, como(anterior), conversa)).rejects.toMatchObject({ status: 404 });
      await expect(servico().obterConversaEquipe(tenantId, como(atual), conversa)).resolves.toMatchObject({ profissionalResponsavelId: atual.id });
      await expect(servico().responderEquipe(tenantId, como(atual), conversa, 'Resposta sintética')).resolves.toMatchObject({ status: 'aguardando_paciente' });
    });

    const trocarResponsavel = async () => {
      await outra.query('update pacientes set profissional_responsavel_id = $2 where id = $1', [fichas.ACTIVE.id, atual.id]);
      await outra.query("update conversas_portal_paciente set status = 'aguardando_clinica', profissional_responsavel_id = $2 where id = $1", [conversa, atual.id]);
    };
    /** Muda a ficha (por padrão, para o novo responsável) e grava uma mensagem imediatamente antes da busca indicada. */
    const servicoComTrocaAntesDe = (alvo: unknown, mudar = trocarResponsavel, autor = 'paciente', texto = 'Mensagem ao novo responsável') => {
      let trocada = false;
      return new ServicoConversaPortalPaciente({ executar: (tenant: string, operacao: (gerenciador: unknown) => Promise<unknown>, isolamento?: 'REPEATABLE READ') =>
        executor.executar(tenant, (gerenciador) => operacao({
          query: gerenciador.query.bind(gerenciador),
          getRepository: (entidade: never) => {
            const repositorio = gerenciador.getRepository(entidade) as unknown as Record<'find' | 'findOne', (opcoes: unknown) => Promise<unknown>>;
            const comTroca = (metodo: 'find' | 'findOne') => async (opcoes: unknown) => {
              if (entidade === alvo && !trocada) {
                trocada = true;
                await outra.query('begin');
                await mudar();
                await outra.query(`insert into mensagens_portal_paciente (id, tenant_id, conversa_id, autor_usuario_id, autor_tipo, conteudo_criptografado, criado_em)
                  values (gen_random_uuid(), $1, $2, $3, $4, $5, now())`, [tenantId, conversa, fichas.ACTIVE.usuarioId, autor, criptografia.criptografar(texto)]);
                await outra.query('commit');
              }
              return repositorio[metodo](opcoes);
            };
            return { find: comTroca('find'), findOne: comTroca('findOne') };
          }
        }), isolamento) } as never, criptografia);
    };

    it('R4-745-01: o detalhe é de um instante só; mensagem escrita ao novo responsável não chega ao anterior', async () => {
      await fonte.getRepository(MensagemPortalPacienteOrm).save({ id: randomUUID(), tenantId, conversaId: conversa, autorUsuarioId: fichas.ACTIVE.usuarioId, autorTipo: 'paciente',
        conteudoCriptografado: criptografia.criptografar('Mensagem antiga'), criadoEm: new Date(Date.now() - 60_000) } as never);
      const detalhe = await servicoComTrocaAntesDe(MensagemPortalPacienteOrm).obterConversaEquipe(tenantId, como(anterior), conversa);
      expect(detalhe).toMatchObject({ profissionalResponsavelId: anterior.id, mensagens: [{ texto: 'Mensagem antiga' }] });
      await expect(servico().obterConversaEquipe(tenantId, como(anterior), conversa)).rejects.toMatchObject({ status: 404 });
    });

    it('R4-745-01: a fila não mistura a carteira de antes com a ficha de depois da troca', async () => {
      const { itens } = await servicoComTrocaAntesDe(PacienteOrm).listarFila(tenantId, como(anterior), false, 0, 'todas');
      expect(itens).toMatchObject([{ id: conversa, profissionalResponsavelId: anterior.id }]);
      await expect(fila(anterior)).resolves.toEqual([]);
    });

    it.each([['conversa', ConversaPortalPacienteOrm], ['mensagens', MensagemPortalPacienteOrm]])(
      'R4-745-02: arquivamento antes de ler a %s não entrega ao paciente mensagem escrita depois dele', async (_nome, alvo) => {
        await fonte.getRepository(MensagemPortalPacienteOrm).save({ id: randomUUID(), tenantId, conversaId: conversa, autorUsuarioId: anterior.usuarioId, autorTipo: 'equipe',
          conteudoCriptografado: criptografia.criptografar('Mensagem antiga'), criadoEm: new Date(Date.now() - 60_000) } as never);
        const arquivar = async () => { await outra.query('update pacientes set arquivado_em = now() where id = $1', [fichas.ACTIVE.id]); };
        const ler = (quem: ServicoConversaPortalPaciente) => quem.obterConversaPaciente(tenantId, fichas.ACTIVE.usuarioId);
        const antes = await ler(servico());
        await expect(ler(servicoComTrocaAntesDe(alvo, arquivar, 'equipe', 'Mensagem após arquivar'))).resolves.toEqual(antes);
        expect(antes?.mensagens).toMatchObject([{ texto: 'Mensagem antiga' }]);
        await expect(ler(servico())).rejects.toMatchObject({ status: 403 });
      });

    it('resposta do anterior que disputa com a troca espera e é recusada', async () => {
      await outra.query('begin');
      await outra.query('update pacientes set profissional_responsavel_id = $2 where id = $1', [fichas.ACTIVE.id, atual.id]);
      const resposta = servico().responderEquipe(tenantId, como(anterior), conversa, 'Resposta sintética').then(() => null, (erro) => erro);
      try { await esperarBloqueio(); } finally { await outra.query('commit'); }
      await expect(resposta).resolves.toMatchObject({ status: 404 });
      expect(await fonte.getRepository(MensagemPortalPacienteOrm).countBy({ tenantId })).toBe(0);
    }, 15000);
  });

  it('formulário público e aceite LGPD durante a eliminação: nada é gravado e a ficha não volta a ACTIVE', async () => {
    const envioId = randomUUID();
    await fonte.getRepository(EnvioQuestionarioOrm).save({ id: envioId, tenantId, questionarioId: randomUUID(), pacienteId: fichas.ACTIVE.id,
      status: 'enviado', rascunhoVersao: 0 } as never);
    const questionarios = new ServicoQuestionarios(executor);
    const token = questionarios.gerarTokenFormularioPaciente(tenantId, envioId);
    await expect(disputar(() => questionarios.finalizarFormularioPaciente(token, { respostas: [] }))).resolves.toMatchObject({ erro: { status: 404 } });
    expect(await statusDaFicha()).toBe('DELETED');
    expect(await fonte.getRepository(RespostaCheckinOrm).countBy({ tenantId })).toBe(0);
    expect(await fonte.getRepository(EnvioQuestionarioOrm).findOneByOrFail({ id: envioId })).toMatchObject({ status: 'enviado' });

    await fonte.getRepository(PacienteOrm).update({ id: fichas.ACTIVE.id }, { statusCicloVida: 'ACTIVE' });
    const portal = new ServicoPortalPaciente(executor, criptografia);
    await expect(disputar(() => portal.registrarConsentimentoLgpd(tenantId, fichas.ACTIVE.usuarioId, {
      aceiteTermosUso: true, aceitePoliticaPrivacidade: true, aceiteLgpd: true, prefereEmail: true } as never))).resolves.toMatchObject({ erro: { status: 403 } });
    expect(await fonte.getRepository(PacienteOrm).findOneByOrFail({ id: fichas.ACTIVE.id })).toMatchObject({ statusCicloVida: 'DELETED', contatoCriptografado: null });
    expect(await fonte.getRepository(ConsentimentoLgpdOrm).countBy({ tenantId })).toBe(0);
  }, 20000);

  it('gestação no portal: DELETED nega leitura e revogação; DELETION_PENDING lê e revoga', async () => {
    const servico = new ServicoGestacoesPaciente(executor, criptografia);
    const agora = new Date();
    for (const estado of ['DELETION_PENDING', 'DELETED']) {
      const id = randomUUID();
      await fonte.getRepository(GestacaoPacienteOrm).save({ id, tenantId, pacienteId: fichas[estado].id, autorUsuarioId: randomUUID(), chaveCriacao: randomUUID(),
        criacaoCriptografada: criptografia.criptografar('{}'), status: 'ativa', versao: 1, compartilhada: true, geracaoCompartilhamento: 1, criadoEm: agora, atualizadoEm: agora } as never);
      await fonte.getRepository(ConsentimentoGestacaoOrm).save({ id: randomUUID(), tenantId, pacienteId: fichas[estado].id, gestacaoId: id,
        usuarioId: fichas[estado].usuarioId, geracao: 1, termoVersao: TERMO_GESTACAO, versao: 1, aceitoEm: agora } as never);
      const revogar = () => servico.consentir(tenantId, id, paciente(estado), { confirmar: true, aceitar: false, geracao: 1, versao: 1, termoVersao: TERMO_GESTACAO } as never);
      if (estado === 'DELETED') {
        await expect(servico.listarPortal(tenantId, paciente(estado))).rejects.toMatchObject({ status: 403 });
        await expect(revogar()).rejects.toMatchObject({ status: 403 });
      } else {
        await expect(servico.listarPortal(tenantId, paciente(estado))).resolves.toMatchObject({ itens: [{ aceito: true }] });
        await expect(revogar()).resolves.toMatchObject({ aceito: false });
      }
    }
  });
});
