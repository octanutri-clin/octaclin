import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { QueryFailedError } from 'typeorm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { TemplateMensagemOrm } from '../../comunicacoes/infraestrutura/template-mensagem.orm';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { WebhookAssinaturaOrm } from '../../integracoes/infraestrutura/webhook-assinatura.orm';
import { AgendaBloqueioExternoOrm } from '../infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { AgendaRecorrenciaOrm } from '../infraestrutura/agenda-recorrencia.orm';
import { ServicoAgenda } from './servico-agenda';
import { ERRO_EVENTO_GOOGLE_DESATUALIZADO, ERRO_EVENTO_GOOGLE_INCERTO, SQL_OBSERVAR_EVENTO_GOOGLE } from './escrita-google';
import { versaoAvisoConsulta } from '../dominio/aviso-consulta';
import { revisaoTemplateMensagem } from '../../comunicacoes/dominio/revisao-mensagem';

type DecisaoConferencia = {
  situacao?: 'pendente' | 'falhou';
  decisao: 'republicar' | 'substituir' | 'em_envio' | 'enviada' | 'obsoleto' | 'falha_preservada' | 'entrega_anterior';
  mensagemId: string;
  entregueId?: string;
};
const REVISAO_TEMPLATE_EMAIL = revisaoTemplateMensagem({ id: 'template-email', canal: 'email', nome: 'Agendamento email', conteudo: {} } as never);

/** CV-04 fatia 4a: avisos criados fora da transação que grava o resumo da consulta (na conferência ou no reprocessamento). */
const avisosForaDaTransacao = (comunicacoes: { dispararAvisoAgenda: jest.Mock }) =>
  comunicacoes.dispararAvisoAgenda.mock.calls.filter(([, , opcoes]) => !(opcoes as { transacao?: unknown } | undefined)?.transacao);

const usuarioColaborador: UsuarioAutenticado = {
  usuarioId: 'usuario-colaborador-1',
  tenantId: 'tenant-1',
  papel: 'Collaborator',
  emailHash: 'hash-colaborador',
  permissoes: []
};

const usuarioProfissional: UsuarioAutenticado = {
  usuarioId: 'usuario-profissional-1',
  tenantId: 'tenant-1',
  papel: 'Professional',
  emailHash: 'hash-profissional',
  permissoes: []
};

function criarErroExclusao(constraint = 'ex_agenda_consultas_profissional_horario_ativo'): QueryFailedError {
  const erroPostgres = Object.assign(new Error('conflicting key value violates exclusion constraint'), {
    code: '23P01',
    constraint
  });
  return new QueryFailedError('insert into agenda_consultas', [], erroPostgres);
}

function criarErroSobreposicaoAgenda(): QueryFailedError {
  return criarErroExclusao();
}

function criarErroReferenciaExternaAgenda(): QueryFailedError {
  const erroPostgres = Object.assign(new Error('duplicate key'), {
    code: '23505',
    constraint: 'ux_agenda_consultas_referencia_externa'
  });
  return new QueryFailedError('insert into agenda_consultas', [], erroPostgres);
}

/** R4-709-10: colunas que o ORM nunca atualiza (`update: false`); só o SQL explícito dos escritores do Google. */
const COLUNAS_GOOGLE_PROTEGIDAS = ['googleCalendarId', 'googleEventId', 'googleEventHtmlLink', 'googleResumo', 'googleResumoSeq', 'googleEscritaSeq'];

function criarRepositorioFake(nome: string, dados: Record<string, unknown>) {
  let ultimoSalvo: Record<string, unknown> | null = null;
  /** Linhas "no banco" com este id (o fake guarda o último salvo e as fixtures). */
  const linhas = (id: unknown): Array<Record<string, unknown>> => [
    ...(ultimoSalvo && ultimoSalvo.id === id ? [ultimoSalvo] : []),
    ...((dados.consultas ?? []) as Array<Record<string, unknown>>).filter((consulta) => consulta.id === id),
    ...(dados.consulta && (dados.consulta as Record<string, unknown>).id === id ? [dados.consulta as Record<string, unknown>] : [])
  ];
  return {
    linhas,
    findOneOrFail: jest.fn(async ({ where }: { where: { id: unknown } }) => linhas(where.id)[0]),
    create: jest.fn((entrada: Record<string, unknown>) => entrada),
    save: jest.fn(async (entrada: Record<string, unknown>) => {
      const atual = nome === 'consulta' && entrada.id ? linhas(entrada.id)[0] : undefined;
      const protegidas = atual
        ? Object.fromEntries(COLUNAS_GOOGLE_PROTEGIDAS.map((coluna) => [coluna, atual[coluna]]))
        : {};
      ultimoSalvo = { id: `${nome}-1`, criadoEm: new Date(), atualizadoEm: new Date(), ...entrada, ...protegidas };
      return ultimoSalvo;
    }),
    remove: jest.fn(async (entrada: Record<string, unknown>) => entrada),
    find: jest.fn(async (criterios?: { where?: Record<string, unknown> }) => {
      if (nome === 'bloqueioExterno') return dados.bloqueiosExternos ?? [];
      if (nome === 'bloqueioManual') return dados.bloqueiosManuais ?? [];
      const consultas = (dados.consultas ?? []) as Array<Record<string, unknown>>;
      const status = criterios?.where?.status as { _value?: unknown[] } | string | undefined;
      const statusAceitos = typeof status === 'string' ? [status] : status?._value;
      return consultas.filter((consulta) => {
        if (criterios?.where?.tenantId && consulta.tenantId !== criterios.where.tenantId) return false;
        if (criterios?.where?.profissionalId && consulta.profissionalId !== criterios.where.profissionalId) return false;
        return !statusAceitos || statusAceitos.includes(consulta.status);
      });
    }),
    findOne: jest.fn(async (criterios?: { where?: Record<string, unknown> }) => {
      if (nome === 'paciente') {
        const pacientes =
          (dados.pacientes as Array<Record<string, unknown>> | undefined) ??
          (dados.paciente ? [dados.paciente as Record<string, unknown>] : []);
        // A coluna é NOT NULL DEFAULT 'ACTIVE' no banco; fixture sem estado espelha esse padrão.
        for (const paciente of pacientes) paciente.statusCicloVida ??= 'ACTIVE';
        return (
          pacientes.find((paciente) =>
            Object.entries(criterios?.where ?? {}).every(([chave, valor]) => {
              if (valor && typeof valor === 'object' && '_type' in (valor as Record<string, unknown>)) {
                const operador = valor as { _type?: string; _value?: unknown };
                if (operador._type === 'isNull') return paciente[chave] === undefined || paciente[chave] === null;
                if (operador._type === 'not') return paciente[chave] !== operador._value;
                return true;
              }
              return paciente[chave] === valor;
            })
          ) ?? null
        );
      }
      if (nome === 'profissional') return dados.profissional ?? null;
      if (nome === 'bloqueioManual') {
        const bloqueios = (dados.bloqueiosManuais ?? []) as Array<Record<string, unknown>>;
        return bloqueios.find((bloqueio) =>
          Object.entries(criterios?.where ?? {}).every(([chave, valor]) => bloqueio[chave] === valor)
        ) ?? null;
      }
      const consultas = dados.consultas as Array<Record<string, unknown>> | undefined;
      if (consultas && criterios?.where) {
        const candidatas = ultimoSalvo ? [ultimoSalvo, ...consultas] : consultas;
        return (
          candidatas.find((consulta) =>
            Object.entries(criterios.where ?? {}).every(([chave, valor]) => consulta[chave] === valor)
          ) ?? null
        );
      }
      return dados.consulta ?? ultimoSalvo;
    }),
    exists: jest.fn(async (criterios: { where: Record<string, unknown> }) => {
      if (nome === 'bloqueioExterno' || nome === 'bloqueioManual') {
        const bloqueios = (nome === 'bloqueioExterno' ? dados.bloqueiosExternos ?? [] : dados.bloqueiosManuais ?? []) as Array<Record<string, unknown>>;
        const where = criterios.where;
        return bloqueios.some((bloqueio) => {
          // Verificar tenantId e profissionalId
          if (bloqueio.tenantId !== where.tenantId || bloqueio.profissionalId !== where.profissionalId) return false;
          // Verificar LessThan(inicioEm) e MoreThan(fimEm)
          const inicioEmOperador = where.inicioEm as { _value?: Date };
          const fimEmOperador = where.fimEm as { _value?: Date };
          if (inicioEmOperador?._value && fimEmOperador?._value) {
            return (bloqueio.inicioEm as Date) < inicioEmOperador._value && (bloqueio.fimEm as Date) > fimEmOperador._value;
          }
          return false;
        });
      }
      return false;
    })
  };
}

function criarServico(dados: Record<string, unknown> = {}) {
  // CV-02b lote 2: toda escrita sobre consulta existente trava a ficha. Fixture sem paciente ganha a ficha
  // ACTIVE da consulta padrão (como no banco: toda consulta tem paciente, FK NOT NULL).
  if (dados.paciente === undefined && dados.pacientes === undefined) {
    dados.pacientes = [{ id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1' }];
  }
  const templatesIniciais = (dados.templates as Array<Record<string, unknown>> | undefined) ?? [
    { id: 'template-email', canal: 'email', aprovado: true, nome: 'Agendamento email', conteudo: {} },
    { id: 'template-whatsapp', canal: 'whatsapp', aprovado: true, nome: 'Agendamento WhatsApp', conteudo: {} }
  ];
  // R4-691-30: estado do template "no banco", relido sob lock na gravação do resultado. Editar aqui simula a
  // edição concorrente; a lista entregue a listarTemplates continua sendo a lida antes.
  const templatesBanco = templatesIniciais.map((template) => ({ ...template }));
  const repositorios = {
    template: {
      findOne: jest.fn(async (criterios?: { where?: Record<string, unknown> }) =>
        templatesBanco.find((template) => template.id === criterios?.where?.id) ?? null
      )
    },
    // R4-703-07: estado efetivo da mensagem relido sob o lock da gravação do resumo (padrão: ainda na fila).
    mensagem: {
      findOne: jest.fn(async (criterios?: { where?: Record<string, unknown> }): Promise<Record<string, unknown> | null> =>
        // Pela chave de idempotência, nenhum aviso anterior: a gravação cria o primeiro.
        criterios?.where?.chaveIdempotencia ? null : { id: criterios?.where?.id, status: 'pendente' })
    },
    consulta: criarRepositorioFake('consulta', dados),
    paciente: criarRepositorioFake('paciente', dados),
    profissional: criarRepositorioFake('profissional', dados),
    bloqueioExterno: criarRepositorioFake('bloqueioExterno', dados),
    bloqueioManual: criarRepositorioFake('bloqueioManual', dados),
    recorrencia: {
      create: jest.fn((entrada: Record<string, unknown>) => entrada),
      save: jest.fn(async (entrada: Record<string, unknown>) => ({
        id: 'recorrencia-1',
        criadoEm: new Date(),
        atualizadoEm: new Date(),
        ...entrada
      })),
      findOne: jest.fn(async () => ({ id: 'recorrencia-1', tenantId: 'tenant-1' })),
      delete: jest.fn(async () => ({ affected: 1 }))
    }
  };
  // R4-709-10/13: SQL explícito dos escritores do Google aplicado às linhas "no banco" da consulta.
  const seqsEscrita = new Map<unknown, number>();
  // CV-04 fatia 4b: fila de envio ao Google, com o mínimo do SQL que o serviço usa (a regra real é coberta no PostgreSQL).
  const fila = new Map<unknown, { pedido: number; reserva?: string; estado: string; venceEm: number; tentativas: number; erro?: unknown }>();
  /** Gancho: já gravado o pedido e antes de quem o envia reservar. */
  const antesDoEnvio = jest.fn(async (): Promise<unknown> => undefined);
  const consultarFila = async (sql: string, parametros: unknown[]): Promise<unknown> => {
    const [, id, reserva] = parametros;
    const linha = fila.get(id);
    if (sql.startsWith('insert into agenda_envios_google')) {
      fila.set(id, linha ? { ...linha, pedido: linha.pedido + 1, estado: 'pendente', tentativas: 0, venceEm: linha.reserva ? linha.venceEm : 0 }
        : { pedido: 1, estado: 'pendente', venceEm: 0, tentativas: 0 });
      return [];
    }
    if (sql.includes('reserva = gen_random_uuid()')) {
      await antesDoEnvio();
      const consulta = repositorios.consulta.linhas(id)[0];
      const ficha = (await repositorios.paciente.findOne({ where: { id: consulta?.pacienteId } })) as { statusCicloVida?: string } | null;
      const atual = fila.get(id);
      const espera = ficha?.statusCicloVida === 'DELETION_PENDING' && consulta?.status !== 'cancelada';
      if (!atual || atual.estado !== 'pendente' || atual.venceEm > Date.now() || espera) return [[], 0];
      Object.assign(atual, { reserva: `reserva-${id}-${atual.pedido}-${atual.tentativas}`, tentativas: atual.tentativas + 1, venceEm: Infinity });
      return [[{ id, consultaId: id, reserva: atual.reserva, tentativas: atual.tentativas }], 1];
    }
    if (sql.startsWith('select pedido::text')) return linha && linha.reserva === reserva ? [{ pedido: String(linha.pedido), semEventoEm: [], semEventoVisto: '0' }] : [];
    if (sql.startsWith('delete from agenda_envios_google')) return [[], fila.delete(id) ? 1 : 0];
    if (sql.includes('reserva = null') && linha) {
      const [, , estado, erro, , , espera] = parametros;
      Object.assign(linha, { reserva: undefined, estado, erro, venceEm: espera ? Infinity : 0 });
      return [[], 1];
    }
    if (sql.startsWith('update agenda_envios_google set sem_evento_em')) return [[], 1];
    if (sql.startsWith('update agenda_envios_google set proxima_tentativa_em')) return [[], linha?.reserva === reserva ? 1 : 0];
    if (linha) linha.pedido += 1;
    return [[], linha ? 1 : 0];
  };
  const gerenciador = {
    // Transação aninhada: no banco é um savepoint; aqui a operação roda no mesmo gerenciador.
    transaction: jest.fn(async (operacao: (g: unknown) => Promise<unknown>): Promise<unknown> => operacao(gerenciador)),
    query: jest.fn(async (sql?: string, parametros: unknown[] = []) => {
      if (typeof sql !== 'string') return [];
      if (sql.includes('agenda_envios_google')) return consultarFila(sql, parametros);
      const [id] = parametros;
      // CV-04 fatia 4a: o pedido de avisos da criação continua com quem o reivindicou, com os dois canais.
      if (sql.includes("select payload->'canais'")) return [{ canais: ['email', 'whatsapp'] }];
      if (sql.includes('google_escrita_seq = google_escrita_seq + 1')) {
        // Como o SQL: parte do contador gravado na linha (google_escrita_seq + 1).
        const naLinha = Number(repositorios.consulta.linhas(id)[0]?.googleEscritaSeq ?? 0);
        const proxima = Math.max(seqsEscrita.get(id) ?? 0, naLinha) + 1;
        seqsEscrita.set(id, proxima);
        for (const linha of repositorios.consulta.linhas(id)) {
          if (linha.googleDestinosSeq === String(naLinha)) linha.googleDestinosSeq = String(proxima);
          linha.googleEscritaSeq = String(proxima);
        }
        return [{ seq: String(proxima) }];
      }
      if (sql.includes('SET google_destinos')) {
        for (const linha of repositorios.consulta.linhas(id)) linha.googleDestinos = [...((linha.googleDestinos as string[] | undefined) ?? []), parametros[2] as string];
        return [[{ visto: '1' }], 1];
      }
      if (sql.includes('SET google_calendar_id')) {
        for (const linha of repositorios.consulta.linhas(id)) {
          // Campos explícitos em vez de Object.assign com os parâmetros do SQL (Semgrep insecure-object-assign).
          linha.googleCalendarId = parametros[2] as typeof linha.googleCalendarId;
          linha.googleEventId = parametros[3] as typeof linha.googleEventId;
          linha.googleEventHtmlLink = (parametros[4] ?? undefined) as typeof linha.googleEventHtmlLink;
        }
        return [];
      }
      // R4-798-26: a marca do conteúdo fica só na coluna; aqui não muda nada, e é coberta no PostgreSQL.
      if (sql.includes('SET google_resumo = $3')) {
        for (const linha of repositorios.consulta.linhas(id)) {
          // R4-709-19: o SQL também espelha o resumo e o número no JSON legado.
          const resumo = JSON.parse(parametros[2] as string);
          const espelho = { googleCalendar: resumo };
          linha.googleResumo = resumo;
          linha.googleResumoSeq = parametros[3] as typeof linha.googleResumoSeq;
          linha.notificacoes = { ...((linha.notificacoes as object) ?? {}), ...espelho } as typeof linha.notificacoes;
          linha.payload = { ...((linha.payload as object) ?? {}), ...espelho } as typeof linha.payload;
        }
        return [];
      }
      return [];
    }),
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === AgendaConsultaOrm) return repositorios.consulta;
      if (entidade === PacienteOrm) return repositorios.paciente;
      if (entidade === ProfissionalOrm) return repositorios.profissional;
      if (entidade === AgendaBloqueioExternoOrm) return repositorios.bloqueioExterno;
      if (entidade.name === 'AgendaBloqueioManualOrm') return repositorios.bloqueioManual;
      if (entidade === AgendaRecorrenciaOrm) return repositorios.recorrencia;
      if (entidade === WebhookAssinaturaOrm) return { find: jest.fn(async () => []) };
      if (entidade === TemplateMensagemOrm) return repositorios.template;
      if (entidade === MensagemNotificacaoOrm) return repositorios.mensagem;
      // R4-788-39: sem canal aqui, nenhum aviso empresta a origem do contato; a regra é coberta no PostgreSQL.
      if (entidade === CanalNotificacaoOrm) return { find: async () => [] };
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };
  const criptografia = {
    descriptografar: jest.fn((valor: Buffer) => valor.toString('utf8').replace('cripto:', '')),
    criptografar: jest.fn((valor: string) => Buffer.from(`cripto:${valor}`, 'utf8')),
    // Índice cego sintético (o real é HMAC com chave de índice): determinístico por tenant, consulta, tipo e versão.
    gerarChaveAvisoConsulta: jest.fn((tenant: string, marca: { consultaId: string; tipo: string; versao: string }) =>
      `cega:${tenant}:${marca.consultaId}:${marca.tipo}:${marca.versao}`)
  } as unknown as CriptografiaDadosSensiveis;
  /** O que o envio decidiu sobre o aviso aos convidados, perguntado como o adaptador: logo antes do DELETE. */
  const avisosDoDelete: unknown[] = [];
  const googleCalendar = {
    // Sem conexão própria, a agenda compartilhada do servidor (padrão destes testes).
    versaoDaAgendaCompartilhada: jest.fn((): Buffer | undefined => Buffer.from('compartilhada')),
    criarEvento: jest.fn(async (): Promise<Record<string, unknown>> => ({ sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true })),
    atualizarEvento: jest.fn(async () => ({ sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' })),
    cancelarEvento: jest.fn(async (entrada?: { decidirAvisoNoEnvio?: () => Promise<unknown> }) => {
      avisosDoDelete.push(await entrada?.decidirAvisoNoEnvio?.());
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
    }),
    // R4-709-49: conferência do id determinístico da consulta cancelada sem vínculo (padrão: nenhum evento no Google).
    // R4-798-20: com vínculo, o DELETE também sai por aqui, depois da conferência.
    cancelarEventoDaConsultaSemVinculo: jest.fn(async (...args: unknown[]): Promise<Record<string, unknown>> => {
      const { vinculo, consultaId, credenciais, decidirAvisoNoEnvio } = args[0] as { vinculo?: object; consultaId: string; credenciais?: object; decidirAvisoNoEnvio?: () => Promise<unknown> };
      return vinculo ? googleCalendar.cancelarEvento({ consultaId, ...vinculo, credenciais, decidirAvisoNoEnvio } as never)
        : { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true };
    })
  };
  const comunicacoes = {
    listarCanais: jest.fn(async () => [
      ...((dados.canais as Array<Record<string, unknown>> | undefined) ?? [
        { id: 'canal-email', tipo: 'email', ativo: true, nome: 'Email' },
        { id: 'canal-whatsapp', tipo: 'whatsapp', ativo: true, nome: 'WhatsApp' }
      ])
    ]),
    listarTemplates: jest.fn(async () => templatesIniciais.map((template) => ({ ...template }))),
    dispararAvisoAgenda: jest.fn(async (_tenantId: string, entrada: { canalId: string }) => ({
      id: entrada.canalId === 'canal-email' ? 'mensagem-email' : 'mensagem-whatsapp'
    })),
    publicarEventoNotificacao: jest.fn(async (..._args: unknown[]): Promise<void> => undefined),
    // R4-691-33: a retomada explícita registra a chamada em publicarEventoNotificacao, para que as asserções
    // positivas e negativas sobre o que foi publicado continuem valendo; o método usado é conferido à parte.
    retomarEventoNotificacao: jest.fn(async (..._args: unknown[]): Promise<unknown> => undefined),
    conferirMensagemParaRepublicar: jest.fn(async (..._args: unknown[]): Promise<DecisaoConferencia> => ({
      decisao: 'republicar', mensagemId: String(_args[1])
    })),
    // R4-703-05: recuperação do pendente pelo mesmo id, sem autorizar reenvio.
    recuperarEventoNotificacao: jest.fn(async (..._args: unknown[]): Promise<unknown> => undefined),
    // R4-703-04: última saída, no canal, de outro aviso lógico da consulta (âncora da ocorrência).
    ancoraOcorrenciaAvisoConsulta: jest.fn(async (..._args: unknown[]): Promise<string | undefined> => undefined)
  };
  comunicacoes.retomarEventoNotificacao.mockImplementation(async (...args: unknown[]) => {
    await comunicacoes.publicarEventoNotificacao(...args);
    return 'retomada';
  });
  comunicacoes.recuperarEventoNotificacao.mockImplementation(async (...args: unknown[]) => {
    await comunicacoes.publicarEventoNotificacao(...args);
    return 'retomada';
  });
  const servicoConexao = {
    clienteConfigurado: () => true,
    lerConexaoAtiva: jest.fn(async () => (dados.credenciaisGoogle ? { refreshTokenCriptografado: Buffer.from('cifrado') } : undefined)),
    credenciaisDaConexao: jest.fn(() => dados.credenciaisGoogle)
  };

  return {
    avisosDoDelete,
    templatesBanco,
    servico: new ServicoAgenda(
      executorTenant as never,
      criptografia,
      googleCalendar as never,
      comunicacoes as never,
      servicoConexao as never,
      { reconciliarConsultaNaTransacao: jest.fn(async () => undefined) } as never
    ),
    gerenciador,
    repositorios,
    googleCalendar,
    comunicacoes,
    servicoConexao,
    fila,
    antesDoEnvio,
    criptografia
  };
}

/**
 * As consultas destes testes são de julho de 2026 em diante. O aviso de agendamento depende de a consulta ainda não ter
 * começado, então só o relógio (`Date`) fica parado antes delas.
 */
const TUDO_MENOS_DATE = [
  'hrtime', 'nextTick', 'performance', 'queueMicrotask', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'
] as const;
beforeAll(() => { jest.useFakeTimers({ now: new Date('2026-07-01T12:00:00.000Z'), doNotFake: [...TUDO_MENOS_DATE] }); });
afterAll(() => { jest.useRealTimers(); });

describe('ServicoAgenda', () => {
  it('reutiliza a consulta vencedora em corrida pela mesma referencia externa', async () => {
    const existente = {
      id: 'consulta-existente',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      modalidade: 'presencial',
      referenciaExterna: 'erp-99',
      notificacoes: {},
      payload: {},
      criadoEm: new Date(),
      atualizadoEm: new Date()
    };
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });
    repositorios.consulta.findOne
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(existente);
    repositorios.consulta.save.mockRejectedValueOnce(criarErroReferenciaExternaAgenda());

    const resposta = await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        referenciaExterna: '  erp-99  '
      },
      usuarioColaborador
    );

    // R4-756-01: a consulta nova nasce marcada; a limpeza da agenda depende disso.
    expect(repositorios.consulta.save).toHaveBeenCalledWith(expect.objectContaining({ googleEscritasRespondidas: true, googleDestinos: [] }));
    expect(resposta.id).toBe('consulta-existente');
    expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
  });

  it('exporta em CSV so as consultas do periodo, sem bloqueio nem detalhe do Google', async () => {
    const { servico } = criarServico({
      consultas: [
        {
          id: 'consulta-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Ana',
          inicioEm: new Date('2026-08-10T12:00:00.000Z'),
          fimEm: new Date('2026-08-10T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          status: 'agendada',
          notificacoes: {},
          payload: { pacienteNome: 'Ana' }
        }
      ],
      bloqueiosExternos: [
        {
          id: 'bloqueio-google-1',
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          googleEventId: 'evento-privado-google',
          inicioEm: new Date('2026-08-11T14:00:00.000Z'),
          fimEm: new Date('2026-08-11T15:00:00.000Z')
        }
      ]
    });

    const csv = await servico.exportarConsultasCsv(
      'tenant-1',
      { inicioEm: '2026-08-10T00:00:00.000Z', fimEm: '2026-08-17T00:00:00.000Z' },
      usuarioColaborador
    );
    const linhas = csv.trim().split('\n');

    expect(linhas[0]).toContain('pacienteNome');
    expect(linhas).toHaveLength(2);
    expect(linhas[1]).toContain('consulta-1');
    expect(csv).not.toContain('evento-privado-google');
    expect(csv).not.toContain('bloqueio-google-1');
  });

  it('lista no feed apenas o intervalo solicitado e oculta os detalhes de bloqueio Google', async () => {
    const { servico } = criarServico({
      consultas: [
        {
          id: 'consulta-visivel',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Ana',
          inicioEm: new Date('2026-08-10T12:00:00.000Z'),
          fimEm: new Date('2026-08-10T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          status: 'agendada',
          notificacoes: {},
          payload: { pacienteNome: 'Ana' }
        },
        {
          id: 'consulta-fora-do-periodo',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-2',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Fora',
          inicioEm: new Date('2026-08-20T12:00:00.000Z'),
          fimEm: new Date('2026-08-20T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          status: 'agendada',
          notificacoes: {},
          payload: { pacienteNome: 'Fora' }
        }
      ],
      bloqueiosExternos: [
        {
          id: 'bloqueio-google-1',
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          googleEventId: 'evento-privado-google',
          inicioEm: new Date('2026-08-11T14:00:00.000Z'),
          fimEm: new Date('2026-08-11T15:00:00.000Z')
        }
      ]
    });

    const resultado = await (servico as unknown as {
      listarFeed: (tenantId: string, dados: { inicioEm: string; fimEm: string; profissionalId?: string }, usuario: UsuarioAutenticado) => Promise<unknown[]>;
    }).listarFeed(
      'tenant-1',
      { inicioEm: '2026-08-10T00:00:00.000Z', fimEm: '2026-08-17T00:00:00.000Z', profissionalId: 'profissional-1' },
      usuarioColaborador
    );

    expect(resultado).toEqual([
      expect.objectContaining({ id: 'consulta-visivel', tipo: 'consulta' }),
      {
        id: 'bloqueio-google-1',
        tipo: 'google_indisponivel',
        profissionalId: 'profissional-1',
        inicioEm: new Date('2026-08-11T14:00:00.000Z'),
        fimEm: new Date('2026-08-11T15:00:00.000Z'),
        rotulo: 'Indisponivel'
      }
    ]);
    expect(JSON.stringify(resultado)).not.toContain('evento-privado-google');
  });

  it('cria e remove bloqueio manual do profissional sem expor uma consulta', async () => {
    const bloqueio = {
      id: 'bloqueio-manual-1',
      tenantId: 'tenant-1',
      profissionalId: 'profissional-1',
      tipo: 'reuniao',
      inicioEm: new Date('2026-08-12T10:00:00.000Z'),
      fimEm: new Date('2026-08-12T11:00:00.000Z')
    };
    const profissional = { id: 'profissional-1', tenantId: 'tenant-1', arquivadoEm: null };
    const { servico, gerenciador } = criarServico({ profissional });

    const resultado = await servico.criarBloqueioManual(
      'tenant-1',
      { profissionalId: 'profissional-1', tipo: 'reuniao', inicioEm: '2026-08-12T10:00:00.000Z', fimEm: '2026-08-12T11:00:00.000Z' },
      usuarioColaborador
    );
    const {
      servico: servicoComBloqueio,
      gerenciador: gerenciadorComBloqueio,
      repositorios
    } = criarServico({ profissional, bloqueiosManuais: [bloqueio] });
    await expect(
      (servicoComBloqueio as unknown as { removerBloqueioManual: (tenantId: string, bloqueioId: string, usuario: UsuarioAutenticado) => Promise<{ id: string }> }).removerBloqueioManual(
        'tenant-1',
        'bloqueio-manual-1',
        usuarioColaborador
      )
    ).resolves.toEqual({ id: 'bloqueio-manual-1' });

    expect(resultado).toEqual(expect.objectContaining({ tipo: 'bloqueio_manual', rotulo: 'Reuniao' }));
    expect(gerenciador.query).toHaveBeenCalledWith(
      'select pg_advisory_xact_lock(hashtextextended($1, 0))',
      ['octaclin:agenda:tenant-1:profissional-1']
    );
    expect(gerenciadorComBloqueio.query).toHaveBeenCalledWith(
      'select pg_advisory_xact_lock(hashtextextended($1, 0))',
      ['octaclin:agenda:tenant-1:profissional-1']
    );
    expect(repositorios.bloqueioManual.remove).toHaveBeenCalledWith(bloqueio);
  });

  it('traduz corrida de sobreposicao ao criar consulta para conflito de horario', async () => {
    const { servico, repositorios } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });
    repositorios.consulta.save.mockRejectedValueOnce(criarErroSobreposicaoAgenda());

    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 60
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');
  });

  it('traduz corrida de sobreposicao ao remarcar consulta para conflito de horario', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleEventId: 'google-event-1',
      notificacoes: {},
      payload: {}
    };
    const { servico, repositorios } = criarServico({ consultas: [consultaExistente] });
    repositorios.consulta.save.mockRejectedValueOnce(criarErroSobreposicaoAgenda());

    await expect(
      servico.remarcarConsulta(
        'tenant-1',
        'consulta-1',
        {
          inicioEm: '2026-07-23T12:00:00.000Z',
          duracaoMinutos: 60
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');
  });

  it('preserva como erro tecnico um 23P01 originado por outra constraint', async () => {
    const erroTecnico = criarErroExclusao('ex_outra_regra_de_exclusao');
    const { servico, repositorios } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });
    repositorios.consulta.save.mockRejectedValueOnce(erroTecnico);

    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 60
        },
        usuarioColaborador
      )
    ).rejects.toBe(erroTecnico);
  });

  it('CV-02a: ficha em DELETION_PENDING não ganha consulta nova (409, nada gravado nem enviado)', async () => {
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({
      paciente: { id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1', statusCicloVida: 'DELETION_PENDING',
        nomeCriptografado: Buffer.from('cripto:Paciente Sintetico') },
      profissional: { id: 'profissional-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Profissional Sintetico') }
    });
    await expect(servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true }, usuarioColaborador))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repositorios.consulta.save).not.toHaveBeenCalled();
    expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    const [[{ where, lock }]] = repositorios.paciente.findOne.mock.calls as unknown as Array<[{ where: Record<string, { _type?: string; _value?: unknown }>; lock: unknown }]>;
    expect(where.statusCicloVida).toMatchObject({ _type: 'not', _value: 'DELETED' });
    expect(lock).toEqual({ mode: 'pessimistic_read' });
  });

  const pacienteSintetico = (statusCicloVida: string) => ({ id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1',
    statusCicloVida, nomeCriptografado: Buffer.from('cripto:Paciente Sintetico') });
  const profissionalSintetico = { id: 'profissional-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Profissional Sintetico') };

  it('CV-02a (R4-684-02): série recorrente não é gravada para ficha DELETION_PENDING (409) nem DELETED (404)', async () => {
    for (const [status, erro] of [['DELETION_PENDING', ConflictException], ['DELETED', NotFoundException]] as const) {
      const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente: pacienteSintetico(status), profissional: profissionalSintetico });
      await expect(servico.criarConsultasRecorrentes('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, frequencia: 'semanal', totalOcorrencias: 2 } as never, usuarioColaborador))
        .rejects.toBeInstanceOf(erro);
      expect(repositorios.recorrencia.save).not.toHaveBeenCalled();
      expect(repositorios.consulta.save).not.toHaveBeenCalled();
      expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    }
  });

  it('CV-02a (R4-684-09): eliminação entre o commit da série e a primeira ocorrência não deixa série vazia', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar } = criarServico({ paciente, profissional: profissionalSintetico });
    const salvarSerie = repositorios.recorrencia.save.getMockImplementation()!;
    repositorios.recorrencia.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
      const salva = await salvarSerie(entrada);
      paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await expect(servico.criarConsultasRecorrentes('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, frequencia: 'semanal', totalOcorrencias: 2 } as never, usuarioColaborador))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repositorios.consulta.save).not.toHaveBeenCalled();
    expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
    expect(repositorios.recorrencia.delete).toHaveBeenCalledWith({ id: 'recorrencia-1', tenantId: 'tenant-1' });
  });

  it('CV-02a (R4-684-09): a limpeza trava a série antes de conferir as ocorrências', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios } = criarServico({ paciente, profissional: profissionalSintetico });
    const ordem: string[] = [];
    repositorios.recorrencia.findOne.mockImplementation(async () => { ordem.push('trava'); return { id: 'recorrencia-1', tenantId: 'tenant-1' }; });
    repositorios.recorrencia.delete.mockImplementation(async () => { ordem.push('apaga'); return { affected: 1 }; });
    const salvarSerie = repositorios.recorrencia.save.getMockImplementation()!;
    repositorios.recorrencia.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
      const salva = await salvarSerie(entrada);
      paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await expect(servico.criarConsultasRecorrentes('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, frequencia: 'semanal', totalOcorrencias: 2 } as never, usuarioColaborador))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repositorios.recorrencia.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'recorrencia-1', tenantId: 'tenant-1' }, lock: { mode: 'pessimistic_write' }
    }));
    expect(ordem).toEqual(['trava', 'apaga']);
  });

  it('CV-02a (R4-684-09): falha da limpeza não substitui o erro original', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios } = criarServico({ paciente, profissional: profissionalSintetico });
    repositorios.recorrencia.delete.mockRejectedValue(new Error('violacao de FK sintetica'));
    const salvarSerie = repositorios.recorrencia.save.getMockImplementation()!;
    repositorios.recorrencia.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
      const salva = await salvarSerie(entrada);
      paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await expect(servico.criarConsultasRecorrentes('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, frequencia: 'semanal', totalOcorrencias: 2 } as never, usuarioColaborador))
      .rejects.toBeInstanceOf(ConflictException);
  });

  it('CV-02a (R4-684-09): série com ocorrência gravada não é apagada quando a eliminação interrompe as seguintes', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios } = criarServico({ paciente, profissional: profissionalSintetico });
    const salvar = repositorios.consulta.save.getMockImplementation()!;
    repositorios.consulta.save.mockImplementation(async (entrada: Record<string, unknown>) => {
      const salva = await salvar(entrada);
      paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await expect(servico.criarConsultasRecorrentes('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, frequencia: 'semanal', totalOcorrencias: 2 } as never, usuarioColaborador))
      .rejects.toBeInstanceOf(ConflictException);
    expect(repositorios.consulta.save).toHaveBeenCalledTimes(1);
    expect(repositorios.recorrencia.delete).not.toHaveBeenCalled();
  });

  it('CV-02a (R4-684-05): replay por referência externa não devolve consulta de ficha DELETED a nenhum papel', async () => {
    for (const usuario of [usuarioColaborador, usuarioProfissional]) {
      const { servico, repositorios } = criarServico({
        paciente: pacienteSintetico('DELETED'), profissional: profissionalSintetico,
        consultas: [{ id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', referenciaExterna: 'ref-sintetica',
          status: 'agendada', inicioEm: new Date('2026-07-22T12:00:00.000Z'), fimEm: new Date('2026-07-22T13:00:00.000Z') }]
      });
      repositorios.profissional.findOne.mockImplementation(async () => (usuario === usuarioProfissional ? profissionalSintetico : null));
      await expect(servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1', referenciaExterna: 'ref-sintetica',
        inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60 }, usuario)).rejects.toBeInstanceOf(NotFoundException);
      expect(repositorios.consulta.save).not.toHaveBeenCalled();
    }
  });

  it('CV-02a (R4-684-06): se a ficha entra em eliminação depois do commit, nada externo sai e o resultado não é gravado', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    const salvar = repositorios.consulta.save.getMockImplementation()!;
    repositorios.consulta.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
      const salva = await salvar(entrada);
      paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true }, usuarioColaborador);
    expect(repositorios.consulta.save).toHaveBeenCalledTimes(1);
    expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it('CV-02a (R4-684-06, opção C; R4-691-10): eliminação confirmada durante a chamada ao Google bloqueia notificações; o evento fica para a fila de remoção', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      paciente.statusCicloVida = 'DELETED';
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-em-voo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
    });
    // R4-788-02: o retrato montado na criação não volta depois da eliminação.
    await expect(servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true }, usuarioColaborador)).rejects.toThrow(NotFoundException);
    expect(googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
    expect(googleCalendar.cancelarEvento).not.toHaveBeenCalled();
    expect(repositorios.consulta.save).toHaveBeenCalledTimes(1);
  });

  it('R4-691-10: DELETION_PENDING durante a chamada ao Google bloqueia notificações sem remoção síncrona do evento', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      paciente.statusCicloVida = 'DELETION_PENDING';
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-em-voo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true }, usuarioColaborador);
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
    expect(googleCalendar.cancelarEvento).not.toHaveBeenCalled();
    expect(repositorios.consulta.save).toHaveBeenCalledTimes(1);
  });

  it('R4-691-15: remarcação importada antes do retorno do POST é a que vai na confirmação', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      const gravada = (await repositorios.consulta.findOne({})) as Record<string, unknown>;
      await repositorios.consulta.save({ ...gravada, status: 'reagendada',
        inicioEm: new Date('2026-07-22T16:00:00.000Z'), fimEm: new Date('2026-07-22T17:00:00.000Z') });
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true };
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true, emailContato: 'sintetico@example.invalid' },
      usuarioColaborador);
    // R4-788-01: o aviso só nasce agora, uma vez, com o horário novo.
    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledTimes(1);
    const { payload } = comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
    expect(payload.consultaInicioEm).toBe('2026-07-22T16:00:00.000Z');
    expect(JSON.stringify(payload)).not.toContain('2026-07-22T12:00:00.000Z');
  });

  it('R4-691-15: consulta cancelada antes do retorno do POST não recebe confirmação de agendamento', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      const gravada = (await repositorios.consulta.findOne({})) as Record<string, unknown>;
      await repositorios.consulta.save({ ...gravada, status: 'cancelada' });
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true };
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true, emailContato: 'sintetico@example.invalid' },
      usuarioColaborador);
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(comunicacoes.conferirMensagemParaRepublicar).not.toHaveBeenCalled();
  });

  describe('R4-779-11: a ficha muda e o resultado do Google é descartado, mas a agenda em que o evento foi visto fica registrada', () => {
    const criado = { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true, destinoComEvento: 'agenda-vista' };
    const novaConsulta = { pacienteId: 'paciente-1', profissionalId: 'profissional-1', inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60,
      enviarNotificacoes: true, emailContato: 'sintetico@example.com' };
    const observadas = (montado: ReturnType<typeof criarServico>) =>
      montado.gerenciador.query.mock.calls.filter(([sql]) => sql === SQL_OBSERVAR_EVENTO_GOOGLE).map(([, parametros]) => (parametros as unknown[])[2]);

    it.each([['na criação, durante o Google', false], ['no reprocessamento, durante os avisos', true]])('%s', async (_nome, reprocessar) => {
      const paciente = pacienteSintetico('ACTIVE');
      const consulta = { id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1', titulo: 'Consulta sintetica', status: 'agendada',
        inicioEm: new Date('2026-07-22T12:00:00.000Z'), fimEm: new Date('2026-07-22T13:00:00.000Z'), timezone: 'America/Sao_Paulo', payload: { emailContato: 'sintetico@example.com' } };
      const montado = criarServico({ paciente, profissional: profissionalSintetico, ...(reprocessar ? { consultas: [consulta] } : {}) });
      const bloquear = () => { paciente.statusCicloVida = 'DELETION_PENDING'; };
      montado.googleCalendar.criarEvento.mockImplementation(async () => {
        if (!reprocessar) bloquear();
        return criado;
      });
      const conferir = montado.comunicacoes.conferirMensagemParaRepublicar.getMockImplementation()!;
      montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => { bloquear(); return conferir(...args); });
      await (reprocessar ? montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)
        : montado.servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador));
      expect(paciente.statusCicloVida).toBe('DELETION_PENDING');
      expect(montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls.length > 0).toBe(reprocessar);
      expect(observadas(montado)).toEqual(['agenda-vista']);
    });
  });

  it('R4-691-44: ficha que entra em eliminação durante a busca da conexão não chega ao adaptador do Google', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, googleCalendar, antesDoEnvio } = criarServico({ paciente, profissional: profissionalSintetico });
    antesDoEnvio.mockImplementationOnce(async () => {
      paciente.statusCicloVida = 'DELETION_PENDING';
      return undefined;
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    expect(googleCalendar.criarEvento).not.toHaveBeenCalled();
  });

  it.each([
    ['DELETION_PENDING', false],
    ['DELETED', false],
    [undefined, true]
  ] as const)('R4-691-44: criação com ficha %s durante o OAuth confirma o POST = %s', async (duranteOAuth, esperado) => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, googleCalendar } = criarServico({ paciente, profissional: profissionalSintetico });
    let confirmou: boolean | undefined;
    googleCalendar.criarEvento.mockImplementationOnce((async (entrada: { confirmarNoEnvio?: () => Promise<boolean> }) => {
      if (duranteOAuth) paciente.statusCicloVida = duranteOAuth;
      confirmou = entrada.confirmarNoEnvio ? await entrada.confirmarNoEnvio() : undefined;
      return confirmou === false
        ? { sincronizado: false, motivo: 'ficha_indisponivel' }
        : { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true };
    }) as never);
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador).catch(() => undefined);
    expect(confirmou).toBe(esperado);
  });

  it('CV-02a (R4-684-10): eliminação durante o e-mail não publica o WhatsApp', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
      paciente.statusCicloVida = 'DELETION_PENDING';
      return undefined;
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    expect(avisosForaDaTransacao(comunicacoes)).toEqual([]);
    expect(comunicacoes.publicarEventoNotificacao.mock.calls).toEqual([['tenant-1', 'mensagem-email']]);
  });

  it('CV-02a (R4-684-10): eliminação entre criar e publicar a mensagem não publica', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, repositorios, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    const salvar = repositorios.consulta.save.getMockImplementation()!;
    repositorios.consulta.save.mockImplementation(async (entrada: Record<string, unknown>) => {
      const salva = await salvar(entrada);
      // Segundo save: o do resumo dos avisos, a última gravação antes de publicar.
      if (repositorios.consulta.save.mock.calls.length === 2) paciente.statusCicloVida = 'DELETION_PENDING';
      return salva;
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    expect(repositorios.consulta.save).toHaveBeenCalledTimes(2);
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it('R4-701-01: mensagem reaproveitada pela chave com a ficha já bloqueada não é publicada', async () => {
    const paciente = pacienteSintetico('ACTIVE');
    const { servico, comunicacoes } = criarServico({ paciente, profissional: profissionalSintetico });
    // O reaproveitamento por chave devolve a mensagem existente sem ler a ficha; a agenda é quem confere antes de publicar.
    comunicacoes.dispararAvisoAgenda.mockImplementationOnce(async () => {
      paciente.statusCicloVida = 'DELETION_PENDING';
      return { id: 'mensagem-existente', status: 'pendente' } as never;
    });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    expect(avisosForaDaTransacao(comunicacoes)).toEqual([]);
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it('R4-691-40: ficha bloqueada dentro da transação de gravação vira ficha_indisponivel, sem mensagem nem publicação', async () => {
    const { servico, repositorios, comunicacoes } = criarServico({
      paciente: pacienteSintetico('ACTIVE'), profissional: profissionalSintetico
    });
    // `null` é a resposta da comunicação quando a ficha, travada em FOR SHARE, já não aceita escrita.
    comunicacoes.dispararAvisoAgenda.mockImplementationOnce(async () => null as never);
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    const chamadas = repositorios.consulta.save.mock.calls;
    const notificacoes = (chamadas[chamadas.length - 1][0] as { notificacoes: Record<string, unknown> }).notificacoes;
    expect(notificacoes.email).toEqual({ status: 'ignorado', motivo: 'ficha_indisponivel' });
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalledTimes(1);
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-whatsapp');
  });

  it('R4-788-04: o canal que não pôde ser gravado fica em falha e no pedido; o outro segue', async () => {
    const { servico, repositorios, comunicacoes, gerenciador } = criarServico({
      paciente: pacienteSintetico('ACTIVE'), profissional: profissionalSintetico
    });
    comunicacoes.dispararAvisoAgenda.mockRejectedValueOnce(new Error('falha sintetica'));
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true,
      emailContato: 'sintetico@example.com', whatsappContato: '5500000000000' }, usuarioColaborador);
    const chamadas = repositorios.consulta.save.mock.calls;
    const notificacoes = (chamadas[chamadas.length - 1][0] as { notificacoes: Record<string, unknown> }).notificacoes;
    expect(notificacoes.email).toEqual({ status: 'falhou', erro: 'Falha ao gravar o aviso; reprocesse para tentar de novo.' });
    expect(notificacoes.whatsapp).toEqual({ status: 'pendente', mensagemId: 'mensagem-whatsapp' });
    const [, devolucao] = gerenciador.query.mock.calls.find(([sql]) => String(sql).startsWith('update outbox_eventos'))!;
    expect(devolucao!.slice(2)).toEqual(['pendente', false, 'aviso_nao_conferido', '{"canais":["email"],"falhas":{"email":1}}']);
    expect(comunicacoes.publicarEventoNotificacao.mock.calls).toEqual([['tenant-1', 'mensagem-whatsapp']]);
  });

  it('CV-02a (R4-684-06, opção C): ficha que segue aceitando escrita não cancela o evento criado', async () => {
    const { servico, googleCalendar } = criarServico({ paciente: pacienteSintetico('ACTIVE'), profissional: profissionalSintetico });
    await servico.criarConsulta('tenant-1', { pacienteId: 'paciente-1', profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60, enviarNotificacoes: true }, usuarioColaborador);
    expect(googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
    expect(googleCalendar.cancelarEvento).not.toHaveBeenCalled();
  });

  it('deve criar consulta, sincronizar Google Calendar e disparar notificacoes', async () => {
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });

    const consulta = await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        local: 'Consultorio central',
        emailContato: 'ana@example.com',
        whatsappContato: '5511992362080',
        enviarNotificacoes: true
      },
      usuarioColaborador
    );

    expect(repositorios.consulta.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        status: 'agendada',
        inicioEm: new Date('2026-07-22T12:00:00.000Z'),
        fimEm: new Date('2026-07-22T13:00:00.000Z')
      })
    );
    expect(googleCalendar.criarEvento).toHaveBeenCalledWith(
      expect.objectContaining({
        resumo: 'Consulta - Ana Paula',
        inicioEm: new Date('2026-07-22T12:00:00.000Z'),
        fimEm: new Date('2026-07-22T13:00:00.000Z'),
        timezone: 'America/Sao_Paulo',
        local: 'Consultorio central',
        emailConvidado: 'ana@example.com'
      })
    );
    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        pacienteId: 'paciente-1',
        canalId: 'canal-email',
        templateId: 'template-email',
        payload: expect.objectContaining({
          destino: 'ana@example.com',
          nomePaciente: 'Ana Paula',
          texto: expect.stringContaining('sua consulta foi agendada para 22/07/2026 as 09:00')
        })
      }),
      expect.objectContaining({ transacao: expect.anything() })
    );
    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-whatsapp',
        templateId: 'template-whatsapp',
        payload: expect.objectContaining({
          destino: '5511992362080',
          observacao: expect.stringContaining('sua consulta foi agendada para 22/07/2026 as 09:00')
        })
      }),
      expect.objectContaining({ transacao: expect.anything() })
    );
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email');
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-whatsapp');
    // R4-691-33: o aviso do agendamento usa a publicação idempotente; só o reprocessamento retoma job retido.
    expect(comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
    expect(consulta.googleEventId).toBe('event-1');
    expect(consulta.notificacoes.email).toEqual(expect.objectContaining({ status: 'pendente' }));
    expect(consulta.notificacoes.whatsapp).toEqual(expect.objectContaining({ status: 'pendente' }));
  });

  describe('CV-02b lote 2: escritas sobre consulta existente respeitam o ciclo de vida da ficha', () => {
    const usuarioAdmin: UsuarioAutenticado = {
      usuarioId: 'usuario-admin-1',
      tenantId: 'tenant-1',
      papel: 'SuperAdmin',
      emailHash: 'hash-admin',
      permissoes: []
    };

    function consultaFixture(sobrescrever: Record<string, unknown> = {}) {
      return {
        id: 'consulta-1',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        titulo: 'Consulta - Paciente Sintetico',
        inicioEm: new Date('2026-07-22T12:00:00.000Z'),
        fimEm: new Date('2026-07-22T13:00:00.000Z'),
        timezone: 'America/Sao_Paulo',
        status: 'agendada',
        googleCalendarId: 'primary',
        googleEventId: 'event-1',
        notificacoes: {},
        payload: {
          pacienteNome: 'Paciente Sintetico',
          emailContato: 'sintetico@example.invalid',
          whatsappContato: '5500000000000'
        },
        criadoEm: new Date('2026-07-20T12:00:00.000Z'),
        atualizadoEm: new Date('2026-07-20T12:00:00.000Z'),
        ...sobrescrever
      };
    }

    function cenario(statusCicloVida: string, consulta = consultaFixture()) {
      const paciente: Record<string, unknown> = {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        usuarioId: 'usuario-paciente-1',
        profissionalResponsavelId: 'profissional-1',
        statusCicloVida
      };
      const montado = criarServico({ consultas: [consulta], pacientes: [paciente] });
      return { ...montado, paciente, consulta };
    }

    /** R4-709-10: executa `efeito` logo depois de o resumo do Google ser gravado (SQL explícito). */
    function aoGravarResumoGoogle(montado: ReturnType<typeof cenario>, efeito: () => void) {
      const original = montado.gerenciador.query.getMockImplementation()!;
      montado.gerenciador.query.mockImplementation(async (sql?: string, parametros?: unknown[]) => {
        const resultado = await original(sql, parametros);
        if (typeof sql === 'string' && sql.includes('SET google_resumo')) efeito();
        return resultado;
      });
    }

    function semEfeitos(montado: ReturnType<typeof cenario>) {
      expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
      expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
      expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
    }

    function ordemDeLocks(montado: ReturnType<typeof cenario>) {
      const ordem = (mock: jest.Mock, modo: string) => {
        const indice = mock.mock.calls.findIndex(
          (chamada) => (chamada[0] as { lock?: { mode?: string } } | undefined)?.lock?.mode === modo
        );
        expect(indice).toBeGreaterThanOrEqual(0);
        return mock.mock.invocationCallOrder[indice];
      };
      expect(ordem(montado.repositorios.paciente.findOne, 'pessimistic_read')).toBeLessThan(
        ordem(montado.repositorios.consulta.findOne, 'pessimistic_write')
      );
    }

    const remarcacao = { inicioEm: '2026-07-23T12:00:00.000Z', duracaoMinutos: 60 };

    it('remarcar: DELETION_PENDING responde 409 sem gravar nem propagar; DELETED responde 404', async () => {
      const pendente = cenario('DELETION_PENDING');
      await expect(pendente.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      semEfeitos(pendente);

      const eliminada = cenario('DELETED');
      await expect(eliminada.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador)).rejects.toThrow(
        new NotFoundException('Consulta nao encontrada.')
      );
      semEfeitos(eliminada);
    });

    it('remarcar: trava a ficha (FOR SHARE) antes da consulta (FOR UPDATE)', async () => {
      const ativo = cenario('ACTIVE');
      await ativo.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador);
      ordemDeLocks(ativo);
      expect(ativo.repositorios.paciente.findOne).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: expect.objectContaining({ _type: 'not', _value: 'DELETED' }) }),
          lock: { mode: 'pessimistic_read' }
        })
      );
    });

    it('remarcar: ficha que entra em eliminação depois do commit não propaga ao Google', async () => {
      const montado = cenario('ACTIVE');
      montado.repositorios.consulta.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return entrada;
      });
      await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador);
      expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
    });

    describe('R4-691-43 / R4-709: escritas no Google ordenadas e resultado só da escrita vigente e mais nova', () => {
      const dezesseis = { inicioEm: '2026-07-23T16:00:00.000Z', duracaoMinutos: 60 };
      const dezoito = { inicioEm: '2026-07-23T18:00:00.000Z', duracaoMinutos: 60 };
      type Decisao = 'vigente' | 'superada' | 'ficha_indisponivel';
      type EntradaAtualizar = { confirmarVigencia?: () => Promise<Decisao> };
      const sucesso = (link: string) => ({ sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: `https://calendar.google/${link}` });
      const falha = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha ao atualizar evento Google Calendar: HTTP 503.' };
      // Estado "no banco" da consulta (o fake relê dele sob lock) e o resumo na coluna própria (R4-709-10).
      const estadoBanco = (montado: ReturnType<typeof cenario>) =>
        montado.repositorios.consulta.linhas('consulta-1')[0] as Record<string, any>;
      const resumo = (montado: ReturnType<typeof cenario>) => estadoBanco(montado).googleResumo;

      it('cenário do achado: A grava 16h, B grava 18h antes do PATCH de A; só B escreve e o resultado é o de B', async () => {
        const montado = cenario('ACTIVE');
        const decisoes: Record<string, Decisao | undefined> = {};
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entradaA: EntradaAtualizar) => {
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            decisoes.a = await entradaA.confirmarVigencia?.();
            return { sincronizado: false, motivo: 'remarcacao_superada' };
          }) as never)
          .mockImplementationOnce((async (entradaB: EntradaAtualizar) => {
            decisoes.b = await entradaB.confirmarVigencia?.();
            return sucesso('b');
          }) as never);
        const resposta = await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(decisoes).toEqual({ a: 'superada', b: 'vigente' });
        expect(resumo(montado)).toEqual(sucesso('b'));
        expect(new Date(resposta.inicioEm).toISOString()).toBe('2026-07-23T18:00:00.000Z');
      });

      it('R4-709-02: sucesso atrasado de A não mascara a falha gravada por B', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entradaA: EntradaAtualizar) => {
            expect(await entradaA.confirmarVigencia?.()).toBe('vigente');
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            return sucesso('a');
          }) as never)
          .mockImplementationOnce((async (entradaB: EntradaAtualizar) => {
            expect(await entradaB.confirmarVigencia?.()).toBe('vigente');
            return falha;
          }) as never);
        await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(resumo(montado)).toEqual(falha);
        // R4-709-19/21: o JSON legado só espelha a coluna (sem número), para o código anterior em rollback.
        expect(estadoBanco(montado).payload).toEqual(expect.objectContaining({
          googleCalendar: estadoBanco(montado).googleResumo
        }));
      });

      it('R4-709-02: falha atrasada de A não apaga o sucesso gravado por B', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entradaA: EntradaAtualizar) => {
            await entradaA.confirmarVigencia?.();
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            return falha;
          }) as never)
          .mockImplementationOnce((async (entradaB: EntradaAtualizar) => {
            await entradaB.confirmarVigencia?.();
            return sucesso('b');
          }) as never);
        await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(resumo(montado)).toEqual(sucesso('b'));
      });

      it('R4-709-07: mesma projeção — falha atrasada do reprocessamento mais antigo não apaga o sucesso do mais novo', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entrada1: EntradaAtualizar) => {
            expect(await entrada1.confirmarVigencia?.()).toBe('vigente');
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            return falha;
          }) as never)
          .mockImplementationOnce((async (entrada2: EntradaAtualizar) => {
            expect(await entrada2.confirmarVigencia?.()).toBe('vigente');
            return sucesso('r2');
          }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(resumo(montado)).toEqual(sucesso('r2'));
        // R4-709-19/21: o JSON legado só espelha a coluna (sem número), para o código anterior em rollback.
        expect(estadoBanco(montado).payload).toEqual(expect.objectContaining({
          googleCalendar: estadoBanco(montado).googleResumo
        }));
      });

      it('R4-709-25: nem o JSON gravado nem a resposta levam número interno do resumo', async () => {
        const montado = cenario('ACTIVE');
        const resposta = (await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)) as unknown as {
          payload: Record<string, unknown>;
          notificacoes: Record<string, unknown>;
        };
        expect(estadoBanco(montado).notificacoes).not.toHaveProperty('googleCalendarSeq');
        expect(estadoBanco(montado).payload).not.toHaveProperty('googleCalendarSeq');
        for (const fonte of [resposta.payload, resposta.notificacoes]) {
          expect(fonte.googleCalendar).toEqual(expect.objectContaining({ sincronizado: true }));
          expect(fonte).not.toHaveProperty('googleCalendarSeq');
        }
      });

      it('R4-709-21/22: JSON regravado por save com retrato velho nunca substitui a coluna na resposta', () => {
        const montado = cenario('ACTIVE');
        const daColuna = { sincronizado: true, calendarId: 'primary', eventId: 'evento-coluna' };
        const velho = { googleCalendar: falha };
        const consulta = Object.assign(consultaFixture(), { googleResumo: daColuna, googleResumoSeq: '3', notificacoes: velho, payload: velho });
        const resposta = (montado.servico as unknown as { mapearResposta(c: unknown): unknown }).mapearResposta(consulta) as unknown as {
          payload: Record<string, unknown>;
          notificacoes: Record<string, unknown>;
        };
        expect(resposta.notificacoes.googleCalendar).toEqual(daColuna);
        expect(resposta.payload.googleCalendar).toEqual(daColuna);
      });

      it('R4-709-30: linha gravada pela v5 (googleCalendarSeq no JSON) não expõe o número na resposta', () => {
        const montado = cenario('ACTIVE');
        const daColuna = { sincronizado: true, calendarId: 'primary', eventId: 'evento-coluna' };
        const v5 = { googleCalendar: daColuna, googleCalendarSeq: '3', lembrete: { enviado: true } };
        for (const seq of ['3', '0']) {
          const consulta = Object.assign(consultaFixture(), { googleResumo: daColuna, googleResumoSeq: seq, notificacoes: { ...v5 }, payload: { ...v5 } });
          const resposta = (montado.servico as unknown as { mapearResposta(c: unknown): unknown }).mapearResposta(consulta) as unknown as {
            payload: Record<string, unknown>;
            notificacoes: Record<string, unknown>;
          };
          for (const fonte of [resposta.payload, resposta.notificacoes]) {
            expect(fonte).not.toHaveProperty('googleCalendarSeq');
            expect(fonte.googleCalendar).toEqual(daColuna);
            expect(fonte.lembrete).toEqual({ enviado: true });
          }
        }
      });

      describe('R4-709-33/34: evento excluído no Google não é recriado nem trocado por "ausente" sem nova evidência', () => {
        const cancelado = { sincronizado: false, motivo: 'evento_google_cancelado' };
        const excluidoNoGoogle = (montado: ReturnType<typeof cenario>) => {
          Object.assign(estadoBanco(montado), {
            googleCalendarId: null,
            googleEventId: null,
            googleResumo: cancelado,
            googleResumoSeq: '3',
            googleEscritaSeq: '3'
          });
        };

        it('R4-709-33: tentar novamente (aviso em falha) não chama o Google e mantém o evento como excluído', async () => {
          const montado = cenario('ACTIVE');
          excluidoNoGoogle(montado);
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
          expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
          expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
          expect(resumo(montado)).toEqual(cancelado);
          // R4-709-38/39: a evidência fica no número em que foi confirmada; a escrita sem Google não a regrava.
          expect(estadoBanco(montado).googleResumoSeq).toBe('3');
          expect(estadoBanco(montado).googleEventId).toBeNull();
          expect(resposta.notificacoes?.googleCalendar).toEqual(cancelado);
          // Os avisos continuam sendo reprocessados.
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalled();
        });

        it('R4-709-33: sem o resumo de evento excluído, a consulta sem vínculo continua criando o evento', async () => {
          const montado = cenario('ACTIVE');
          Object.assign(estadoBanco(montado), { googleCalendarId: null, googleEventId: null });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
        });

        it('R4-709-34: remarcação local sem vínculo preserva "evento excluído" (não vira "ausente")', async () => {
          const montado = cenario('ACTIVE');
          excluidoNoGoogle(montado);
          const resposta = await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
          expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
          expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
          expect(resumo(montado)).toEqual(cancelado);
          // R4-709-38/39: a evidência fica no número em que foi confirmada; a escrita sem Google não a regrava.
          expect(estadoBanco(montado).googleResumoSeq).toBe('3');
          expect(new Date(resposta.inicioEm).toISOString()).toBe('2026-07-23T16:00:00.000Z');
        });

        it('CV-04 fatia 4b: remarcação sem vínculo e sem evento excluído cria o evento, já no horário novo', async () => {
          const montado = cenario('ACTIVE');
          Object.assign(estadoBanco(montado), { googleCalendarId: null, googleEventId: null });
          await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
          expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
          expect(montado.googleCalendar.criarEvento).toHaveBeenCalledWith(expect.objectContaining({ inicioEm: new Date(dezesseis.inicioEm) }));
          expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
        });
      });

      describe('R4-709-38/39: exclusão confirmada por outra tentativa durante o OAuth ou a chamada ao Google', () => {
        const cancelado = { sincronizado: false, motivo: 'evento_google_cancelado' };
        type EntradaCriar = { confirmarVigencia?: (destino?: string) => Promise<Decisao> };
        const semVinculo = (montado: ReturnType<typeof cenario>) =>
          Object.assign(estadoBanco(montado), {
            googleCalendarId: null,
            googleEventId: null,
            googleResumo: { sincronizado: false, motivo: 'evento_google_ausente' },
            googleResumoSeq: '1',
            googleEscritaSeq: '1',
            googleDestinos: [],
            googleDestinosSeq: '1'
          });
        /** Quem não usa a fila (a Central) confirmou a exclusão enquanto A estava no Google. */
        const excluirPelaCentral = (montado: ReturnType<typeof cenario>) =>
          Object.assign(estadoBanco(montado), { googleResumo: cancelado, googleResumoSeq: '3', googleEscritaSeq: '3' });

        it('R4-709-38: POST de A não sai quando B confirmou a exclusão enquanto A esperava o OAuth', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          let decisaoA: Decisao | undefined;
          montado.googleCalendar.criarEvento
            .mockImplementationOnce((async (entradaA: EntradaCriar) => {
              excluirPelaCentral(montado);
              decisaoA = await entradaA.confirmarVigencia?.();
              return decisaoA === 'vigente'
                ? { ...sucesso('a'), criadoAgora: true }
                : { sincronizado: false, motivo: 'remarcacao_superada' };
            }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(decisaoA).toBe('superada');
          expect(resumo(montado)).toEqual(cancelado);
          expect(estadoBanco(montado).googleEventId).toBeNull();
          expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
          // Os avisos continuam.
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalled();
        });

        it('R4-709-38: controle — sem exclusão de outra tentativa, a decisão do POST é "vigente"', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          let decisao: Decisao | undefined;
          montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: EntradaCriar) => {
            decisao = await entrada.confirmarVigencia?.('marca-da-agenda');
            expect(estadoBanco(montado).googleDestinos).toEqual(['marca-da-agenda']);
            return sucesso('a');
          }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(decisao).toBe('vigente');
          expect(estadoBanco(montado).googleEventId).toBe('event-1');
        });

        it('R4-709-38: sucesso atrasado de A (POST já enviado) não vincula sobre a exclusão mais nova de B', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          montado.googleCalendar.criarEvento
            .mockImplementationOnce((async () => {
              excluirPelaCentral(montado);
              return { ...sucesso('a'), criadoAgora: true };
            }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(estadoBanco(montado).googleEventId).toBeNull();
          expect(resumo(montado)).toEqual(cancelado);
          expect(estadoBanco(montado).googleResumoSeq).toBe('3');
        });

        it('R4-709-42: cancelamento com o POST do reprocessamento em voo: o evento vinculado é cancelado no Google', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          montado.googleCalendar.criarEvento.mockImplementationOnce((async () => {
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            return { ...sucesso('a'), criadoAgora: true };
          }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
          expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'primary', eventId: 'event-1' }));
          expect(estadoBanco(montado)).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
          expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
        });

        it('R4-709-42: controle — PATCH de consulta vinculada cancelada no meio: só o cancelamento propaga o DELETE', async () => {
          const montado = cenario('ACTIVE');
          montado.googleCalendar.atualizarEvento.mockImplementationOnce((async () => {
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            return sucesso('a');
          }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
        });

        it('R4-709-44: remarcação durante o OAuth do POST: o evento nasce uma vez, com o horário novo', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: EntradaCriar) => {
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            return (await entrada.confirmarVigencia?.()) === 'vigente'
              ? sucesso('a')
              : { sincronizado: false, motivo: 'remarcacao_superada' };
          }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(2);
          expect(montado.googleCalendar.criarEvento).toHaveBeenLastCalledWith(expect.objectContaining({ inicioEm: new Date(dezoito.inicioEm) }));
          expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
          expect(montado.fila.size).toBe(0);
        });

        describe('R4-709-49: POST enviado com resposta perdida e consulta cancelada no meio', () => {
          const incerta = {
            sincronizado: false,
            motivo: 'falha_google_calendar',
            erro: ERRO_EVENTO_GOOGLE_INCERTO,
            envioIncertoEm: expect.any(String),
            envioIncertoDesde: expect.any(String)
          };
          /** Como o adaptador: a agenda que vai receber o POST é registrada na última conferência antes dele. */
          const enviar = async (entrada: unknown) => {
            expect(await (entrada as { confirmarVigencia: (agenda: string) => Promise<Decisao> }).confirmarVigencia('agenda-a')).toBe('vigente');
          };
          const respostaPerdida = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'rede', envioIncerto: true };
          /** O envio registra a agenda antes de sair, e a resposta se perde. */
          const perderResposta = (async (entrada: unknown) => { await enviar(entrada); return respostaPerdida; }) as never;
          /** CV-04 fatia 4b: o pedido do cancelamento confere em seguida, mas a criação ainda pode estar chegando ao Google. */
          const aindaNaoAchou = { sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true, eventoNaoEncontrado: true };

          it('a consulta cancelada fica com pendência reprocessável (não "ausente")', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(aindaNaoAchou);
            montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: unknown) => {
              await enviar(entrada);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              return respostaPerdida;
            }) as never);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(estadoBanco(montado).status).toBe('cancelada');
            expect(resumo(montado)).toEqual(incerta);
            expect(estadoBanco(montado).googleEventId).toBeNull();
            expect(montado.fila.get('consulta-1')).toEqual(expect.objectContaining({ estado: 'pendente', erro: 'falha_google_calendar' }));
          });

          it('tentar de novo confere o id da consulta no Google e apaga o evento ativo', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: unknown) => {
              await enviar(entrada);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              return respostaPerdida;
            }) as never);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(sucesso('a'));
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledWith(
              expect.objectContaining({ consultaId: 'consulta-1', envioIncertoDesde: expect.any(String) })
            );
            expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(1);
            expect(estadoBanco(montado)).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
            expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
          });

          it('conferência que falha mantém a pendência', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: unknown) => {
              await enviar(entrada);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              return respostaPerdida;
            }) as never);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(respostaPerdida);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(resumo(montado)).toEqual(incerta);
          });

          it('conferência sem evento no Google troca a pendência por "ausente"', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(aindaNaoAchou);
            montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: unknown) => {
              await enviar(entrada);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              return respostaPerdida;
            }) as never);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledTimes(2);
            expect(resumo(montado)).toEqual({ sincronizado: false, motivo: 'evento_google_ausente' });
          });

          it('R4-709-53 (cenário A): falha de OAuth na tentativa seguinte não apaga a pendência; cancelar ainda confere e apaga', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.criarEvento
              .mockImplementationOnce(perderResposta)
              .mockResolvedValueOnce({ sincronizado: false, motivo: 'falha_google_calendar', erro: 'HTTP 503 oauth sintetico' });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(2);
            expect(resumo(montado)).toEqual(incerta);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(sucesso('a'));
            const momentoDoEnvio = (resumo(montado) as { envioIncertoDesde?: string }).envioIncertoDesde;
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledTimes(1);
            // R4-709-60: a conferência recebe o momento do envio incerto para limitar a listagem do calendário.
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledWith(
              expect.objectContaining({ consultaId: 'consulta-1', envioIncertoDesde: momentoDoEnvio })
            );
            expect(estadoBanco(montado)).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
          });

          it('R4-709-62: segundo POST incerto (409 sem recuperação) não tira o primeiro envio da cobertura da conferência', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            const primeiro = '2026-07-01T08:00:00.000Z';
            montado.googleCalendar.criarEvento.mockImplementationOnce(perderResposta).mockImplementationOnce(perderResposta);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            Object.assign(estadoBanco(montado).googleResumo, { envioIncertoEm: primeiro, envioIncertoDesde: primeiro });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.criarEvento).toHaveBeenCalledTimes(2);
            expect(resumo(montado)).toEqual(expect.objectContaining({ envioIncertoDesde: primeiro }));
            expect((resumo(montado) as { envioIncertoEm?: string }).envioIncertoEm).not.toBe(primeiro);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(sucesso('a'));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledWith(
              expect.objectContaining({ consultaId: 'consulta-1', envioIncertoDesde: primeiro })
            );
          });

          it('R4-709-54: 404 logo depois do envio incerto mantém a pendência e a próxima tentativa confere de novo', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(aindaNaoAchou);
            montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: unknown) => {
              await enviar(entrada);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              return respostaPerdida;
            }) as never);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(aindaNaoAchou);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(resumo(montado)).toEqual(incerta);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(sucesso('a'));
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledTimes(3);
            expect(estadoBanco(montado)).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
          });

          it('cancelar a consulta com a resposta do POST perdida antes confere e apaga o evento', async () => {
            const montado = cenario('ACTIVE');
            semVinculo(montado);
            montado.googleCalendar.criarEvento.mockImplementationOnce(perderResposta);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(resumo(montado)).toEqual(incerta);
            montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce(sucesso('a'));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledTimes(1);
            expect(estadoBanco(montado)).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
          });

          it('controle — consulta cancelada com "ausente" comum não chama o Google ao tentar de novo', async () => {
            const montado = cenario('ACTIVE');
            // A lista de agendas conta a história inteira e está vazia: nada foi enviado.
            Object.assign(semVinculo(montado), { googleDestinos: [], googleDestinosSeq: '1' });
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).not.toHaveBeenCalled();
            expect(resumo(montado)).toEqual({ sincronizado: false, motivo: 'evento_google_ausente' });
          });
        });

        it('R4-709-47: importação que adota o evento ativo sobre a exclusão troca o aviso por falha reprocessável', async () => {
          const montado = cenario('ACTIVE');
          Object.assign(semVinculo(montado), { googleResumo: cancelado, googleResumoSeq: '1' });
          expect(await montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-1', 'primary', 'escrita', 'https://calendar.google/restaurado')).toBe(true);
          expect(estadoBanco(montado)).toEqual(expect.objectContaining({ googleEventId: 'event-1', googleResumoSeq: '1' }));
          expect(resumo(montado)).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO });
        });

        it('R4-709-47: controle — adoção de evento cancelado mantém a exclusão', async () => {
          const montado = cenario('ACTIVE');
          Object.assign(semVinculo(montado), { googleResumo: cancelado, googleResumoSeq: '1' });
          await montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-1', 'primary', 'cancelamento');
          expect(resumo(montado)).toEqual(cancelado);
        });

        it('R4-709-39: remarcação local durante a chamada de A não descarta a exclusão que A confirmou', async () => {
          const montado = cenario('ACTIVE');
          semVinculo(montado);
          montado.googleCalendar.criarEvento.mockImplementationOnce((async () => {
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            return cancelado;
          }) as never);
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(resumo(montado)).toEqual(cancelado);
          expect(estadoBanco(montado).googleResumoSeq).toBe('2');
          expect(estadoBanco(montado).googleEventId).toBeNull();
          expect(resposta.notificacoes?.googleCalendar).toEqual(cancelado);
          expect(new Date(estadoBanco(montado).inicioEm).toISOString()).toBe('2026-07-23T18:00:00.000Z');
          expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
        });
      });

      it('R4-709-07: controle de ordem — o resultado da escrita mais nova substitui o da mais antiga', async () => {
        const montado = cenario('ACTIVE');
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(estadoBanco(montado).googleResumoSeq).toBe('1');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async () => falha) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(resumo(montado)).toEqual(falha);
        expect(estadoBanco(montado).googleResumoSeq).toBe('2');
        expect(estadoBanco(montado).googleEscritaSeq).toBe('2');
      });

      it('R4-709-07: sucesso de projeção superada não vira resumo, e o envio se repete com o conteúdo de agora', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
          expect(await entrada.confirmarVigencia?.()).toBe('vigente');
          // A consulta muda depois do PATCH, sem pedir outro envio.
          Object.assign(estadoBanco(montado), { inicioEm: new Date('2026-07-24T10:00:00.000Z'), fimEm: new Date('2026-07-24T11:00:00.000Z') });
          return sucesso('superado');
        }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.googleCalendar.atualizarEvento).toHaveBeenCalledTimes(2);
        expect(montado.googleCalendar.atualizarEvento).toHaveBeenLastCalledWith(expect.objectContaining({ inicioEm: new Date('2026-07-24T10:00:00.000Z') }));
        expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true, htmlLink: 'https://calendar.google/event-editado' }));
        expect(estadoBanco(montado).googleResumoSeq).toBe('2');
      });

      it('R4-709-07: "superada" devolvida pelo adaptador nunca vira resumo, mesmo se o conteúdo voltou ao da escrita (A → B → A)', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
          const estado = estadoBanco(montado);
          const original = { inicioEm: estado.inicioEm, fimEm: estado.fimEm };
          Object.assign(estado, { inicioEm: new Date('2026-07-24T10:00:00.000Z'), fimEm: new Date('2026-07-24T11:00:00.000Z') });
          expect(await entrada.confirmarVigencia?.()).toBe('superada');
          // Outra remarcação devolve o horário original antes de esta escrita gravar o resultado.
          Object.assign(estado, original);
          return { sincronizado: false, motivo: 'remarcacao_superada' };
        }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.googleCalendar.atualizarEvento).toHaveBeenCalledTimes(2);
        expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
        // R4-798-04: a que não saiu não gasta número; só a repetição tem um.
        expect(estadoBanco(montado).googleEscritaSeq).toBe('1');
        expect(estadoBanco(montado).googleResumoSeq).toBe('1');
      });

      it('controle: sem concorrência, a escrita é vigente e o resultado é gravado com o número da escrita', async () => {
        const montado = cenario('ACTIVE');
        let decisao: Decisao | undefined;
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
          decisao = await entrada.confirmarVigencia?.();
          return sucesso('a');
        }) as never);
        await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(decisao).toBe('vigente');
        expect(resumo(montado)).toEqual(sucesso('a'));
        expect(estadoBanco(montado)).toEqual(expect.objectContaining({ googleResumoSeq: '1', googleEscritaSeq: '1' }));
      });

      it('R4-709-09/10: a resposta projeta o resumo da coluna nos campos de antes, sem sequências nem metadados', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async () => sucesso('a')) as never);
        const resposta = await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(estadoBanco(montado).googleResumoSeq).toBe('1');
        expect(resposta.notificacoes.googleCalendar).toEqual(sucesso('a'));
        expect((resposta.payload as Record<string, unknown>).googleCalendar).toEqual(sucesso('a'));
        expect(JSON.stringify(resposta)).not.toContain('ordemEscrita');
        expect(JSON.stringify(resposta)).not.toContain('escritaGoogle');
        expect(JSON.stringify(resposta)).not.toMatch(/googleResumo|ResumoSeq|EscritaSeq|criadoAgora/);
      });

      it('R4-709-12: consulta concluída e vinculada é reprocessada com PATCH vigente e grava o resultado', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ status: 'concluida' }));
        let decisao: Decisao | undefined;
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
          decisao = await entrada.confirmarVigencia?.();
          return sucesso('concluida');
        }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(decisao).toBe('vigente');
        expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
        expect(resumo(montado)).toEqual(sucesso('concluida'));
      });

      it('R4-709-10: save posterior de outro escritor com cópia antiga não apaga resumo nem vínculo (colunas protegidas)', async () => {
        const montado = cenario('ACTIVE');
        const copiaAntiga = { ...estadoBanco(montado) };
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(resumo(montado)).toEqual(expect.objectContaining({ sincronizado: true }));
        // Ex.: confirmação por WhatsApp ou lembrete gravando `notificacoes` a partir da leitura anterior.
        await montado.repositorios.consulta.save({ ...copiaAntiga, notificacoes: { confirmacaoPaciente: { status: 'confirmada' } } });
        expect(estadoBanco(montado)).toEqual(expect.objectContaining({
          googleEventId: 'event-1',
          googleResumo: expect.objectContaining({ sincronizado: true }),
          googleResumoSeq: '1'
        }));
        const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(resposta.notificacoes.googleCalendar).toEqual(expect.objectContaining({ sincronizado: true }));
      });

      it('R4-709-03: ficha que entra em eliminação antes da decisão não é escrita (decisão sob lock)', async () => {
        const montado = cenario('ACTIVE');
        let decisao: Decisao | undefined;
        montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          decisao = await entrada.confirmarVigencia?.();
          return { sincronizado: false, motivo: 'ficha_indisponivel' };
        }) as never);
        await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezesseis, usuarioColaborador);
        expect(decisao).toBe('ficha_indisponivel');
      });

      it('reprocessar: superado por remarcação concorrente não escreve e mantém o resultado de B', async () => {
        const montado = cenario('ACTIVE');
        const decisoes: Record<string, Decisao | undefined> = {};
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entrada: EntradaAtualizar) => {
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            decisoes.reprocessamento = await entrada.confirmarVigencia?.();
            return { sincronizado: false, motivo: 'remarcacao_superada' };
          }) as never)
          .mockImplementationOnce((async (entrada: EntradaAtualizar) => {
            decisoes.remarcacao = await entrada.confirmarVigencia?.();
            return sucesso('b');
          }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(decisoes).toEqual({ reprocessamento: 'superada', remarcacao: 'vigente' });
        expect(resumo(montado)).toEqual(sucesso('b'));
        // R4-709-19/21: o JSON legado só espelha a coluna (sem número), para o código anterior em rollback.
        expect(estadoBanco(montado).payload).toEqual(expect.objectContaining({
          googleCalendar: estadoBanco(montado).googleResumo
        }));
      });

      it('R4-709-02: sucesso atrasado do reprocessamento não mascara a falha da remarcação vigente', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento
          .mockImplementationOnce((async (entrada: EntradaAtualizar) => {
            await entrada.confirmarVigencia?.();
            await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', dezoito, usuarioColaborador);
            return sucesso('r');
          }) as never)
          .mockImplementationOnce((async (entrada: EntradaAtualizar) => {
            await entrada.confirmarVigencia?.();
            return falha;
          }) as never);
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(resumo(montado)).toEqual(falha);
      });
    });

    it('registrar desfecho: DELETION_PENDING responde 409; DELETED responde 404', async () => {
      const pendente = cenario('DELETION_PENDING');
      await expect(
        pendente.servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'concluida' }, usuarioColaborador)
      ).rejects.toThrow(new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA));
      semEfeitos(pendente);

      const eliminada = cenario('DELETED');
      await expect(
        eliminada.servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'concluida' }, usuarioColaborador)
      ).rejects.toThrow(new NotFoundException('Consulta nao encontrada.'));
      semEfeitos(eliminada);
    });

    it('decidir reagendamento após falta: DELETION_PENDING responde 409; DELETED responde o 404 da falta', async () => {
      const falta = consultaFixture({
        status: 'falta',
        payload: { reagendamentoAposFalta: { estado: 'pendente', registradoEm: '2026-07-22T13:00:00.000Z' } }
      });
      const pendente = cenario('DELETION_PENDING', falta);
      await expect(pendente.servico.decidirReagendamentoAposFalta('tenant-1', 'consulta-1', 'aprovar', usuarioAdmin)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      semEfeitos(pendente);

      const eliminada = cenario('DELETED', consultaFixture({ ...falta }));
      await expect(eliminada.servico.decidirReagendamentoAposFalta('tenant-1', 'consulta-1', 'aprovar', usuarioAdmin)).rejects.toThrow(
        new NotFoundException('Falta nao encontrada.')
      );
      semEfeitos(eliminada);
    });

    it('cancelar em DELETION_PENDING é permitido: cancela no Google e não notifica o paciente', async () => {
      const montado = cenario('DELETION_PENDING');
      const consulta = await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      expect(consulta.status).toBe('cancelada');
      expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledWith({
        consultaId: 'consulta-1', calendarId: 'primary', eventId: 'event-1', credenciais: undefined, decidirAvisoNoEnvio: expect.any(Function)
      });
      expect(montado.avisosDoDelete).toEqual(['silencioso']);
      expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
      expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
      ordemDeLocks(montado);
    });

    it('cancelar em ficha ACTIVE continua notificando o paciente (controle)', async () => {
      const montado = cenario('ACTIVE');
      await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalled();
    });

    it('cancelar: ficha que entra em eliminação depois do commit não notifica o paciente', async () => {
      const montado = cenario('ACTIVE');
      montado.googleCalendar.cancelarEvento.mockImplementationOnce(async () => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
      });
      await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      expect(avisosForaDaTransacao(montado.comunicacoes)).toEqual([]);
      expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
    });

    it('cancelar em DELETED responde 404 sem gravar nem propagar, por qualquer caminho humano', async () => {
      const console = cenario('DELETED');
      await expect(console.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).rejects.toThrow(
        new NotFoundException('Consulta nao encontrada.')
      );
      semEfeitos(console);

      const desfecho = cenario('DELETED');
      await expect(
        desfecho.servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'cancelada' }, usuarioColaborador)
      ).rejects.toBeInstanceOf(NotFoundException);
      semEfeitos(desfecho);

      const portal = cenario('DELETED');
      await expect(portal.servico.desmarcarConsultaPeloPaciente('tenant-1', 'consulta-1', 'usuario-paciente-1')).rejects.toBeInstanceOf(
        NotFoundException
      );
      semEfeitos(portal);
    });

    it('desmarcar pelo portal e desfecho cancelada continuam em DELETION_PENDING, sem notificar', async () => {
      const portal = cenario('DELETION_PENDING');
      await expect(portal.servico.desmarcarConsultaPeloPaciente('tenant-1', 'consulta-1', 'usuario-paciente-1')).resolves.toEqual({
        id: 'consulta-1',
        status: 'cancelada'
      });
      expect(portal.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();

      const desfecho = cenario('DELETION_PENDING');
      const consulta = await desfecho.servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'cancelada' }, usuarioColaborador);
      expect(consulta.status).toBe('cancelada');
      expect(desfecho.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    });

    it('cancelamento vindo do Google: aplica em DELETION_PENDING e é ignorado em DELETED', async () => {
      const pendente = cenario('DELETION_PENDING');
      const cancelada = await pendente.servico.cancelarConsultaComoSistema('tenant-1', 'consulta-1', {}, 'profissional-1', 'event-1');
      expect(cancelada?.status).toBe('cancelada');

      const eliminada = cenario('DELETED');
      await expect(
        eliminada.servico.cancelarConsultaComoSistema('tenant-1', 'consulta-1', {}, 'profissional-1', 'event-1')
      ).resolves.toBeUndefined();
      semEfeitos(eliminada);
    });

    it('reprocessar integrações: DELETION_PENDING responde 409; DELETED responde 404; nada externo sai', async () => {
      const pendente = cenario('DELETION_PENDING');
      await expect(pendente.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      semEfeitos(pendente);

      const eliminada = cenario('DELETED');
      await expect(eliminada.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)).rejects.toThrow(
        new NotFoundException('Consulta nao encontrada.')
      );
      semEfeitos(eliminada);
    });

    it('reprocessar integrações: eliminação durante a chamada externa não grava o resultado', async () => {
      const montado = cenario('ACTIVE');
      montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
      });
      await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
      expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
    });

    it('duplicar: origem de ficha DELETED responde 404 da consulta; DELETION_PENDING responde 409', async () => {
      const eliminada = cenario('DELETED');
      await expect(
        eliminada.servico.duplicarConsulta('tenant-1', 'consulta-1', { inicioEm: '2026-07-29T12:00:00.000Z' }, usuarioColaborador)
      ).rejects.toThrow(new NotFoundException('Consulta nao encontrada.'));
      semEfeitos(eliminada);

      const pendente = cenario('DELETION_PENDING');
      await expect(
        pendente.servico.duplicarConsulta('tenant-1', 'consulta-1', { inicioEm: '2026-07-29T12:00:00.000Z' }, usuarioColaborador)
      ).rejects.toThrow(new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA));
      semEfeitos(pendente);
    });

    describe('revisão R4 da #691', () => {
      it('R4-691-01: cancelar em DELETION_PENDING remove o evento do Google sem avisar os convidados', async () => {
        const montado = cenario('DELETION_PENDING');
        await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
        expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'primary', eventId: 'event-1' }));
        expect(montado.avisosDoDelete).toEqual(['silencioso']);
      });

      it('R4-691-01: ficha que entra em eliminação depois do commit também cancela no Google sem aviso', async () => {
        const montado = cenario('ACTIVE');
        montado.repositorios.consulta.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return entrada;
        });
        await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
        expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
        expect(montado.avisosDoDelete).toEqual(['silencioso']);
      });

      it('R4-691-01: ficha ACTIVE mantém o aviso normal do Google (controle)', async () => {
        const montado = cenario('ACTIVE');
        await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
        expect(montado.avisosDoDelete).toEqual(['notificar']);
      });

      describe('R4-691-44: o aviso do Google no cancelamento é decidido pela leitura no momento do DELETE', () => {
        type Decisao = 'notificar' | 'silencioso' | 'abortar';
        async function cancelarComTransicao(inicial: 'ACTIVE' | 'DELETION_PENDING', duranteOAuth?: 'DELETION_PENDING' | 'DELETED') {
          const montado = cenario(inicial);
          let decisao: Decisao | undefined;
          montado.googleCalendar.cancelarEvento.mockImplementationOnce((async (entrada: { decidirAvisoNoEnvio?: () => Promise<Decisao> }) => {
            if (duranteOAuth) montado.paciente.statusCicloVida = duranteOAuth;
            decisao = await entrada.decidirAvisoNoEnvio?.();
            return decisao === 'abortar'
              ? { sincronizado: false, motivo: 'ficha_indisponivel' }
              : { sincronizado: true, calendarId: 'primary', eventId: 'event-1' };
          }) as never);
          const resposta = await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador).catch((erro: unknown) => erro);
          return { decisao, resposta };
        }

        it('ficha que entra em eliminação durante o OAuth: DELETE sem aviso', async () => {
          await expect(cancelarComTransicao('ACTIVE', 'DELETION_PENDING')).resolves.toEqual(expect.objectContaining({ decisao: 'silencioso' }));
        });

        it('ficha eliminada durante o OAuth: o DELETE é abortado e a resposta é o 404 uniforme', async () => {
          const { decisao, resposta } = await cancelarComTransicao('ACTIVE', 'DELETED');
          expect(decisao).toBe('abortar');
          expect(resposta).toEqual(new NotFoundException('Consulta nao encontrada.'));
        });

        it('controles: ficha ativa avisa; ficha já em eliminação segue silenciosa', async () => {
          await expect(cancelarComTransicao('ACTIVE')).resolves.toEqual(expect.objectContaining({ decisao: 'notificar' }));
          await expect(cancelarComTransicao('DELETION_PENDING')).resolves.toEqual(expect.objectContaining({ decisao: 'silencioso' }));
        });
      });

      describe('R4-691-44: POST e PATCH conferem a ficha depois do token OAuth', () => {
        type Chamada = 'criarEvento' | 'atualizarEvento';
        type Entrada = { confirmarNoEnvio?: () => Promise<boolean> };
        function capturarConfirmacao(montado: ReturnType<typeof cenario>, chamada: Chamada, duranteOAuth?: string) {
          const capturado: { confirmou?: boolean } = {};
          montado.googleCalendar[chamada].mockImplementationOnce((async (entrada: Entrada) => {
            if (duranteOAuth) montado.paciente.statusCicloVida = duranteOAuth;
            capturado.confirmou = entrada.confirmarNoEnvio ? await entrada.confirmarNoEnvio() : undefined;
            return capturado.confirmou === false
              ? { sincronizado: false, motivo: 'ficha_indisponivel' }
              : { sincronizado: true, calendarId: 'primary', eventId: 'event-1' };
          }) as never);
          return capturado;
        }

        it.each(['DELETION_PENDING', 'DELETED'])('remarcação: ficha em %s durante o OAuth não chega ao PATCH', async (estado) => {
          const montado = cenario('ACTIVE');
          const capturado = capturarConfirmacao(montado, 'atualizarEvento', estado);
          await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador).catch(() => undefined);
          expect(capturado.confirmou).toBe(false);
        });

        it('remarcação, controle: ficha ativa confirma o PATCH', async () => {
          const montado = cenario('ACTIVE');
          const capturado = capturarConfirmacao(montado, 'atualizarEvento');
          await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador);
          expect(capturado.confirmou).toBe(true);
        });

        it.each([
          ['atualizarEvento', consultaFixture()],
          ['criarEvento', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined })]
        ] as const)('reprocessar (%s): ficha em eliminação durante o OAuth não chega ao Google', async (chamada, consulta) => {
          const montado = cenario('ACTIVE', consulta);
          const capturado = capturarConfirmacao(montado, chamada, 'DELETION_PENDING');
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador).catch(() => undefined);
          expect(capturado.confirmou).toBe(false);
        });

        it('reprocessar, controle: ficha ativa confirma', async () => {
          const montado = cenario('ACTIVE');
          const capturado = capturarConfirmacao(montado, 'atualizarEvento');
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(capturado.confirmou).toBe(true);
        });

        it.each([
          ['DELETION_PENDING', 'silencioso'],
          ['DELETED', 'abortar'],
          [undefined, 'notificar']
        ] as const)('reprocessar cancelamento: ficha %s durante o OAuth decide %s', async (duranteOAuth, esperado) => {
          const montado = cenario('ACTIVE', consultaFixture({ status: 'cancelada' }));
          let decisao: string | undefined;
          montado.googleCalendar.cancelarEvento.mockImplementationOnce((async (entrada: { decidirAvisoNoEnvio?: () => Promise<string> }) => {
            if (duranteOAuth) montado.paciente.statusCicloVida = duranteOAuth;
            decisao = await entrada.decidirAvisoNoEnvio?.();
            return decisao === 'abortar' ? { sincronizado: false, motivo: 'ficha_indisponivel' } : { sincronizado: true, calendarId: 'primary', eventId: 'event-1' };
          }) as never);
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador).catch(() => undefined);
          expect(decisao).toBe(esperado);
        });
      });

      it('R4-691-03: remarcação não grava o resultado do Google se a ficha entrou em eliminação durante a chamada', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
        });
        await montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador);
        // Um save só: o da remarcação, antes do Google.
        expect(montado.repositorios.consulta.save).toHaveBeenCalledTimes(1);
      });

      it('R4-691-03/11: cancelamento com ficha eliminada durante a chamada não grava e responde 404, sem DTO nem aviso', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.cancelarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
        });
        await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        // O cancelamento e o resumo dos avisos, na mesma transação.
        expect(montado.repositorios.consulta.save).toHaveBeenCalledTimes(2);
        expect(avisosForaDaTransacao(montado.comunicacoes)).toEqual([]);
        expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
      });

      it('R4-691-11: remarcação com ficha eliminada durante a chamada responde 404 sem gravar o resultado', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
        });
        await expect(montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(montado.repositorios.consulta.save).toHaveBeenCalledTimes(1);
      });

      it('R4-691-11: remarcação com ficha DELETED depois do commit responde 404 sem chamar o Google', async () => {
        const montado = cenario('ACTIVE');
        montado.antesDoEnvio.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return undefined;
        });
        await expect(montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-11: remarcação em DELETION_PENDING durante a chamada devolve a consulta sem gravar (controle)', async () => {
        const montado = cenario('ACTIVE');
        montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event-editado' };
        });
        await expect(
          montado.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador)
        ).resolves.toEqual(expect.objectContaining({ id: 'consulta-1' }));
        expect(montado.repositorios.consulta.save).toHaveBeenCalledTimes(1);
      });

      it('R4-691-03: cancelamento em DELETION_PENDING registra o resultado do Google (finalidade protetiva)', async () => {
        const montado = cenario('DELETION_PENDING');
        await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
        // R4-709-10: o resultado do Google é gravado por SQL explícito; o save é só o do cancelamento.
        expect(montado.repositorios.consulta.save).toHaveBeenCalledTimes(1);
        expect(montado.repositorios.consulta.linhas('consulta-1')[0]).toEqual(
          expect.objectContaining({ googleResumo: expect.objectContaining({ sincronizado: true }), googleResumoSeq: '1' })
        );
      });

      it('R4-691-02: reprocessar não chama o Google nem os canais se a ficha entrou em eliminação depois do commit', async () => {
        const montado = cenario('ACTIVE');
        montado.antesDoEnvio.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return undefined;
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        semEfeitos(montado);
      });

      it('R4-691-02/10: reprocessar em DELETION_PENDING durante o Google não notifica, não grava e não remove o evento', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined }));
        montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
        expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
        expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        // A ficha pode voltar a aceitar escrita e outra tentativa adotar o mesmo id: sem remoção síncrona.
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-10: em DELETION_PENDING a ausência de vínculo não autoriza a remoção (outra tentativa pode adotar depois)', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined }));
        montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        // Sem vínculo no momento da decisão, mas a ficha não é terminal: nenhum DELETE sai.
        expect(montado.consulta.googleEventId).toBeUndefined();
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
        // Depois, a ficha volta a aceitar escrita e B adota o mesmo id (409 + GET): o evento continua existindo.
        montado.paciente.statusCicloVida = 'RETENTION_HELD';
        montado.googleCalendar.criarEvento.mockResolvedValueOnce({
          sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event'
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-10/11: reprocessar com ficha eliminada durante o Google responde 404; o evento novo fica para a fila de remoção', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined }));
        montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
        });
        await expect(montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
        expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-11: reprocessar com ficha DELETED depois do commit responde 404 sem chamar o Google', async () => {
        const montado = cenario('ACTIVE');
        montado.antesDoEnvio.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return undefined;
        });
        await expect(montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        semEfeitos(montado);
      });

      it('R4-691-11: reprocessar com ficha eliminada durante as notificações não grava e responde 404', async () => {
        const montado = cenario(
          'ACTIVE',
          consultaFixture({ notificacoes: { email: { status: 'falhou', mensagemId: 'mensagem-email-antiga', erro: 'falha' } } })
        );
        montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETED';
          return undefined;
        });
        await expect(montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
      });

      it('R4-691-02: reprocessar não republica o segundo canal se a eliminação começa depois do primeiro', async () => {
        const montado = cenario(
          'ACTIVE',
          consultaFixture({
            notificacoes: {
              email: { status: 'falhou', mensagemId: 'mensagem-email-antiga', erro: 'falha' },
              whatsapp: { status: 'falhou', mensagemId: 'mensagem-whatsapp-antiga', erro: 'falha' }
            }
          })
        );
        montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return undefined;
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledTimes(1);
        expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email-antiga');
      });

      it('R4-691-07: evento recuperado por 409 (não criado por esta tentativa) não é compensado', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined }));
        montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event' };
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-07: evento criado por esta tentativa mas já vinculado por outra não é compensado', async () => {
        const montado = cenario('ACTIVE', consultaFixture({ googleCalendarId: undefined, googleEventId: undefined }));
        montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
          // Outra tentativa gravou o vínculo antes de a ficha bloquear.
          montado.consulta.googleCalendarId = 'primary';
          montado.consulta.googleEventId = 'event-novo';
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return { sincronizado: true, calendarId: 'primary', eventId: 'event-novo', htmlLink: 'https://calendar.google/event', criadoAgora: true };
        });
        await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-09: ficha DELETED depois do commit do cancelamento: 404, sem Google e sem aviso', async () => {
        const montado = cenario('ACTIVE');
        montado.repositorios.consulta.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
          montado.paciente.statusCicloVida = 'DELETED';
          return entrada;
        });
        await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
        expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
      });

      it('R4-691-09: desmarcar pelo portal com ficha DELETED depois do commit responde 404 sem chamar o Google', async () => {
        const montado = cenario('ACTIVE');
        montado.repositorios.consulta.save.mockImplementationOnce(async (entrada: Record<string, unknown>) => {
          montado.paciente.statusCicloVida = 'DELETED';
          return entrada;
        });
        await expect(
          montado.servico.desmarcarConsultaPeloPaciente('tenant-1', 'consulta-1', 'usuario-paciente-1')
        ).rejects.toBeInstanceOf(NotFoundException);
        expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      });

      it('R4-691-12: ficha eliminada depois de gravar o resultado do Google e antes do aviso responde 404 sem publicar', async () => {
        const montado = cenario('ACTIVE');
        aoGravarResumoGoogle(montado, () => {
          montado.paciente.statusCicloVida = 'DELETED';
        });
        await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).rejects.toThrow(
          new NotFoundException('Consulta nao encontrada.')
        );
        expect(avisosForaDaTransacao(montado.comunicacoes)).toEqual([]);
        expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
      });

      it('R4-691-12: ficha em DELETION_PENDING antes do aviso devolve a consulta cancelada sem publicar (controle)', async () => {
        const montado = cenario('ACTIVE');
        aoGravarResumoGoogle(montado, () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
        });
        await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).resolves.toEqual(
          expect.objectContaining({ id: 'consulta-1', status: 'cancelada' })
        );
        expect(avisosForaDaTransacao(montado.comunicacoes)).toEqual([]);
        expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
      });

      describe('R4-691-14: adoção do próprio evento pela sincronização', () => {
        const semVinculo = () => consultaFixture({ googleCalendarId: undefined, googleEventId: undefined });

        it('ficha que aceita escrita: grava o vínculo travando ficha → consulta', async () => {
          const montado = cenario('ACTIVE', semVinculo());
          await expect(
            montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', 'escrita')
          ).resolves.toBe(true);
          // R4-709-10: vínculo por SQL explícito, nunca pelo save do ORM.
          expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
          expect(montado.gerenciador.query).toHaveBeenCalledWith(
            expect.stringContaining('SET google_calendar_id'),
            ['consulta-1', 'tenant-1', 'primary', 'event-proprio', null]
          );
          ordemDeLocks(montado);
        });

        it('R4-709-16: adoção depois de "evento ausente" vira falha reprocessável; o link do evento é gravado', async () => {
          const montado = cenario('ACTIVE', consultaFixture({
            googleCalendarId: undefined,
            googleEventId: undefined,
            googleResumo: { sincronizado: false, motivo: 'evento_google_ausente' },
            googleResumoSeq: '2'
          } as never));
          await expect(
            montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', 'escrita', 'https://calendar.google/proprio')
          ).resolves.toBe(true);
          expect(montado.repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({
            googleEventId: 'event-proprio',
            googleEventHtmlLink: 'https://calendar.google/proprio',
            googleResumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO },
            googleResumoSeq: '2'
          }));
          expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        });

        it('DELETION_PENDING: recusa a adoção para remarcar e aceita para cancelar', async () => {
          const escrita = cenario('DELETION_PENDING', semVinculo());
          await expect(
            escrita.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', 'escrita')
          ).resolves.toBe(false);
          expect(escrita.repositorios.consulta.save).not.toHaveBeenCalled();

          const cancelamento = cenario('DELETION_PENDING', semVinculo());
          await expect(
            cancelamento.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', 'cancelamento')
          ).resolves.toBe(true);
        });

        it('DELETED: recusa sem gravar', async () => {
          const montado = cenario('DELETED', semVinculo());
          await expect(
            montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', 'cancelamento')
          ).resolves.toBe(false);
          expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        });

        it('já vinculada: confirma o mesmo evento sem gravar e recusa outro', async () => {
          const montado = cenario('ACTIVE');
          await expect(
            montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-1', 'primary', 'escrita')
          ).resolves.toBe(true);
          await expect(
            montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-outro', 'primary', 'escrita')
          ).resolves.toBe(false);
          expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        });
      });

      describe('R4-691-15: avisos usam o estado atual da consulta depois do Google', () => {
        const falhaEmail = { email: { status: 'falhou', erro: 'falha sintetica' } };

        it('reprocessar: remarcação importada durante o Google é a que vai no aviso', async () => {
          const montado = cenario('ACTIVE', consultaFixture({ notificacoes: falhaEmail }));
          montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
            await montado.repositorios.consulta.save({ ...montado.consulta, status: 'reagendada',
              inicioEm: new Date('2026-07-22T16:00:00.000Z'), fimEm: new Date('2026-07-22T17:00:00.000Z') });
            return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event' };
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalled();
          for (const chamada of montado.comunicacoes.dispararAvisoAgenda.mock.calls) {
            const entrada = chamada[1] as unknown as { payload: Record<string, unknown> };
            expect(entrada.payload.consultaInicioEm).toBe('2026-07-22T16:00:00.000Z');
          }
        });

        it('reprocessar: consulta cancelada durante o Google não recebe confirmação de agendamento', async () => {
          const montado = cenario('ACTIVE', consultaFixture({ notificacoes: falhaEmail }));
          montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => {
            await montado.repositorios.consulta.save({ ...montado.consulta, status: 'cancelada' });
            return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event' };
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
        });

        it('reprocessar sem mudança concorrente mantém o aviso (controle)', async () => {
          const montado = cenario('ACTIVE', consultaFixture({ notificacoes: falhaEmail }));
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
          expect(entrada.payload.consultaInicioEm).toBe('2026-07-22T12:00:00.000Z');
        });
      });

      describe('R4-691-18: republicação confere o conteúdo persistido', () => {
        const remarcada = () => consultaFixture({
          status: 'reagendada',
          inicioEm: new Date('2026-07-22T16:00:00.000Z'),
          fimEm: new Date('2026-07-22T17:00:00.000Z'),
          notificacoes: {
            email: { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' },
            whatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
          }
        });

        it('aviso persistido com outro horário: não republica o id antigo e envia o conteúdo atual', async () => {
          const montado = cenario('ACTIVE', remarcada());
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.conferirMensagemParaRepublicar).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga', {
            consultaId: 'consulta-1',
            avisoConsulta: 'agendamento',
            versaoAviso: versaoAvisoConsulta(montado.consulta as never, 'agendamento'),
            revisaoTemplate: REVISAO_TEMPLATE_EMAIL
          }, 'template-email', { preservarFalha: false, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } });
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalledTimes(1);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
          expect(entrada.payload.consultaInicioEm).toBe('2026-07-22T16:00:00.000Z');
        });

        it('aviso persistido ainda válido: republica o mesmo id (controle)', async () => {
          const montado = cenario('ACTIVE', remarcada());
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          // R4-691-31: o pendente do WhatsApp também é conferido; continua vigente.
          // R4-703-03/05: no reprocessamento explícito, a falha é retomada com autorização explícita e o pendente
          // vigente só é recuperado pelo mesmo id (sem id novo e sem autorizar reenvio).
          expect(montado.comunicacoes.conferirMensagemParaRepublicar).toHaveBeenCalledTimes(2);
          expect(montado.comunicacoes.retomarEventoNotificacao.mock.calls.map((chamada) => chamada[1])).toEqual(['mensagem-antiga']);
          expect(montado.comunicacoes.recuperarEventoNotificacao.mock.calls.map((chamada) => chamada[1])).toEqual(['mensagem-whatsapp']);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
        });

        it('ficha em eliminação: nem confere nem republica (guarda mantida)', async () => {
          const montado = cenario('ACTIVE', remarcada());
          montado.googleCalendar.atualizarEvento.mockImplementationOnce(async () => ({
            sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event'
          }));
          montado.comunicacoes.listarTemplates.mockImplementationOnce(async () => {
            montado.paciente.statusCicloVida = 'DELETION_PENDING';
            return [];
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.conferirMensagemParaRepublicar).not.toHaveBeenCalled();
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
        });
      });

      describe('R4-691-21/22: substituição única e conferência do conteúdo inteiro', () => {
        const comLink = (link: string) => consultaFixture({
          status: 'reagendada',
          modalidade: 'online',
          linkTeleconsulta: link,
          notificacoes: {
            email: { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' },
            whatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
          }
        });

        it('R4-691-22: link trocado com horários iguais muda a versão conferida e o aviso novo leva o link atual', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const [, , esperado] = montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls[0] as unknown as [string, string, Record<string, string>];
          const anterior = versaoAvisoConsulta(comLink('https://sala.exemplo.test/sala-a') as never, 'agendamento');
          expect(esperado.versaoAviso).toBe(versaoAvisoConsulta(montado.consulta as never, 'agendamento'));
          expect(esperado.versaoAviso).not.toBe(anterior);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
          expect(entrada.payload).toEqual(expect.objectContaining({
            linkTeleconsulta: 'https://sala.exemplo.test/sala-b',
            avisoConsulta: 'agendamento',
            versaoAviso: esperado.versaoAviso
          }));
        });

        it('R4-691-22: aviso de cancelamento grava a versão de cancelamento, sem sala (controle)', async () => {
          const montado = cenario('ACTIVE', consultaFixture({ modalidade: 'online', linkTeleconsulta: 'https://sala.exemplo.test/sala-a' }));
          await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
          expect(entrada.payload.linkTeleconsulta).toBeUndefined();
          expect(entrada.payload.avisoConsulta).toBe('cancelamento');
          expect(entrada.payload.versaoAviso).toBe(versaoAvisoConsulta(montado.consulta as never, 'cancelamento'));
        });

        it('R4-691-21: duas substituições do mesmo aviso usam a mesma chave de idempotência', async () => {
          const chaves: unknown[] = [];
          for (let rodada = 0; rodada < 2; rodada += 1) {
            const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { chaveIdempotencia?: string };
            chaves.push(entrada.chaveIdempotencia);
          }
          // R4-691-25: a chave depende só do id substituído; nenhum hash derivado da consulta fica em claro.
          expect(chaves).toEqual(['mensagem-substituta:mensagem-antiga', 'mensagem-substituta:mensagem-antiga']);
          expect(String(chaves[0])).not.toMatch(/[0-9a-f]{64}/);
        });

        it('R4-691-24: a cadeia devolve o substituto vigente, que é republicado em vez de criar outro', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'republicar', mensagemId: 'mensagem-substituta-1' });
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-substituta-1');
          expect((resposta as unknown as { notificacoes: { email: Record<string, unknown> } }).notificacoes.email)
            .toEqual({ status: 'pendente', mensagemId: 'mensagem-substituta-1' });
        });

        it('R4-691-24: substituto obsoleto na cadeia gera o próximo com a chave do último elo', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-substituta-1' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { chaveIdempotencia?: string };
          expect(entrada.chaveIdempotencia).toBe('mensagem-substituta:mensagem-substituta-1');
        });

        it('R4-691-27: substituto recém-criado é conferido antes de virar pendente', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const chamadas = montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls.map((chamada) => chamada[1]);
          // R4-691-31: o pendente do WhatsApp também é conferido (vigente: continua no mesmo id).
          expect(chamadas).toEqual(['mensagem-antiga', 'mensagem-email', 'mensagem-whatsapp']);
          // R4-703-03: o explícito retoma o pendente vigente pelo mesmo id; nenhuma mensagem nova no WhatsApp.
          expect(montado.comunicacoes.recuperarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-whatsapp');
          expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-whatsapp');
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalledTimes(1);
          expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email');
          expect((resposta as unknown as { notificacoes: { email: Record<string, unknown> } }).notificacoes.email)
            .toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
        });

        it('R4-691-27: substituto reaproveitado pela chave com outro conteúdo é substituído a partir dele', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar
            .mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' })
            .mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-email' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const chaves = montado.comunicacoes.dispararAvisoAgenda.mock.calls
            .map((chamada) => (chamada[1] as unknown as { chaveIdempotencia?: string }).chaveIdempotencia);
          expect(chaves).toEqual(['mensagem-substituta:mensagem-antiga', 'mensagem-substituta:mensagem-email']);
        });

        it('R4-691-27: substituto reaproveitado já em envio não é gravado como pendente', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar
            .mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' })
            .mockResolvedValueOnce({ decisao: 'em_envio', mensagemId: 'mensagem-email' });
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-email');
          expect((resposta as unknown as { notificacoes: { email: Record<string, unknown> } }).notificacoes.email)
            .toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-email' }));
        });

        it('R4-691-24: aviso já enviado com o conteúdo atual não é reenviado', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'enviada', mensagemId: 'mensagem-antiga' });
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          expect((resposta as unknown as { notificacoes: { email: Record<string, unknown> } }).notificacoes.email)
            .toEqual({ status: 'enviado', mensagemId: 'mensagem-antiga' });
        });

        it('R4-691-26: o aviso grava a revisão do template usado e a conferência exige a do template atual', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          const [, , esperado] = montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls[0] as unknown as [string, string, Record<string, string>];
          expect(esperado.revisaoTemplate).toBe(REVISAO_TEMPLATE_EMAIL);
          const entrada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0][1] as unknown as { payload: Record<string, unknown> };
          expect(entrada.payload.revisaoTemplate).toBe(REVISAO_TEMPLATE_EMAIL);
        });

        it('R4-691-21: aviso antigo em envio pelo worker não gera outro; fica para nova conferência', async () => {
          const montado = cenario('ACTIVE', comLink('https://sala.exemplo.test/sala-b'));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'em_envio', mensagemId: 'mensagem-antiga' });
          const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          expect((resposta as unknown as { notificacoes: { email: Record<string, unknown> } }).notificacoes.email)
            .toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-antiga' }));
        });
      });

      describe('R4-691-29: reprocessamento superado não mexe no aviso de uma operação mais recente', () => {
        const falhaAntiga = () => consultaFixture({
          status: 'reagendada',
          notificacoes: {
            email: { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' },
            whatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
          }
        });
        const resultadoMaisNovo = { status: 'pendente', mensagemId: 'mensagem-c' };
        const ultimoEmailGravado = (montado: ReturnType<typeof cenario>) => {
          const chamadas = montado.repositorios.consulta.save.mock.calls;
          return ((chamadas[chamadas.length - 1][0] as { notificacoes?: Record<string, unknown> }).notificacoes ?? {}).email;
        };

        it('conferência obsoleta: nada é criado e o resultado gravado pela outra operação é preservado', async () => {
          const montado = cenario('ACTIVE', falhaAntiga());
          montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async () => {
            await montado.repositorios.consulta.save({ ...montado.consulta, notificacoes: { ...montado.consulta.notificacoes, email: resultadoMaisNovo } });
            return { decisao: 'obsoleto', mensagemId: 'mensagem-antiga' };
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          expect(ultimoEmailGravado(montado)).toEqual(resultadoMaisNovo);
        });

        it('consulta mudou depois da conferência: o resultado desta operação não sobrescreve o mais novo', async () => {
          const montado = cenario('ACTIVE', falhaAntiga());
          montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async () => {
            await montado.repositorios.consulta.save({
              ...montado.consulta,
              inicioEm: new Date('2026-07-23T12:00:00.000Z'),
              fimEm: new Date('2026-07-23T13:00:00.000Z'),
              notificacoes: { ...montado.consulta.notificacoes, email: resultadoMaisNovo }
            });
            return { decisao: 'republicar', mensagemId: 'mensagem-antiga' };
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(ultimoEmailGravado(montado)).toEqual(resultadoMaisNovo);
        });

        it('sem concorrência, grava o resultado e confere com o template escolhido (controle)', async () => {
          const montado = cenario('ACTIVE', falhaAntiga());
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.conferirMensagemParaRepublicar)
            .toHaveBeenCalledWith('tenant-1', 'mensagem-antiga', expect.any(Object), 'template-email', { preservarFalha: false, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } });
          expect(ultimoEmailGravado(montado)).toEqual({ status: 'pendente', mensagemId: 'mensagem-antiga' });
        });
      });

      describe('R4-691-30: template editado entre a conferência e a gravação do resultado', () => {
        const falha = (status: string, chave: 'email' | 'cancelamentoEmail', outro: 'whatsapp' | 'cancelamentoWhatsapp') =>
          consultaFixture({
            status,
            notificacoes: {
              [chave]: { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' },
              [outro]: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
            }
          });
        const ultimoGravado = (montado: ReturnType<typeof cenario>, chave: string) => {
          const chamadas = montado.repositorios.consulta.save.mock.calls;
          return ((chamadas[chamadas.length - 1][0] as { notificacoes?: Record<string, unknown> }).notificacoes ?? {})[chave];
        };
        const editarTemplate = (montado: ReturnType<typeof cenario>) => {
          const template = montado.templatesBanco.find((item) => item.id === 'template-email');
          if (template) template.conteudo = { assunto: 'Texto revisado' };
        };
        const resultadoT2 = { status: 'pendente', mensagemId: 'mensagem-t2' };

        for (const [rotulo, status, chave, outro] of [
          ['agendamento', 'reagendada', 'email', 'whatsapp'],
          ['cancelamento', 'cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp']
        ] as const) {
          it(`${rotulo}: pendente de T1 não é gravado e o canal continua reprocessável`, async () => {
            const montado = cenario('ACTIVE', falha(status, chave, outro));
            montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
              editarTemplate(montado);
              return undefined;
            });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
            expect(ultimoGravado(montado, chave)).toEqual(
              { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' }
            );
            expect(montado.repositorios.template.findOne).toHaveBeenCalledWith(expect.objectContaining({
              where: { id: 'template-email', tenantId: 'tenant-1' },
              lock: { mode: 'pessimistic_read' }
            }));
          });

          it(`${rotulo}: resultado de T2 gravado por outra operação não é sobrescrito`, async () => {
            const montado = cenario('ACTIVE', falha(status, chave, outro));
            montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
              editarTemplate(montado);
              await montado.repositorios.consulta.save({
                ...montado.consulta,
                notificacoes: { ...montado.consulta.notificacoes, [chave]: resultadoT2 }
              });
              return undefined;
            });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(ultimoGravado(montado, chave)).toEqual(resultadoT2);
          });

          it(`${rotulo}: template inalterado grava o resultado (controle)`, async () => {
            const montado = cenario('ACTIVE', falha(status, chave, outro));
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(ultimoGravado(montado, chave)).toEqual({ status: 'pendente', mensagemId: 'mensagem-antiga' });
          });
        }

        describe('R4-691-35: só o reprocessamento explícito retoma o job de aviso em falha', () => {
          const comFalhaFinal = (montado: ReturnType<typeof cenario>) =>
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
              String(args[1]) === 'mensagem-antiga'
                ? { decisao: 'republicar', mensagemId: 'mensagem-antiga', situacao: 'falhou' }
                : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
            ));

          for (const gravado of [
            { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' },
            { status: 'pendente', mensagemId: 'mensagem-antiga' }
          ]) {
            it(`cancelamento repetido com aviso ${gravado.status} e mensagem em falha final: não retoma o job`, async () => {
              const montado = cenario('ACTIVE', consultaFixture({
                status: 'cancelada',
                notificacoes: {
                  cancelamentoEmail: gravado,
                  cancelamentoWhatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' }
                }
              }));
              comFalhaFinal(montado);
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
              expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
              // O canal fica (ou continua) em falha, reprocessável pela ação explícita; nunca "pendente" sem fila.
              const atual = ultimoGravado(montado, 'cancelamentoEmail') ?? gravado;
              expect(atual).toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-antiga' }));
            });
          }

          const canceladaCom = (cancelamentoEmail: Record<string, unknown>) => consultaFixture({
            status: 'cancelada',
            notificacoes: { cancelamentoEmail, cancelamentoWhatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp' } }
          });

          it('R4-691-36: cancelamento repetido com template alterado e falha anterior não cria substituto', async () => {
            const montado = cenario('ACTIVE', canceladaCom({ status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' }));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
              String(args[1]) === 'mensagem-antiga'
                ? { decisao: 'falha_preservada', mensagemId: 'mensagem-antiga' }
                : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
            ));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.comunicacoes.conferirMensagemParaRepublicar)
              .toHaveBeenCalledWith('tenant-1', 'mensagem-antiga', expect.any(Object), 'template-email', { preservarFalha: true, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } });
            expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
            expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
            expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
            const atual = ultimoGravado(montado, 'cancelamentoEmail') ?? { status: 'falhou', mensagemId: 'mensagem-antiga' };
            expect(atual).toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-antiga' }));
          });

          it('R4-691-36: pendente gravado com falha preservada fica falhou, reprocessável', async () => {
            const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-antiga' }));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
              String(args[1]) === 'mensagem-antiga'
                ? { decisao: 'falha_preservada', mensagemId: 'mensagem-antiga' }
                : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
            ));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
            expect(ultimoGravado(montado, 'cancelamentoEmail'))
              .toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-antiga' }));
          });

          it('R4-691-39 (rodada 23): substituto do reprocessamento explícito é marcado como reenvio explícito', async () => {
            const montado = cenario('ACTIVE', canceladaCom({ status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' }));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            const chamada = montado.comunicacoes.dispararAvisoAgenda.mock.calls[0] as unknown[];
            expect((chamada[1] as { chaveIdempotencia?: string }).chaveIdempotencia).toBe('mensagem-substituta:mensagem-antiga');
            expect(chamada[2]).toEqual({ reenvioExplicito: true, conferirDestino: expect.any(Function) });
          });

          it('R4-691-39 (rodada 23): substituto do caminho automático não é reenvio explícito', async () => {
            const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-antiga' }));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
              String(args[1]) === 'mensagem-antiga'
                ? { decisao: 'substituir', mensagemId: 'mensagem-antiga' }
                : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
            ));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            const substituto = (montado.comunicacoes.dispararAvisoAgenda.mock.calls as unknown[][])
              .find((chamada) => (chamada[1] as { chaveIdempotencia?: string }).chaveIdempotencia === 'mensagem-substituta:mensagem-antiga');
            expect(substituto).toBeDefined();
            expect(substituto?.[2]).toEqual({ conferirDestino: expect.any(Function) });
          });

          it('R4-691-36: reprocessamento explícito confere sem preservar a falha', async () => {
            const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.comunicacoes.conferirMensagemParaRepublicar)
              .toHaveBeenCalledWith('tenant-1', 'mensagem-antiga', expect.any(Object), 'template-email', { preservarFalha: false, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } });
          });

          it('R4-691-37: falha observada antes não rebaixa enviado gravado depois para o mesmo id', async () => {
            const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-antiga' }));
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => {
              if (String(args[1]) !== 'mensagem-antiga') return { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' };
              const notificacoes = (montado.consulta.notificacoes ?? {}) as Record<string, unknown>;
              await montado.repositorios.consulta.save({
                ...montado.consulta,
                notificacoes: { ...notificacoes, cancelamentoEmail: { status: 'enviado', mensagemId: 'mensagem-antiga' } }
              });
              return { decisao: 'republicar', mensagemId: 'mensagem-antiga', situacao: 'falhou' };
            });
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual({ status: 'enviado', mensagemId: 'mensagem-antiga' });
          });

          describe('R4-691-41: a ficha é relida depois da conferência, antes de publicar ou retomar', () => {
            const bloquearDuranteConferencia = (montado: ReturnType<typeof cenario>, resposta: DecisaoConferencia) =>
              montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async () => {
                montado.paciente.statusCicloVida = 'DELETION_PENDING';
                return resposta;
              });

            it('reprocessamento explícito: não retoma o job', async () => {
              const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
              bloquearDuranteConferencia(montado, { decisao: 'republicar', mensagemId: 'mensagem-antiga', situacao: 'falhou' });
              await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador).catch(() => undefined);
              expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
              expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
            });

            it('caminho automático com sucessor diferente do pendente gravado: não publica', async () => {
              const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-antiga' }));
              bloquearDuranteConferencia(montado, { decisao: 'republicar', mensagemId: 'mensagem-sucessora', situacao: 'pendente' });
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador).catch(() => undefined);
              expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
              expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
            });

            it('controle: ficha ativa publica o sucessor', async () => {
              const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-antiga' }));
              montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async () => (
                { decisao: 'republicar', mensagemId: 'mensagem-sucessora', situacao: 'pendente' }
              ));
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-sucessora');
            });
          });

          describe('R4-691-46: entrega anterior preservada no automático não tira o elo atual do resumo', () => {
            const entregaAnterior: DecisaoConferencia = { decisao: 'entrega_anterior', mensagemId: 'mensagem-t2', entregueId: 'mensagem-t1' };

            it('cancelamento repetido: o resumo continua no T2 (em falha, reprocessável), sem novo aviso', async () => {
              const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-t2' }));
              montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
                String(args[1]) === 'mensagem-t2' ? entregaAnterior : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
              ));
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual(
                { status: 'falhou', mensagemId: 'mensagem-t2', erro: expect.any(String) }
              );
              expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
              expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-t2');
            });

            it('depois disso, a ação explícita confere o T2 e pode substituí-lo', async () => {
              const montado = cenario('ACTIVE', canceladaCom({ status: 'falhou', mensagemId: 'mensagem-t2', erro: 'Aviso anterior já entregue.' }));
              montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
                { decisao: 'substituir', mensagemId: String(args[1]) }
              ));
              await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
              expect(montado.comunicacoes.conferirMensagemParaRepublicar).toHaveBeenCalledWith(
                'tenant-1', 'mensagem-t2', expect.anything(), expect.anything(), { preservarFalha: false, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } }
              );
              expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalled();
            });

            it('sucessor gravado por reprocessamento concorrente durante a conferência não é sobrescrito', async () => {
              const montado = cenario('ACTIVE', canceladaCom({ status: 'pendente', mensagemId: 'mensagem-t2' }));
              montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => {
                if (String(args[1]) !== 'mensagem-t2') return { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' };
                // Reprocessamento explícito concorrente grava o sucessor T3 antes da gravação desta operação.
                const chamadas = montado.repositorios.consulta.save.mock.calls;
                const vigente = (chamadas.length ? chamadas[chamadas.length - 1][0] : montado.consulta) as Record<string, unknown>;
                await montado.repositorios.consulta.save({
                  ...vigente,
                  notificacoes: { ...(vigente.notificacoes as Record<string, unknown>), cancelamentoEmail: { status: 'pendente', mensagemId: 'mensagem-t3' } }
                });
                return entregaAnterior;
              });
              await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
              expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual({ status: 'pendente', mensagemId: 'mensagem-t3' });
            });
          });

          it('R4-691-49 (rodada 25): o id foi suprimido pelo worker antes da marca explícita; a agenda reconfere e cria o substituto', async () => {
            const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
            const conferidas: string[] = [];
            montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => {
              const id = String(args[1]);
              conferidas.push(id);
              if (id !== 'mensagem-antiga') return { decisao: 'republicar', mensagemId: id, situacao: 'pendente' };
              // Primeira leitura: ainda em falha. Depois da tentativa de marca, o worker já a cancelou.
              return conferidas.filter((c) => c === 'mensagem-antiga').length === 1
                ? { decisao: 'republicar', mensagemId: id, situacao: 'falhou' }
                : { decisao: 'substituir', mensagemId: id };
            });
            montado.comunicacoes.retomarEventoNotificacao.mockImplementation(async (...args: unknown[]) =>
              String(args[1]) === 'mensagem-antiga' ? 'indisponivel' : 'retomada');
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(conferidas.filter((c) => c === 'mensagem-antiga')).toHaveLength(2);
            expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
          });

          it('R4-691-49 (rodada 25): o worker está com o id em envio; a agenda não diz que retomou', async () => {
            const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
            comFalhaFinal(montado);
            montado.comunicacoes.retomarEventoNotificacao.mockImplementation(async () => 'em_envio');
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual(
              { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'Envio anterior ainda em andamento.' });
          });

          it('controle: reprocessarIntegracoes do cancelamento retoma o job em falha', async () => {
            const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
            comFalhaFinal(montado);
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.comunicacoes.retomarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
            expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual({ status: 'pendente', mensagemId: 'mensagem-antiga' });
          });

          it('cancelamento repetido com mensagem ainda pendente: publicação idempotente, sem retomada', async () => {
            const montado = cenario('ACTIVE', falha('cancelada', 'cancelamentoEmail', 'cancelamentoWhatsapp'));
            await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
            expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
            expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          });
        });

        it('aviso novo do cancelamento: template editado depois da criação não grava o pendente de T1', async () => {
          const montado = cenario('ACTIVE');
          montado.comunicacoes.dispararAvisoAgenda.mockRejectedValueOnce(new Error('falha sintetica'));
          montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
            editarTemplate(montado);
            return undefined;
          });
          await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
          expect(avisosForaDaTransacao(montado.comunicacoes)).toHaveLength(1);
          expect(ultimoGravado(montado, 'cancelamentoEmail')).toEqual({ status: 'falhou', erro: expect.any(String) });
          expect(ultimoGravado(montado, 'cancelamentoWhatsapp')).toEqual({ status: 'pendente', mensagemId: 'mensagem-whatsapp' });
        });

        it('template removido antes da gravação: o canal não é gravado', async () => {
          const montado = cenario('ACTIVE', falha('reagendada', 'email', 'whatsapp'));
          montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
            montado.templatesBanco.splice(montado.templatesBanco.findIndex((item) => item.id === 'template-email'), 1);
            return undefined;
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(ultimoGravado(montado, 'email')).toEqual(
            { status: 'falhou', mensagemId: 'mensagem-antiga', erro: 'falha sintetica' }
          );
        });
      });

      describe('R4-691-31: resultado já gravado é reconciliado com a mensagem, não reaproveitado', () => {
        const com = (email: Record<string, unknown>) => consultaFixture({
          status: 'reagendada',
          notificacoes: { email, whatsapp: { status: 'ignorado', motivo: 'consulta_encerrada' } }
        });
        const pendenteT1 = { status: 'pendente', mensagemId: 'mensagem-antiga' };
        const maisNovo = { status: 'pendente', mensagemId: 'mensagem-c' };
        const ultimoEmail = (montado: ReturnType<typeof cenario>) => {
          const chamadas = montado.repositorios.consulta.save.mock.calls;
          return ((chamadas[chamadas.length - 1][0] as { notificacoes?: Record<string, unknown> }).notificacoes ?? {}).email;
        };

        it('pendente de T1 suprimido pelo worker: a conferência recupera o canal com um aviso novo', async () => {
          const montado = cenario('ACTIVE', com(pendenteT1));
          montado.comunicacoes.conferirMensagemParaRepublicar
            .mockResolvedValueOnce({ decisao: 'substituir', mensagemId: 'mensagem-antiga' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.conferirMensagemParaRepublicar)
            .toHaveBeenCalledWith('tenant-1', 'mensagem-antiga', expect.any(Object), 'template-email', { preservarFalha: false, pacienteId: 'paciente-1', contato: { tipo: 'email', destino: 'sintetico@example.invalid' } });
          expect(montado.comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith('tenant-1',
            expect.objectContaining({ chaveIdempotencia: 'mensagem-substituta:mensagem-antiga' }), { reenvioExplicito: true, conferirDestino: expect.any(Function) });
          expect(ultimoEmail(montado)).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
        });

        it('pendente ainda vigente: recupera o mesmo id sem autorizar reenvio (R4-703-03/05) e mantém o gravado', async () => {
          const montado = cenario('ACTIVE', com(pendenteT1));
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.conferirMensagemParaRepublicar).toHaveBeenCalledTimes(1);
          expect(montado.comunicacoes.recuperarEventoNotificacao).toHaveBeenCalledTimes(1);
          expect(montado.comunicacoes.recuperarEventoNotificacao).toHaveBeenCalledWith('tenant-1', pendenteT1.mensagemId);
          expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(ultimoEmail(montado)).toEqual(pendenteT1);
        });

        it('R4-691-32: pendente na agenda com a mensagem em falha final: publica de novo (retomada) e mantém pendente', async () => {
          const montado = cenario('ACTIVE', com(pendenteT1));
          montado.comunicacoes.conferirMensagemParaRepublicar
            .mockResolvedValueOnce({ decisao: 'republicar', mensagemId: 'mensagem-antiga', situacao: 'falhou' });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          // R4-691-33: o reprocessamento é a intenção explícita que retoma o job retido.
          expect(montado.comunicacoes.retomarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-antiga');
          expect(montado.comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
          expect(ultimoEmail(montado)).toEqual(pendenteT1);
        });

        it('R4-691-32: falha ao retomar a publicação grava falhou, reprocessável', async () => {
          const montado = cenario('ACTIVE', com(pendenteT1));
          montado.comunicacoes.conferirMensagemParaRepublicar
            .mockResolvedValueOnce({ decisao: 'republicar', mensagemId: 'mensagem-antiga', situacao: 'falhou' });
          montado.comunicacoes.retomarEventoNotificacao.mockRejectedValueOnce(new Error('fila indisponivel'));
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(ultimoEmail(montado)).toEqual(expect.objectContaining({ status: 'falhou', mensagemId: 'mensagem-antiga' }));
        });

        it('pendente vigente não sobrescreve um resultado gravado depois por outra operação', async () => {
          const montado = cenario('ACTIVE', com(pendenteT1));
          montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async () => {
            await montado.repositorios.consulta.save({ ...montado.consulta, notificacoes: { ...montado.consulta.notificacoes, email: maisNovo } });
            return { decisao: 'republicar', mensagemId: 'mensagem-antiga' };
          });
          await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
          expect(ultimoEmail(montado)).toEqual(maisNovo);
        });

        it('enviado ou ignorado devolvido cedo não sobrescreve um resultado gravado depois', async () => {
          for (const anterior of [
            { status: 'enviado', mensagemId: 'mensagem-x' },
            { status: 'ignorado', motivo: 'consulta_encerrada' }
          ]) {
            const montado = cenario('ACTIVE', com(anterior));
            montado.comunicacoes.listarTemplates.mockImplementationOnce(async () => {
              await montado.repositorios.consulta.save({ ...montado.consulta, notificacoes: { ...montado.consulta.notificacoes, email: maisNovo } });
              return [{ id: 'template-email', canal: 'email', aprovado: true, nome: 'Agendamento email', conteudo: {} }] as never;
            });
            await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
            expect(montado.comunicacoes.conferirMensagemParaRepublicar).not.toHaveBeenCalled();
            expect(ultimoEmail(montado)).toEqual(maisNovo);
          }
        });
      });

      describe('R4-691-17: consulta encerrada não prende a sincronização', () => {
        it('adoção recusa consulta encerrada sem vínculo, para remarcar ou cancelar', async () => {
          for (const status of ['cancelada', 'concluida', 'falta']) {
            for (const finalidade of ['escrita', 'cancelamento'] as const) {
              const montado = cenario('ACTIVE', consultaFixture({ status, googleCalendarId: undefined, googleEventId: undefined }));
              await expect(
                montado.servico.adotarEventoGoogleComoSistema('tenant-1', 'consulta-1', 'profissional-1', 'event-proprio', 'primary', finalidade)
              ).resolves.toBe(false);
              expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
            }
          }
        });

        it('cancelamento vindo do Google para consulta concluída é inaplicável, sem erro e sem gravar', async () => {
          const montado = cenario('ACTIVE', consultaFixture({ status: 'concluida' }));
          await expect(
            montado.servico.cancelarConsultaComoSistema('tenant-1', 'consulta-1', { motivo: 'Cancelado direto na Google Agenda.' }, 'profissional-1', 'event-1')
          ).resolves.toBeDefined();
          expect(montado.repositorios.consulta.save).not.toHaveBeenCalled();
        });

        it('chamadores humanos continuam recebendo 400 para consulta encerrada (controle)', async () => {
          const remarcar = cenario('ACTIVE', consultaFixture({ status: 'cancelada' }));
          await expect(remarcar.servico.remarcarConsulta('tenant-1', 'consulta-1', remarcacao, usuarioColaborador))
            .rejects.toBeInstanceOf(BadRequestException);
          const cancelar = cenario('ACTIVE', consultaFixture({ status: 'concluida' }));
          await expect(cancelar.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador))
            .rejects.toBeInstanceOf(BadRequestException);
        });
      });

      it('R4-691-05: aviso de cancelamento não publica o segundo canal se a eliminação começa depois do primeiro', async () => {
        const montado = cenario('ACTIVE');
        montado.comunicacoes.publicarEventoNotificacao.mockImplementationOnce(async () => {
          montado.paciente.statusCicloVida = 'DELETION_PENDING';
          return undefined;
        });
        await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
        expect(avisosForaDaTransacao(montado.comunicacoes)).toEqual([]);
        expect(montado.comunicacoes.publicarEventoNotificacao.mock.calls).toEqual([['tenant-1', 'mensagem-email']]);
      });
    });
  });

  describe('criarConsultasRecorrentes (PB-19, Fase 277)', () => {
    const pacienteEProfissional = {
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    };

    it('cria todas as ocorrencias semanais quando nao ha conflito, terminando por contagem', async () => {
      const { servico, repositorios } = criarServico(pacienteEProfissional);

      const resultado = await servico.criarConsultasRecorrentes(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 50,
          frequencia: 'semanal',
          totalOcorrencias: 3
        },
        usuarioColaborador
      );

      expect(resultado.criadas).toHaveLength(3);
      expect(resultado.puladas).toHaveLength(0);
      expect(resultado.recorrenciaId).toBe('recorrencia-1');
      expect(repositorios.recorrencia.save).toHaveBeenCalledWith(
        expect.objectContaining({
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          frequencia: 'semanal',
          criterioTermino: 'contagem',
          totalOcorrencias: 3,
          terminaEm: undefined,
          duracaoMinutos: 50
        })
      );
      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({ inicioEm: new Date('2026-07-22T12:00:00.000Z'), recorrenciaId: 'recorrencia-1' })
      );
      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({ inicioEm: new Date('2026-07-29T12:00:00.000Z'), recorrenciaId: 'recorrencia-1' })
      );
      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({ inicioEm: new Date('2026-08-05T12:00:00.000Z'), recorrenciaId: 'recorrencia-1' })
      );
    });

    it('gera ocorrencias diarias terminando por data, sem ultrapassar terminaEm', async () => {
      const { servico, repositorios } = criarServico(pacienteEProfissional);

      await servico.criarConsultasRecorrentes(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 30,
          frequencia: 'diaria',
          terminaEm: '2026-07-24T23:59:59.000Z'
        },
        usuarioColaborador
      );

      expect(repositorios.consulta.save).toHaveBeenCalledTimes(6);
      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({ inicioEm: new Date('2026-07-24T12:00:00.000Z') })
      );
      expect(repositorios.consulta.save).not.toHaveBeenCalledWith(
        expect.objectContaining({ inicioEm: new Date('2026-07-25T12:00:00.000Z') })
      );
    });

    it('best-effort: pula so a ocorrencia em conflito e cria as demais', async () => {
      const { servico } = criarServico({
        ...pacienteEProfissional,
        consultas: [
          {
            id: 'consulta-existente',
            tenantId: 'tenant-1',
            profissionalId: 'profissional-1',
            status: 'agendada',
            inicioEm: new Date('2026-07-29T12:00:00.000Z'),
            fimEm: new Date('2026-07-29T13:00:00.000Z')
          }
        ]
      });

      const resultado = await servico.criarConsultasRecorrentes(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 50,
          frequencia: 'semanal',
          totalOcorrencias: 3
        },
        usuarioColaborador
      );

      expect(resultado.criadas).toHaveLength(2);
      expect(resultado.puladas).toEqual([
        { inicioEm: '2026-07-29T12:00:00.000Z', motivo: expect.stringContaining('Ja existe consulta agendada') }
      ]);
    });

    it('quando todas as ocorrencias colidem, nao cria nada e remove a recorrencia orfa', async () => {
      const { servico, repositorios } = criarServico({
        ...pacienteEProfissional,
        consultas: [
          {
            id: 'consulta-existente',
            tenantId: 'tenant-1',
            profissionalId: 'profissional-1',
            status: 'agendada',
            inicioEm: new Date('2026-07-22T12:00:00.000Z'),
            fimEm: new Date('2026-07-22T13:00:00.000Z')
          }
        ]
      });

      await expect(
        servico.criarConsultasRecorrentes(
          'tenant-1',
          {
            pacienteId: 'paciente-1',
            profissionalId: 'profissional-1',
            inicioEm: '2026-07-22T12:00:00.000Z',
            duracaoMinutos: 50,
            frequencia: 'semanal',
            totalOcorrencias: 1
          },
          usuarioColaborador
        )
      ).rejects.toBeInstanceOf(BadRequestException);

      expect(repositorios.recorrencia.delete).toHaveBeenCalledWith({ id: 'recorrencia-1', tenantId: 'tenant-1' });
    });

    it('rejeita quando nenhum ou os dois criterios de termino sao informados', async () => {
      const { servico } = criarServico(pacienteEProfissional);
      const base = {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 50,
        frequencia: 'semanal' as const
      };

      await expect(servico.criarConsultasRecorrentes('tenant-1', { ...base }, usuarioColaborador)).rejects.toBeInstanceOf(
        BadRequestException
      );
      await expect(
        servico.criarConsultasRecorrentes(
          'tenant-1',
          { ...base, totalOcorrencias: 3, terminaEm: '2026-08-01T00:00:00.000Z' },
          usuarioColaborador
        )
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('nao aborta so por causa de um conflito pontual, mas aborta a serie inteira se o paciente nao existir', async () => {
      const { servico } = criarServico({ profissional: pacienteEProfissional.profissional });

      await expect(
        servico.criarConsultasRecorrentes(
          'tenant-1',
          {
            pacienteId: 'paciente-inexistente',
            profissionalId: 'profissional-1',
            inicioEm: '2026-07-22T12:00:00.000Z',
            duracaoMinutos: 50,
            frequencia: 'semanal',
            totalOcorrencias: 3
          },
          usuarioColaborador
        )
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('respeita o teto de seguranca de 52 ocorrencias mesmo com terminaEm muito distante', async () => {
      const { servico } = criarServico(pacienteEProfissional);

      const resultado = await servico.criarConsultasRecorrentes(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-01-01T12:00:00.000Z',
          duracaoMinutos: 30,
          frequencia: 'diaria',
          terminaEm: '2030-01-01T00:00:00.000Z'
        },
        usuarioColaborador
      );

      expect(resultado.criadas).toHaveLength(52);
    });
  });

  describe('duplicarConsulta (PB-19, Fase 277)', () => {
    it('copia os campos da consulta de origem para a nova data, sem herdar referenciaExterna', async () => {
      const origem = {
        id: 'consulta-origem',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        titulo: 'Consulta - Ana Paula',
        inicioEm: new Date('2026-07-22T12:00:00.000Z'),
        fimEm: new Date('2026-07-22T13:00:00.000Z'),
        timezone: 'America/Sao_Paulo',
        status: 'agendada',
        modalidade: 'presencial',
        local: 'Consultorio central',
        observacoes: 'Trazer exames',
        referenciaExterna: 'erp-77',
        valorCentavos: 18000,
        formaPagamento: 'pix',
        notificacoes: {},
        payload: {},
        criadoEm: new Date(),
        atualizadoEm: new Date()
      };
      const { servico, repositorios } = criarServico({
        consulta: origem,
        paciente: {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          profissionalResponsavelId: 'profissional-1',
          nomeCriptografado: Buffer.from('cripto:Ana Paula')
        },
        profissional: {
          id: 'profissional-1',
          tenantId: 'tenant-1',
          nomeCriptografado: Buffer.from('cripto:Dra Carla')
        }
      });

      await servico.duplicarConsulta('tenant-1', 'consulta-origem', { inicioEm: '2026-07-29T12:00:00.000Z' }, usuarioColaborador);

      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: new Date('2026-07-29T12:00:00.000Z'),
          fimEm: new Date('2026-07-29T13:00:00.000Z'),
          local: 'Consultorio central',
          observacoes: 'Trazer exames',
          valorCentavos: 18000,
          formaPagamento: 'pix',
          referenciaExterna: undefined
        })
      );
    });

    it('devolve 404 quando a consulta de origem nao existe ou e de outro profissional', async () => {
      const { servico } = criarServico({ consulta: null });

      await expect(
        servico.duplicarConsulta('tenant-1', 'consulta-inexistente', { inicioEm: '2026-07-29T12:00:00.000Z' }, usuarioColaborador)
      ).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  it('reprocessa uma notificacao falha reutilizando a mesma mensagem da fila', async () => {
    const consultaExistente = {
      id: 'consulta-reprocessar',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      modalidade: 'presencial',
      notificacoes: {
        email: { status: 'falhou', mensagemId: 'mensagem-email-existente', erro: 'fila indisponivel' },
        whatsapp: { status: 'pendente', mensagemId: 'mensagem-whatsapp-existente' }
      },
      payload: {
        pacienteNome: 'Ana Paula',
        profissionalNome: 'Dra Carla',
        emailContato: 'ana@example.com',
        whatsappContato: '5511999999999'
      },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico, comunicacoes } = criarServico({
      consulta: consultaExistente,
      consultas: [consultaExistente]
    });

    const resposta = await servico.reprocessarIntegracoes(
      'tenant-1',
      'consulta-reprocessar',
      usuarioColaborador
    );

    // R4-703-03: o pendente do WhatsApp também é retomado pelo mesmo id.
    expect(comunicacoes.publicarEventoNotificacao.mock.calls.map((chamada) => chamada[1]))
      .toEqual(['mensagem-email-existente', 'mensagem-whatsapp-existente']);
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(resposta.notificacoes.email).toEqual({
      status: 'pendente',
      mensagemId: 'mensagem-email-existente'
    });
    expect(resposta.notificacoes.whatsapp).toEqual({
      status: 'pendente',
      mensagemId: 'mensagem-whatsapp-existente'
    });
  });

  it('deve gravar consulta online com link e levar o link para notificacao e evento Google', async () => {
    const { servico, repositorios, googleCalendar, comunicacoes } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });

    const consulta = await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        modalidade: 'online',
        linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
        emailContato: 'ana@example.com',
        enviarNotificacoes: true
      },
      usuarioColaborador
    );

    expect(repositorios.consulta.save).toHaveBeenCalledWith(
      expect.objectContaining({
        modalidade: 'online',
        linkTeleconsulta: 'https://meet.google.com/abc-defg-hij'
      })
    );
    expect(consulta.modalidade).toBe('online');
    expect(consulta.linkTeleconsulta).toBe('https://meet.google.com/abc-defg-hij');
    expect(googleCalendar.criarEvento).toHaveBeenCalledWith(
      expect.objectContaining({
        descricao: expect.stringContaining('Sala online: https://meet.google.com/abc-defg-hij')
      })
    );
    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        payload: expect.objectContaining({
          modalidade: 'online',
          linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
          texto: expect.stringContaining('https://meet.google.com/abc-defg-hij')
        })
      }),
      expect.objectContaining({ transacao: expect.anything() })
    );
  });

  it('nao deve guardar link quando a consulta e presencial', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });

    const consulta = await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
        enviarNotificacoes: false
      },
      usuarioColaborador
    );

    expect(consulta.modalidade).toBe('presencial');
    expect(consulta.linkTeleconsulta).toBeUndefined();
    expect(repositorios.consulta.save).toHaveBeenCalledWith(
      expect.objectContaining({ modalidade: 'presencial', linkTeleconsulta: undefined })
    );
    expect(googleCalendar.criarEvento).toHaveBeenCalledWith(
      expect.objectContaining({ descricao: expect.not.stringContaining('Sala online') })
    );
  });

  it('deve limpar o link ao remarcar trocando a consulta para presencial', async () => {
    const { servico, repositorios } = criarServico({
      consultas: [
        {
          id: 'consulta-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Ana Paula',
          inicioEm: new Date('2026-07-22T12:00:00.000Z'),
          fimEm: new Date('2026-07-22T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          modalidade: 'online',
          linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
          status: 'agendada',
          notificacoes: {},
          payload: {},
          criadoEm: new Date(),
          atualizadoEm: new Date()
        }
      ]
    });

    const consulta = await servico.remarcarConsulta(
      'tenant-1',
      'consulta-1',
      { inicioEm: '2026-07-23T12:00:00.000Z', duracaoMinutos: 60, modalidade: 'presencial' },
      usuarioColaborador
    );

    expect(consulta.modalidade).toBe('presencial');
    expect(consulta.linkTeleconsulta).toBeNull();
    // Indefinido não seria gravado: a sala continuaria no banco, que recusa a consulta presencial.
    expect(repositorios.consulta.save).toHaveBeenCalledWith(
      expect.objectContaining({ modalidade: 'presencial', linkTeleconsulta: null })
    );
  });

  it('deve preservar o link ao remarcar consulta online sem informar modalidade', async () => {
    const { servico } = criarServico({
      consultas: [
        {
          id: 'consulta-1',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Ana Paula',
          inicioEm: new Date('2026-07-22T12:00:00.000Z'),
          fimEm: new Date('2026-07-22T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          modalidade: 'online',
          linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
          status: 'agendada',
          notificacoes: {},
          payload: {},
          criadoEm: new Date(),
          atualizadoEm: new Date()
        }
      ]
    });

    const consulta = await servico.remarcarConsulta(
      'tenant-1',
      'consulta-1',
      { inicioEm: '2026-07-23T12:00:00.000Z', duracaoMinutos: 60 },
      usuarioColaborador
    );

    expect(consulta.modalidade).toBe('online');
    expect(consulta.linkTeleconsulta).toBe('https://meet.google.com/abc-defg-hij');
  });

  it('deve resolver credenciais Google do profissional conectado e repassar ao criar evento no Google Calendar', async () => {
    const credenciaisDoProfissional = {
      clientId: 'client-profissional-1',
      clientSecret: 'secret-profissional-1',
      refreshToken: 'refresh-profissional-1',
      calendarId: 'calendar-profissional-1'
    };
    const { servico, googleCalendar, servicoConexao } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      },
      credenciaisGoogle: credenciaisDoProfissional
    });

    await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        enviarNotificacoes: false
      },
      usuarioColaborador
    );

    expect(servicoConexao.lerConexaoAtiva).toHaveBeenCalledWith(expect.anything(), 'tenant-1', 'profissional-1');
    expect(googleCalendar.criarEvento).toHaveBeenCalledWith(
      expect.objectContaining({ credenciais: credenciaisDoProfissional })
    );
  });

  it('deve usar template Meta mapeado para consulta agendada e montar parametros do corpo', async () => {
    const { servico, comunicacoes } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      },
      templates: [
        { id: 'template-email', canal: 'email', aprovado: true, nome: 'Agendamento email', conteudo: {} },
        {
          id: 'template-whatsapp-generico',
          canal: 'whatsapp',
          aprovado: true,
          nome: 'Resposta manual',
          codigoExterno: 'resposta_manual',
          conteudo: { evento: 'whatsapp.manual', idioma: 'pt_BR' }
        },
        {
          id: 'template-whatsapp-agenda',
          canal: 'whatsapp',
          aprovado: true,
          nome: 'Consulta agendada',
          codigoExterno: 'consulta_agendada',
          conteudo: {
            evento: 'agenda.consulta.agendada',
            idioma: 'pt_BR',
            parametros: ['nomePaciente', 'dataConsulta', 'horaConsulta']
          }
        }
      ]
    });

    await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        emailContato: 'ana@example.com',
        whatsappContato: '5511992362080',
        enviarNotificacoes: true
      },
      usuarioColaborador
    );

    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-whatsapp',
        templateId: 'template-whatsapp-agenda',
        payload: expect.objectContaining({
          idioma: 'pt_BR',
          evento: 'agenda.consulta.agendada',
          components: [
            {
              type: 'body',
              parameters: [
                { type: 'text', text: 'Ana Paula' },
                { type: 'text', text: '22/07/2026' },
                { type: 'text', text: '09:00' }
              ]
            }
          ]
        })
      }),
      expect.objectContaining({ transacao: expect.anything() })
    );
  });

  it('deve rejeitar consultas com data final anterior ao inicio', async () => {
    const { servico } = criarServico();

    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          fimEm: '2026-07-22T11:00:00.000Z'
        },
        usuarioColaborador
      )
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('deve rejeitar consulta que conflita com horario agendado do mesmo profissional', async () => {
    const { servico } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      },
      consultas: [
        {
          id: 'consulta-existente',
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          pacienteId: 'paciente-2',
          status: 'agendada',
          inicioEm: new Date('2026-07-22T12:30:00.000Z'),
          fimEm: new Date('2026-07-22T13:30:00.000Z')
        }
      ]
    });

    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 60
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');
  });

  it('bloqueia agendamento quando ha um bloqueio externo do Google no mesmo horario', async () => {
    const { servico } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      },
      bloqueiosExternos: [
        {
          id: 'bloqueio-1',
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          googleEventId: 'google-evento-externo-1',
          inicioEm: new Date('2026-07-22T12:30:00.000Z'),
          fimEm: new Date('2026-07-22T13:30:00.000Z')
        }
      ]
    });

    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 60
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');
  });

  it('detecta conflito com bloqueio externo consultando por sobreposicao de horario (nao mais em memoria com take:500)', async () => {
    const bloqueioInicio = new Date('2026-09-01T10:00:00.000Z');
    const bloqueioFim = new Date('2026-09-01T10:30:00.000Z');
    const janelaInicio = new Date('2026-09-01T09:45:00.000Z');
    const janelaFim = new Date('2026-09-01T10:15:00.000Z');
    const { servico, repositorios } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      },
      bloqueiosExternos: [
        {
          id: 'bloqueio-agenda-externa-1',
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          googleEventId: 'google-event-external-1',
          inicioEm: bloqueioInicio,
          fimEm: bloqueioFim
        }
      ]
    });

    // Tentar agendar consulta que sobrepõe o bloqueio (janela: 09:45-10:15, bloqueio: 10:00-10:30)
    await expect(
      servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          inicioEm: janelaInicio.toISOString(),
          fimEm: janelaFim.toISOString()
        },
        usuarioColaborador
      )
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');

    // Verificar que o .exists() foi chamado com tenantId, profissionalId, e os operadores TypeORM
    // onde inicioEm: LessThan(janelaFim) e fimEm: MoreThan(janelaInicio)
    expect(repositorios.bloqueioExterno.exists).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
          profissionalId: 'profissional-1',
          inicioEm: expect.objectContaining({ _value: janelaFim }),
          fimEm: expect.objectContaining({ _value: janelaInicio })
        })
      })
    );
  });

  it('deve remarcar consulta e atualizar evento no Google Calendar', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      local: 'Sala 1',
      observacoes: 'Primeira consulta',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      googleEventHtmlLink: 'https://calendar.google/event',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula', profissionalNome: 'Dra Carla', emailContato: 'ana@example.com' },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico, googleCalendar, repositorios } = criarServico({
      consulta: consultaExistente,
      consultas: [consultaExistente]
    });

    const consulta = await servico.remarcarConsulta(
      'tenant-1',
      'consulta-1',
      {
        inicioEm: '2026-07-23T14:00:00.000Z',
        duracaoMinutos: 45,
        local: 'Sala 2',
        observacoes: 'Remarcada por solicitacao do paciente'
      },
      usuarioColaborador
    );

    expect(googleCalendar.atualizarEvento).toHaveBeenCalledWith(
      expect.objectContaining({
        calendarId: 'primary',
        eventId: 'event-1',
        inicioEm: new Date('2026-07-23T14:00:00.000Z'),
        fimEm: new Date('2026-07-23T14:45:00.000Z'),
        local: 'Sala 2',
        emailConvidado: 'ana@example.com'
      })
    );
    expect(repositorios.consulta.findOne).toHaveBeenCalledWith({
      where: { pacienteId: 'paciente-1', id: 'consulta-1', tenantId: 'tenant-1' },
      lock: { mode: 'pessimistic_write' }
    });
    expect(consulta.inicioEm).toEqual(new Date('2026-07-23T14:00:00.000Z'));
    expect(consulta.fimEm).toEqual(new Date('2026-07-23T14:45:00.000Z'));
    expect(consulta.notificacoes.googleCalendar).toEqual(expect.objectContaining({ sincronizado: true }));
    expect(consulta.payload.historico).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          acao: 'remarcada',
          inicioAnteriorEm: '2026-07-22T12:00:00.000Z',
          inicioNovoEm: '2026-07-23T14:00:00.000Z'
        })
      ])
    );
  });

  it('deve cancelar consulta e cancelar evento no Google Calendar', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula' },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico, googleCalendar, repositorios } = criarServico({
      consulta: consultaExistente,
      consultas: [consultaExistente]
    });

    const consulta = await servico.cancelarConsulta(
      'tenant-1',
      'consulta-1',
      { motivo: 'Paciente solicitou remarcacao futura.' },
      usuarioColaborador
    );

    expect(googleCalendar.cancelarEvento).toHaveBeenCalledWith({
      consultaId: 'consulta-1', calendarId: 'primary', eventId: 'event-1', decidirAvisoNoEnvio: expect.any(Function)
    });
    expect(repositorios.consulta.findOne).toHaveBeenCalledWith({
      where: { pacienteId: 'paciente-1', id: 'consulta-1', tenantId: 'tenant-1' },
      lock: { mode: 'pessimistic_write' }
    });
    expect(consulta.status).toBe('cancelada');
    // A partir da Fase B da criptografia residual (Fase 261), o historico so
    // registra que um motivo foi informado -- o texto vai para a coluna cifrada.
    expect(consulta.payload.historico).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          acao: 'cancelada',
          motivoRegistrado: true
        })
      ])
    );
    expect((consulta.payload.historico as Array<Record<string, unknown>>).some((evento) => 'motivo' in evento)).toBe(
      false
    );
    expect(consulta.motivoCancelamento).toBe('Paciente solicitou remarcacao futura.');
  });

  it('marca motivo de cancelamento como ilegivel sem derrubar a consulta', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula' },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico, criptografia } = criarServico({ consulta: consultaExistente, consultas: [consultaExistente] });
    (criptografia.descriptografar as jest.Mock).mockImplementationOnce(() => {
      throw new Error('chave rotacionada');
    });

    const consulta = await servico.cancelarConsulta(
      'tenant-1',
      'consulta-1',
      { motivo: 'Paciente solicitou remarcacao futura.' },
      usuarioColaborador
    );

    expect(consulta.motivoCancelamento).toBe('Motivo de cancelamento ilegivel.');
  });

  it('nao grava motivo cifrado quando o cancelamento nao informa motivo', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula' },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico } = criarServico({ consulta: consultaExistente, consultas: [consultaExistente] });

    const consulta = await servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);

    expect(consulta.motivoCancelamento).toBeUndefined();
    expect(consulta.payload.historico).toEqual(
      expect.arrayContaining([expect.objectContaining({ acao: 'cancelada', motivoRegistrado: false })])
    );
  });

  it('registra origem profissional no historico ao cancelar pelo console', async () => {
    const consultaExistente = {
      id: 'consulta-profissional',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleEventId: 'google-event-1',
      notificacoes: {},
      payload: {}
    };
    const { servico } = criarServico({ consultas: [consultaExistente] });

    const consulta = await servico.cancelarConsulta(
      'tenant-1',
      consultaExistente.id,
      {},
      usuarioColaborador
    );

    expect(consulta.payload.historico).toEqual(
      expect.arrayContaining([expect.objectContaining({ acao: 'cancelada', origem: 'profissional' })])
    );
  });

  it('registra origem paciente somente quando a consulta pertence ao paciente autenticado', async () => {
    const consultaExistente = {
      id: 'consulta-paciente',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {}
    };
    const { servico, repositorios } = criarServico({
      consultas: [consultaExistente],
      pacientes: [
        {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-paciente-1',
          profissionalResponsavelId: 'profissional-1'
        },
        {
          id: 'paciente-2',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-paciente-2',
          profissionalResponsavelId: 'profissional-1'
        }
      ]
    });
    const desmarcar = (
      servico as unknown as {
        desmarcarConsultaPeloPaciente(
          tenantId: string,
          consultaId: string,
          usuarioId: string
        ): Promise<{ id: string; status: string }>;
      }
    ).desmarcarConsultaPeloPaciente;

    await expect(
      desmarcar.call(servico, 'tenant-1', consultaExistente.id, 'usuario-paciente-2')
    ).rejects.toThrow('Consulta nao encontrada.');

    const consulta = await desmarcar.call(
      servico,
      'tenant-1',
      consultaExistente.id,
      'usuario-paciente-1'
    );
    expect(repositorios.consulta.save).toHaveBeenCalledWith(
      expect.objectContaining({
        payload: expect.objectContaining({
          historico: expect.arrayContaining([expect.objectContaining({ acao: 'cancelada', origem: 'paciente' })])
        })
      })
    );
    // Resposta do paciente e estreita de proposito: sem payload, sem link de sala,
    // sem contatos e sem ids do Google.
    expect(consulta).toEqual({ id: consultaExistente.id, status: 'cancelada' });
  });

  it('nao deve devolver link de teleconsulta nem payload ao paciente que desmarca a propria consulta', async () => {
    const { servico } = criarServico({
      consultas: [
        {
          id: 'consulta-online',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-1',
          titulo: 'Consulta - Ana Paula',
          inicioEm: new Date('2026-07-22T12:00:00.000Z'),
          fimEm: new Date('2026-07-22T13:00:00.000Z'),
          timezone: 'America/Sao_Paulo',
          modalidade: 'online',
          linkTeleconsulta: 'https://meet.google.com/abc-defg-hij',
          status: 'agendada',
          notificacoes: {},
          payload: { emailContato: 'ana@example.com', whatsappContato: '5511992362080' },
          criadoEm: new Date(),
          atualizadoEm: new Date()
        }
      ],
      pacientes: [
        {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-paciente-1',
          profissionalResponsavelId: 'profissional-1'
        }
      ]
    });

    const resposta = await servico.desmarcarConsultaPeloPaciente('tenant-1', 'consulta-online', 'usuario-paciente-1');

    expect(resposta).toEqual({ id: 'consulta-online', status: 'cancelada' });
    expect(JSON.stringify(resposta)).not.toContain('meet.google.com');
    expect(JSON.stringify(resposta)).not.toContain('ana@example.com');
  });

  it('registra origem google sem converter para origem interna', async () => {
    const consultaExistente = {
      id: 'consulta-google',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleEventId: 'google-event-1',
      notificacoes: {},
      payload: {}
    };
    const { servico } = criarServico({ consultas: [consultaExistente] });

    const consulta = await servico.cancelarConsultaComoSistema(
      'tenant-1',
      consultaExistente.id,
      {},
      'profissional-1',
      'google-event-1'
    );

    expect(consulta?.payload.historico).toEqual(
      expect.arrayContaining([expect.objectContaining({ acao: 'cancelada', origem: 'google' })])
    );
  });

  it('cancela o evento Google ao registrar cancelada como desfecho', async () => {
    const consultaExistente = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      notificacoes: {},
      payload: { pacienteNome: 'Ana Paula' },
      criadoEm: new Date('2026-07-20T12:00:00.000Z'),
      atualizadoEm: new Date('2026-07-20T12:00:00.000Z')
    };
    const { servico, googleCalendar, repositorios } = criarServico({
      consulta: consultaExistente,
      consultas: [consultaExistente]
    });

    const consulta = await servico.registrarDesfecho(
      'tenant-1',
      'consulta-1',
      { status: 'cancelada' },
      usuarioColaborador
    );

    expect(googleCalendar.cancelarEvento).toHaveBeenCalledWith({
      consultaId: 'consulta-1', calendarId: 'primary', eventId: 'event-1', decidirAvisoNoEnvio: expect.any(Function)
    });
    expect(repositorios.consulta.findOne).toHaveBeenCalledWith({
      where: { pacienteId: 'paciente-1', id: 'consulta-1', tenantId: 'tenant-1' },
      lock: { mode: 'pessimistic_write' }
    });
    expect(consulta).toEqual(
      expect.objectContaining({
        status: 'cancelada',
        notificacoes: expect.objectContaining({
          googleCalendar: expect.objectContaining({ sincronizado: true })
        })
      })
    );
    await expect(
      servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'cancelada' }, usuarioColaborador)
    ).rejects.toThrow('Consulta encerrada nao pode receber novo desfecho.');
    expect(googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
  });

  it('permite ao profissional concluir apenas a propria consulta', async () => {
    const consultaUm = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {},
      payload: {},
      criadoEm: new Date(),
      atualizadoEm: new Date()
    };
    const consultaDois = {
      ...consultaUm,
      id: 'consulta-2',
      pacienteId: 'paciente-2',
      profissionalId: 'profissional-2'
    };
    const { servico, repositorios } = criarServico({
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        usuarioId: 'usuario-profissional-1'
      },
      consultas: [consultaUm, consultaDois]
    });

    await expect(
      servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'concluida' }, usuarioProfissional)
    ).resolves.toEqual(expect.objectContaining({ status: 'concluida' }));
    await expect(
      servico.registrarDesfecho('tenant-1', 'consulta-2', { status: 'falta' }, usuarioProfissional)
    ).rejects.toThrow('Consulta nao encontrada.');
    expect(repositorios.consulta.findOne).toHaveBeenCalledWith({
      where: { pacienteId: 'paciente-1',
        id: 'consulta-1',
        tenantId: 'tenant-1',
        profissionalId: 'profissional-1'
      },
      lock: { mode: 'pessimistic_write' }
    });
  });

  it('mantem consulta reagendada ativa e nao permite desfecho terminal duas vezes', async () => {
    const consulta = {
      id: 'consulta-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-22T12:00:00.000Z'),
      fimEm: new Date('2026-07-22T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      googleCalendarId: 'primary',
      googleEventId: 'event-1',
      notificacoes: {},
      payload: {},
      criadoEm: new Date(),
      atualizadoEm: new Date()
    };
    const { servico } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1'
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        usuarioId: 'usuario-profissional-1'
      },
      consultas: [consulta]
    });

    await servico.remarcarConsulta(
      'tenant-1',
      'consulta-1',
      { inicioEm: '2026-07-23T14:00:00.000Z', duracaoMinutos: 45 },
      usuarioProfissional
    );
    expect(consulta.status).toBe('reagendada');

    await servico.registrarDesfecho(
      'tenant-1',
      'consulta-1',
      { status: 'concluida' },
      usuarioProfissional
    );
    await expect(
      servico.registrarDesfecho('tenant-1', 'consulta-1', { status: 'falta' }, usuarioProfissional)
    ).rejects.toThrow('Consulta encerrada nao pode receber novo desfecho.');
    await expect(
      servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioProfissional)
    ).rejects.toThrow('Consulta encerrada nao pode ser cancelada.');
  });

  it('mantem reagendada em conflito e libera horario de consulta terminal', async () => {
    const consultaReagendada = {
      id: 'consulta-reagendada',
      tenantId: 'tenant-1',
      profissionalId: 'profissional-1',
      pacienteId: 'paciente-2',
      status: 'reagendada',
      inicioEm: new Date('2026-07-22T12:30:00.000Z'),
      fimEm: new Date('2026-07-22T13:30:00.000Z')
    };
    const consultaConcluida = {
      ...consultaReagendada,
      id: 'consulta-concluida',
      status: 'concluida'
    };
    const dadosBase = {
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula')
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    };
    const entrada = {
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      inicioEm: '2026-07-22T12:00:00.000Z',
      duracaoMinutos: 60
    };

    const servicoComReagendada = criarServico({ ...dadosBase, consultas: [consultaReagendada] }).servico;
    await expect(
      servicoComReagendada.criarConsulta('tenant-1', entrada, usuarioColaborador)
    ).rejects.toThrow('Ja existe consulta agendada neste horario para o profissional.');

    const servicoComConcluida = criarServico({ ...dadosBase, consultas: [consultaConcluida] }).servico;
    await expect(
      servicoComConcluida.criarConsulta('tenant-1', entrada, usuarioColaborador)
    ).resolves.toEqual(expect.objectContaining({ status: 'agendada' }));
  });

  it('deve respeitar contato estruturado e preferencias do portal do paciente', async () => {
    const { servico, comunicacoes } = criarServico({
      paciente: {
        id: 'paciente-1',
        tenantId: 'tenant-1',
        profissionalResponsavelId: 'profissional-1',
        nomeCriptografado: Buffer.from('cripto:Ana Paula'),
        contatoCriptografado: Buffer.from(
          'cripto:{"email":"ana@example.com","whatsapp":"5511992362080","preferencias":{"email":true,"whatsapp":false}}'
        )
      },
      profissional: {
        id: 'profissional-1',
        tenantId: 'tenant-1',
        nomeCriptografado: Buffer.from('cripto:Dra Carla')
      }
    });

    const consulta = await servico.criarConsulta(
      'tenant-1',
      {
        pacienteId: 'paciente-1',
        inicioEm: '2026-07-22T12:00:00.000Z',
        enviarNotificacoes: true
      },
      usuarioColaborador
    );

    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledTimes(1);
    expect(comunicacoes.dispararAvisoAgenda).toHaveBeenCalledWith(
      'tenant-1',
      expect.objectContaining({
        canalId: 'canal-email',
        payload: expect.objectContaining({ destino: 'ana@example.com' })
      }),
      expect.objectContaining({ transacao: expect.anything() })
    );
    // R4-788-31: o contato existe na ficha; o que falta é o paciente aceitar o canal.
    expect(consulta.notificacoes.whatsapp).toEqual({ status: 'ignorado', motivo: 'preferencia_desativada' });
  });

  describe('escopo pacientes_responsaveis para Professional', () => {
    it('nega cancelamento de consulta cujo paciente saiu da carteira', async () => {
      const consulta = {
        id: 'consulta-1',
        tenantId: 'tenant-1',
        pacienteId: 'paciente-2',
        profissionalId: 'profissional-1',
        status: 'agendada'
      };
      const { servico, repositorios } = criarServico({
        paciente: {
          id: 'paciente-2',
          tenantId: 'tenant-1',
          profissionalResponsavelId: 'profissional-2'
        },
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        consultas: [consulta]
      });
      await expect(servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioProfissional))
        .rejects.toThrow('Consulta nao encontrada.');
      expect(repositorios.consulta.save).not.toHaveBeenCalled();
    });

    it('nega reutilizacao de consulta por referencia externa fora da carteira', async () => {
      const { servico, repositorios } = criarServico({
        paciente: {
          id: 'paciente-2',
          tenantId: 'tenant-1',
          profissionalResponsavelId: 'profissional-2'
        },
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' },
        consultas: [{
          id: 'consulta-alheia',
          tenantId: 'tenant-1',
          pacienteId: 'paciente-2',
          profissionalId: 'profissional-1',
          referenciaExterna: 'referencia-existente'
        }]
      });
      await expect(servico.criarConsulta('tenant-1', {
        pacienteId: 'paciente-2',
        referenciaExterna: 'referencia-existente',
        inicioEm: '2026-07-22T12:00:00.000Z'
      }, usuarioProfissional)).rejects.toThrow('Consulta nao encontrada.');
      expect(repositorios.consulta.save).not.toHaveBeenCalled();
    });

    it('nega criar consulta para paciente de outra carteira', async () => {
      const { servico, repositorios } = criarServico({
        paciente: {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          profissionalResponsavelId: 'profissional-outro-2',
          nomeCriptografado: Buffer.from('cripto:Ana Paula')
        },
        profissional: {
          id: 'profissional-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-profissional-1',
          nomeCriptografado: Buffer.from('cripto:Dra Carla')
        }
      });

      await expect(servico.criarConsulta(
        'tenant-1',
        {
          pacienteId: 'paciente-1',
          profissionalId: 'profissional-outro-2',
          inicioEm: '2026-07-22T12:00:00.000Z',
          duracaoMinutos: 60,
          enviarNotificacoes: false
        },
        usuarioProfissional
      )).rejects.toThrow('Paciente nao encontrado.');

      expect(repositorios.consulta.save).not.toHaveBeenCalled();
    });

    it('usa o proprio profissional para paciente da carteira', async () => {
      const { servico, repositorios } = criarServico({
        paciente: {
          id: 'paciente-1',
          tenantId: 'tenant-1',
          profissionalResponsavelId: 'profissional-1',
          nomeCriptografado: Buffer.from('cripto:Paciente')
        },
        profissional: {
          id: 'profissional-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-profissional-1',
          nomeCriptografado: Buffer.from('cripto:Profissional')
        }
      });
      await servico.criarConsulta('tenant-1', {
        pacienteId: 'paciente-1',
        profissionalId: 'profissional-outro-2',
        inicioEm: '2026-07-22T12:00:00.000Z',
        duracaoMinutos: 60,
        enviarNotificacoes: false
      }, usuarioProfissional);
      expect(repositorios.consulta.save).toHaveBeenCalledWith(
        expect.objectContaining({ profissionalId: 'profissional-1', pacienteId: 'paciente-1' })
      );
    });

    it('deve listar consultas filtrando apenas pelo profissional autenticado', async () => {
      const { servico, repositorios } = criarServico({
        profissional: { id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }
      });

      await servico.listarConsultas('tenant-1', usuarioProfissional);

      expect(repositorios.consulta.find).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ profissionalId: 'profissional-1' }) })
      );
    });

    it('deve tratar consulta de outro profissional como nao encontrada ao remarcar', async () => {
      const repositorios = {
        consulta: {
          create: jest.fn((entrada: Record<string, unknown>) => entrada),
          save: jest.fn(async (entrada: Record<string, unknown>) => entrada),
          find: jest.fn(async () => []),
          findOne: jest.fn(async () => null)
        },
        paciente: { findOne: jest.fn(async () => null) },
        profissional: {
          findOne: jest.fn(async () => ({ id: 'profissional-1', tenantId: 'tenant-1', usuarioId: 'usuario-profissional-1' }))
        }
      };
      const gerenciador = {
        getRepository: jest.fn((entidade: { name: string }) => {
          if (entidade === AgendaConsultaOrm) return repositorios.consulta;
          if (entidade === PacienteOrm) return repositorios.paciente;
          if (entidade === ProfissionalOrm) return repositorios.profissional;
          throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
        })
      };
      const servico = new ServicoAgenda(
        {
          executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
            operacao(gerenciador)
          )
        } as never,
        { descriptografar: jest.fn() } as never,
        {} as never,
        {} as never,
        { obterConexaoAtiva: jest.fn(async () => undefined) } as never,
        { reconciliarConsultaNaTransacao: jest.fn(async () => undefined) } as never
      );

      await expect(
        servico.remarcarConsulta(
          'tenant-1',
          'consulta-1',
          { inicioEm: '2026-07-23T14:00:00.000Z', duracaoMinutos: 45 },
          usuarioProfissional
        )
      ).rejects.toThrow('Consulta nao encontrada.');

      expect(repositorios.consulta.findOne).toHaveBeenCalledWith({
        where: { id: 'consulta-1', tenantId: 'tenant-1', profissionalId: 'profissional-1' }
      });
    });
  });
});

describe('R4-691-42: resultado da criação e primeira criação do aviso', () => {
  const profissional = { id: 'profissional-1', tenantId: 'tenant-1', nomeCriptografado: Buffer.from('cripto:Profissional Sintetico') };
  const pacienteAtivo = () => ({ id: 'paciente-1', tenantId: 'tenant-1', profissionalResponsavelId: 'profissional-1', statusCicloVida: 'ACTIVE',
    nomeCriptografado: Buffer.from('cripto:Paciente Sintetico') });
  const novaConsulta = {
    pacienteId: 'paciente-1', profissionalId: 'profissional-1', inicioEm: '2026-07-22T12:00:00.000Z', duracaoMinutos: 60,
    enviarNotificacoes: true, emailContato: 'sintetico@example.invalid', whatsappContato: '5500000000000'
  };
  const consultaCancelada = (sobrescrever: Record<string, unknown> = {}) => ({
    id: 'consulta-1', tenantId: 'tenant-1', pacienteId: 'paciente-1', profissionalId: 'profissional-1',
    titulo: 'Consulta - Paciente Sintetico', inicioEm: new Date('2026-07-22T12:00:00.000Z'),
    fimEm: new Date('2026-07-22T13:00:00.000Z'), timezone: 'America/Sao_Paulo', status: 'cancelada',
    notificacoes: {},
    payload: { pacienteNome: 'Paciente Sintetico', emailContato: 'sintetico@example.invalid', whatsappContato: '5500000000000' },
    criadoEm: new Date('2026-07-20T12:00:00.000Z'), atualizadoEm: new Date('2026-07-20T12:00:00.000Z'),
    ...sobrescrever
  });
  const chavesPedidas = (comunicacoes: ReturnType<typeof criarServico>['comunicacoes']) =>
    comunicacoes.dispararAvisoAgenda.mock.calls.map((chamada) => (chamada[1] as unknown as { chaveIdempotencia?: string }).chaveIdempotencia);

  it('criação que termina depois de um cancelamento preserva os canais de cancelamento já gravados', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({ paciente: pacienteAtivo(), profissional });
    const cancelamentoEmail = { status: 'pendente', mensagemId: 'mensagem-cancelamento-email' };
    const cancelamentoWhatsapp = { status: 'pendente', mensagemId: 'mensagem-cancelamento-whatsapp' };
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      const gravada = (await repositorios.consulta.findOne({})) as Record<string, unknown>;
      await repositorios.consulta.save({ ...gravada, status: 'cancelada', notificacoes: { ...(gravada.notificacoes as object), cancelamentoEmail, cancelamentoWhatsapp } });
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true };
    });
    await servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
    const final = repositorios.consulta.save.mock.calls.at(-1)![0] as { notificacoes: Record<string, unknown> };
    expect(final.notificacoes.cancelamentoEmail).toEqual(cancelamentoEmail);
    expect(final.notificacoes.cancelamentoWhatsapp).toEqual(cancelamentoWhatsapp);
    expect(final.notificacoes.email).toEqual({ status: 'ignorado', motivo: 'consulta_encerrada' });
    // R4-709-10/19: o JSON legado só espelha a coluna; a resposta não leva o número interno.
    const linha = repositorios.consulta.linhas('consulta-1')[0] as Record<string, unknown> & { payload?: Record<string, unknown>; notificacoes?: Record<string, unknown> };
    for (const fonte of [linha.payload, linha.notificacoes]) {
      expect(fonte).toEqual(expect.objectContaining({ googleCalendar: linha.googleResumo }));
      expect(fonte).not.toHaveProperty('googleCalendarSeq');
    }
    // R4-709-42 (v10): o evento criado depois do cancelamento é adotado e cancelado no Google pelo fluxo de
    // cancelamento (vínculo e ficha conferidos sob lock), com o resultado do DELETE no resumo.
    expect(googleCalendar.cancelarEvento).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'primary', eventId: 'event-1' }));
    expect(repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({
      googleEventId: 'event-1',
      googleResumo: expect.objectContaining({ sincronizado: true, eventId: 'event-1' })
    }));
  });

  it('R4-709-42: cancelamento durante o OAuth do POST inicial: a decisão sob lock vê o cancelamento e o POST não sai', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({ consultas: [], paciente: pacienteAtivo(), profissional });
    let decisao: unknown;
    googleCalendar.criarEvento.mockImplementationOnce((async (entrada: { confirmarVigencia?: () => Promise<unknown> }) => {
      await servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      decisao = await entrada.confirmarVigencia?.();
      return decisao === 'vigente'
        ? { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true }
        : { sincronizado: false, motivo: 'remarcacao_superada' };
    }) as never);
    await servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
    expect(decisao).toBe('superada');
    const linha = repositorios.consulta.linhas('consulta-1')[0] as Record<string, unknown>;
    expect(linha.status).toBe('cancelada');
    expect(linha.googleEventId ?? null).toBeNull();
    expect(googleCalendar.cancelarEvento).not.toHaveBeenCalled();
  });

  it('R4-709-42: controle — sem concorrência, a decisão do POST inicial é "vigente" e o evento fica vinculado', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({ consultas: [], paciente: pacienteAtivo(), profissional });
    let decisao: unknown;
    googleCalendar.criarEvento.mockImplementationOnce((async (entrada: { confirmarVigencia?: (destino?: string) => Promise<unknown> }) => {
      decisao = await entrada.confirmarVigencia?.('marca-da-agenda');
      // R4-779-04: gravado antes do envio.
      expect(repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({ googleDestinos: ['marca-da-agenda'] }));
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true };
    }) as never);
    await servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
    expect(decisao).toBe('vigente');
    expect(repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({ googleEventId: 'event-1', status: 'agendada' }));
    expect(googleCalendar.cancelarEvento).not.toHaveBeenCalled();
  });

  it('R4-709-42: cancelamento depois do POST inicial (já enviado) cancela o evento vinculado', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({ consultas: [], paciente: pacienteAtivo(), profissional });
    googleCalendar.criarEvento.mockImplementationOnce((async () => {
      await servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true };
    }) as never);
    await servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
    expect(googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
    expect(googleCalendar.cancelarEvento).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'primary', eventId: 'event-1' }));
    const linha = repositorios.consulta.linhas('consulta-1')[0] as Record<string, unknown>;
    expect(linha).toEqual(expect.objectContaining({ status: 'cancelada', googleEventId: 'event-1' }));
    expect(linha.googleResumo).toEqual(expect.objectContaining({ sincronizado: true }));
  });

  it('duas operações que leem o canal de cancelamento vazio pedem a mesma mensagem (chave estável)', async () => {
    const chaves: unknown[][] = [];
    for (let operacao = 0; operacao < 2; operacao += 1) {
      const montado = criarServico({ consultas: [consultaCancelada()], pacientes: [pacienteAtivo()] });
      await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
      chaves.push(chavesPedidas(montado.comunicacoes));
    }
    expect(chaves[0]).toHaveLength(2);
    expect(chaves[0].every((chave) => typeof chave === 'string' && chave.startsWith('aviso-inicial:'))).toBe(true);
    expect(chaves[1]).toEqual(chaves[0]);
    // Uma chave por canal.
    expect(chaves[0][0]).not.toBe(chaves[0][1]);
  });

  it('cancelamento repetido com o canal ainda vazio reaproveita a chave do primeiro aviso', async () => {
    const chaves: unknown[][] = [];
    for (let operacao = 0; operacao < 2; operacao += 1) {
      const montado = criarServico({ consultas: [consultaCancelada({ status: 'agendada' })], pacientes: [pacienteAtivo()] });
      await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
      chaves.push(chavesPedidas(montado.comunicacoes));
    }
    expect(chaves[0]).toHaveLength(2);
    expect(chaves[0].every((chave) => typeof chave === 'string' && chave.startsWith('aviso-inicial:'))).toBe(true);
    expect(chaves[1]).toEqual(chaves[0]);
  });

  it('a chave muda com o conteúdo do aviso, com a consulta e com o tipo de aviso', async () => {
    const chaveEmail = async (consulta: Record<string, unknown>, acao: 'reprocessar' | 'criar' = 'reprocessar') => {
      if (acao === 'criar') {
        const montado = criarServico({ paciente: pacienteAtivo(), profissional });
        await montado.servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
        return chavesPedidas(montado.comunicacoes)[0];
      }
      const montado = criarServico({ consultas: [consulta], pacientes: [pacienteAtivo()] });
      await montado.servico.reprocessarIntegracoes('tenant-1', String(consulta.id), usuarioColaborador);
      return chavesPedidas(montado.comunicacoes)[0];
    };
    const base = await chaveEmail(consultaCancelada());
    const outroHorario = await chaveEmail(consultaCancelada({
      inicioEm: new Date('2026-07-23T12:00:00.000Z'), fimEm: new Date('2026-07-23T13:00:00.000Z')
    }));
    const outraConsulta = await chaveEmail(consultaCancelada({ id: 'consulta-2' }));
    const agendamento = await chaveEmail({}, 'criar');
    expect(new Set([base, outroHorario, outraConsulta, agendamento]).size).toBe(4);
    expect(String(agendamento)).toMatch(/^aviso-inicial:/);
    // Nada da consulta em claro: nem o id, nem o índice cego.
    expect(String(base)).not.toContain('consulta-1');
    expect(String(base)).not.toContain('cega:');
  });

  it('a mensagem devolvida pela chave passa pela conferência antes de ser publicada', async () => {
    const montado = criarServico({ consultas: [consultaCancelada()], pacientes: [pacienteAtivo()] });
    // Outra operação já entregou esta mensagem: a chave a devolve, e ela não sai de novo.
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      args[1] === 'mensagem-email'
        ? { decisao: 'enviada', mensagemId: 'mensagem-email' }
        : { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
    ));
    const resposta = await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls.map((chamada) => chamada[1]))
      .toEqual(['mensagem-email', 'mensagem-whatsapp']);
    expect(montado.comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-email');
    expect(montado.comunicacoes.publicarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-whatsapp');
    const notificacoes = (resposta as unknown as { notificacoes: Record<string, unknown> }).notificacoes;
    expect(notificacoes.cancelamentoEmail).toEqual({ status: 'enviado', mensagemId: 'mensagem-email' });
    expect(notificacoes.cancelamentoWhatsapp).toEqual({ status: 'pendente', mensagemId: 'mensagem-whatsapp' });
  });

  const ultimoSave = (repositorios: ReturnType<typeof criarServico>['repositorios']) =>
    repositorios.consulta.save.mock.calls.at(-1)![0] as { notificacoes: Record<string, unknown> };

  it('R4-709-11: remarcada durante a criação: o evento, criado com o horário anterior, é atualizado em seguida', async () => {
    const { servico, repositorios, googleCalendar } = criarServico({ paciente: pacienteAtivo(), profissional });
    googleCalendar.criarEvento.mockImplementationOnce(async () => {
      const linha = repositorios.consulta.linhas('consulta-1')[0];
      linha.inicioEm = new Date('2026-07-23T12:00:00.000Z');
      linha.fimEm = new Date('2026-07-23T13:00:00.000Z');
      return { sincronizado: true, calendarId: 'primary', eventId: 'event-1', criadoAgora: true };
    });
    // A escrita foi montada com o objeto da criação; a linha "do banco" precisa ser outro objeto para divergir dele.
    const salvar = repositorios.consulta.save.getMockImplementation()!;
    repositorios.consulta.save.mockImplementation(async (entrada) => ({ ...(await salvar(entrada)) }));
    await servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador);
    expect(repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({
      googleEventId: 'event-1',
      googleResumo: expect.objectContaining({ sincronizado: true })
    }));
    expect(googleCalendar.atualizarEvento).toHaveBeenCalledTimes(1);
    expect(googleCalendar.atualizarEvento).toHaveBeenCalledWith(expect.objectContaining({ inicioEm: new Date('2026-07-23T12:00:00.000Z') }));
  });

  it('R4-703-01: pendente atrasado do mesmo id não rebaixa o envio já gravado', async () => {
    const consulta: Record<string, unknown> = consultaCancelada();
    const montado = criarServico({ consultas: [consulta], pacientes: [pacienteAtivo()] });
    const enviado = { status: 'enviado', mensagemId: 'mensagem-email' };
    const conferir = montado.comunicacoes.conferirMensagemParaRepublicar.getMockImplementation()!;
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async (...args: unknown[]) => {
      // A outra operação que partiu do canal vazio recebeu o mesmo id e já gravou o envio (linha do banco).
      consulta.notificacoes = { cancelamentoEmail: enviado };
      return conferir(...args);
    });
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual(enviado);
  });

  it('CV-04 fatia 4a: falha ao atender o pedido de avisos não derruba a criação, e o resultado do Google fica', async () => {
    const { servico, repositorios, comunicacoes, gerenciador } = criarServico({ paciente: pacienteAtivo(), profissional });
    const consultar = gerenciador.query.getMockImplementation()!;
    gerenciador.query.mockImplementation(async (sql?: string, parametros?: unknown[]) => {
      if (sql?.includes("select payload->'canais'")) throw new Error('banco indisponivel');
      return consultar(sql, parametros);
    });
    await expect(servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador)).resolves.toBeDefined();
    expect(repositorios.consulta.linhas('consulta-1')[0]).toEqual(expect.objectContaining({ googleEventId: 'event-1' }));
    expect(comunicacoes.dispararAvisoAgenda).not.toHaveBeenCalled();
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it('R4-703-02: falha da conferência no cancelamento não derruba o cancelamento', async () => {
    const montado = criarServico({ consultas: [consultaCancelada({ status: 'agendada' })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async () => { throw new Error('banco indisponivel'); });
    await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).resolves.toBeDefined();
    const final = ultimoSave(montado.repositorios).notificacoes;
    expect(final.cancelamentoEmail).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
    expect(final.cancelamentoWhatsapp).toEqual({ status: 'pendente', mensagemId: 'mensagem-whatsapp' });
  });

  it('R4-703-03/05: reprocessamento explícito recupera o pendente gravado sem autorizar reenvio', async () => {
    // M1 (mesmo aviso lógico, outro id) já saiu; o resumo aponta para M2 pendente. Recuperar M2 não pode marcá-lo
    // como reenvio explícito: o worker continua tratando M2 como automático e o suprime por aviso_ja_entregue.
    const pendente = { status: 'pendente', mensagemId: 'mensagem-m2' };
    const montado = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: pendente } })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'pendente' }
    ));
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(montado.comunicacoes.recuperarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-m2');
    expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalledWith('tenant-1', 'mensagem-m2');
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual(pendente);
  });

  it('R4-703-05: recuperação indisponível confere o mesmo elo de novo; em envio mantém o gravado', async () => {
    const pendente = { status: 'pendente', mensagemId: 'mensagem-m2' };
    const montado = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: pendente } })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar
      .mockResolvedValueOnce({ decisao: 'republicar', mensagemId: 'mensagem-m2', situacao: 'pendente' })
      .mockResolvedValueOnce({ decisao: 'enviada', mensagemId: 'mensagem-m2' });
    montado.comunicacoes.recuperarEventoNotificacao.mockResolvedValueOnce('indisponivel');
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    const elos = montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls.map((chamada) => chamada[1]);
    expect(elos.slice(0, 2)).toEqual(['mensagem-m2', 'mensagem-m2']);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual({ status: 'enviado', mensagemId: 'mensagem-m2' });

    const emEnvio = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: pendente } })], pacientes: [pacienteAtivo()] });
    emEnvio.comunicacoes.conferirMensagemParaRepublicar.mockResolvedValueOnce({ decisao: 'republicar', mensagemId: 'mensagem-m2', situacao: 'pendente' });
    emEnvio.comunicacoes.recuperarEventoNotificacao.mockResolvedValueOnce('em_envio');
    await emEnvio.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(ultimoSave(emEnvio.repositorios).notificacoes.cancelamentoEmail).toEqual(pendente);
  });

  it('R4-703-07: pendente atrasado não esconde a falha já gravada para o mesmo id', async () => {
    const consulta: Record<string, unknown> = consultaCancelada();
    const montado = criarServico({ consultas: [consulta], pacientes: [pacienteAtivo()] });
    const falha = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'Envio anterior falhou; reprocesse para tentar de novo.' };
    const conferir = montado.comunicacoes.conferirMensagemParaRepublicar.getMockImplementation()!;
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementationOnce(async (...args: unknown[]) => {
      // A outra operação que partiu do canal vazio conferiu o mesmo id depois, viu a falha e já gravou.
      consulta.notificacoes = { cancelamentoEmail: falha };
      montado.repositorios.mensagem.findOne.mockResolvedValue({ id: 'mensagem-email', status: 'falhou' });
      return conferir(...args);
    });
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual(falha);
  });

  it('R4-703-07 (controle): a retomada explícita da falha lida por esta operação volta a pendente', async () => {
    const falha = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'falha sintetica' };
    const montado = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: falha } })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'falhou' }
    ));
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(montado.comunicacoes.retomarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email');
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
  });

  it('R4-703-07: retomada antiga não esconde a segunda falha do mesmo id (F1 → retomada → F2)', async () => {
    const f1 = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'falha sintetica 1' };
    const f2 = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'Envio anterior falhou; reprocesse para tentar de novo.' };
    const consulta: Record<string, unknown> = consultaCancelada({ notificacoes: { cancelamentoEmail: f1 } });
    const montado = criarServico({ consultas: [consulta], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'falhou' }
    ));
    montado.comunicacoes.retomarEventoNotificacao.mockImplementation(async () => {
      // Depois da retomada, a tentativa falha de novo e outra operação grava F2 antes desta gravar o resumo.
      consulta.notificacoes = { cancelamentoEmail: f2 };
      montado.repositorios.mensagem.findOne.mockResolvedValue({ id: 'mensagem-email', status: 'falhou' });
      return 'retomada';
    });
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual(f2);
  });

  it('R4-703-11: mensagem suprimida (cancelado) antes da gravação não vira pendente no resumo', async () => {
    const f2 = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'falha sintetica 2' };
    const montado = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: f2 } })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'falhou' }
    ));
    montado.comunicacoes.retomarEventoNotificacao.mockImplementation(async () => {
      // O worker suprime a mensagem (outro id do mesmo aviso já saiu) antes da gravação do resumo.
      montado.repositorios.mensagem.findOne.mockResolvedValue({ id: 'mensagem-email', status: 'cancelado' });
      return 'retomada';
    });
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual(f2);
  });

  it('R4-703-07 (controle): retomada legítima depois de F2 grava pendente (a mensagem voltou à fila)', async () => {
    const f2 = { status: 'falhou', mensagemId: 'mensagem-email', erro: 'falha sintetica 2' };
    const montado = criarServico({ consultas: [consultaCancelada({ notificacoes: { cancelamentoEmail: f2 } })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.conferirMensagemParaRepublicar.mockImplementation(async (...args: unknown[]) => (
      { decisao: 'republicar', mensagemId: String(args[1]), situacao: 'falhou' }
    ));
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(montado.repositorios.mensagem.findOne).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'mensagem-email', tenantId: 'tenant-1' }
    }));
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
  });

  it('R4-703-04: a chave do primeiro aviso acompanha a última saída de outro aviso do canal (A → B → A)', async () => {
    const chaveCom = async (ancora: string | undefined) => {
      const montado = criarServico({ consultas: [consultaCancelada()], pacientes: [pacienteAtivo()] });
      montado.comunicacoes.ancoraOcorrenciaAvisoConsulta.mockImplementation(async () => ancora);
      await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
      return { chaves: chavesPedidas(montado.comunicacoes), pedidos: montado.comunicacoes.ancoraOcorrenciaAvisoConsulta.mock.calls };
    };
    const primeira = await chaveCom(undefined);
    const depoisDeB = await chaveCom('mensagem-b-saiu');
    const mesmaVolta = await chaveCom('mensagem-b-saiu');
    expect(depoisDeB.chaves[0]).not.toBe(primeira.chaves[0]);
    expect(mesmaVolta.chaves).toEqual(depoisDeB.chaves);
    expect(String(depoisDeB.chaves[0])).toMatch(/^aviso-inicial:[0-9a-f]{64}$/);
    expect(String(depoisDeB.chaves[0])).not.toContain('mensagem-b-saiu');
    // Pedida por canal, com a identidade do aviso lógico (consulta, tipo e versão).
    expect(depoisDeB.pedidos).toEqual([
      ['tenant-1', expect.objectContaining({ consultaId: 'consulta-1', canalId: 'canal-email', tipo: 'cancelamento', versao: expect.any(String) })],
      ['tenant-1', expect.objectContaining({ consultaId: 'consulta-1', canalId: 'canal-whatsapp', tipo: 'cancelamento' })]
    ]);
  });

  it('R4-703-04: falha ao ler a âncora deixa o canal em falha reprocessável, sem derrubar a operação', async () => {
    const montado = criarServico({ consultas: [consultaCancelada({ status: 'agendada' })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.ancoraOcorrenciaAvisoConsulta.mockImplementation(async (...args: unknown[]) => {
      if ((args[1] as { canalId: string }).canalId === 'canal-email') throw new Error('banco indisponivel');
      return undefined;
    });
    await expect(montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador)).resolves.toBeDefined();
    const final = ultimoSave(montado.repositorios).notificacoes;
    expect(final.cancelamentoEmail).toEqual({ status: 'falhou', erro: expect.any(String) });
    expect(final.cancelamentoWhatsapp).toEqual({ status: 'pendente', mensagemId: 'mensagem-whatsapp' });
  });

  it('CV-04 fatia 4a: aviso que não pôde ser gravado com o cancelamento é gravado na conferência seguinte', async () => {
    const montado = criarServico({ consultas: [consultaCancelada({ status: 'agendada' })], pacientes: [pacienteAtivo()] });
    montado.comunicacoes.dispararAvisoAgenda.mockRejectedValueOnce(new Error('falha sintetica'));
    await montado.servico.cancelarConsulta('tenant-1', 'consulta-1', {}, usuarioColaborador);
    expect(avisosForaDaTransacao(montado.comunicacoes)).toHaveLength(1);
    expect(ultimoSave(montado.repositorios).notificacoes.cancelamentoEmail).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
  });

  it('CV-04 fatia 4a: fila fora do ar na publicação não derruba a criação nem muda o resumo', async () => {
    const { servico, repositorios, comunicacoes } = criarServico({ paciente: pacienteAtivo(), profissional });
    comunicacoes.publicarEventoNotificacao.mockRejectedValue(new Error('fila indisponivel'));
    await expect(servico.criarConsulta('tenant-1', novaConsulta, usuarioColaborador)).resolves.toBeDefined();
    expect(comunicacoes.publicarEventoNotificacao).toHaveBeenCalled();
    expect(ultimoSave(repositorios).notificacoes.email).toEqual({ status: 'pendente', mensagemId: 'mensagem-email' });
  });

  it('a primeira criação é conferida no caminho automático, mesmo no reprocessamento explícito', async () => {
    const montado = criarServico({ consultas: [consultaCancelada()], pacientes: [pacienteAtivo()] });
    await montado.servico.reprocessarIntegracoes('tenant-1', 'consulta-1', usuarioColaborador);
    expect(montado.comunicacoes.conferirMensagemParaRepublicar).toHaveBeenCalledTimes(2);
    for (const chamada of montado.comunicacoes.conferirMensagemParaRepublicar.mock.calls) {
      expect(chamada[4]).toEqual({ preservarFalha: true, pacienteId: 'paciente-1', contato: { tipo: expect.any(String), destino: expect.any(String) } });
    }
    expect(montado.comunicacoes.retomarEventoNotificacao).not.toHaveBeenCalled();
  });
});
