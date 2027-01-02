import { ConflictException, Logger, NotFoundException } from '@nestjs/common';
import { ServicoAuditoria, zerarTotalFalhasAuditoriaParaTeste } from '../../../infraestrutura/auditoria/servico-auditoria';
import { UserActionLogOrm } from '../../../infraestrutura/auditoria/user-action-log.orm';
import { ERRO_EVENTO_GOOGLE_CANCELADO, ERRO_EVENTO_GOOGLE_DESATUALIZADO, ERRO_EVENTO_GOOGLE_INCERTO, SQL_OBSERVAR_EVENTO_GOOGLE } from '../../agenda/aplicacao/escrita-google';
import {
  registrarAutorizacaoNegada,
  reiniciarJanelaAutorizacaoNegada,
  zerarTotalNegativasAutorizacaoParaTeste
} from '../../auth/apresentacao/auditoria-autorizacao';
import { ConsentimentoLgpdOrm } from '../../../infraestrutura/lgpd/consentimento-lgpd.orm';
import { In, Not } from 'typeorm';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { CanalNotificacaoOrm } from '../../comunicacoes/infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { SincronizacaoMobileOrm } from '../../mobile/infraestrutura/sincronizacao-mobile.orm';
import { ArquivoMidiaOrm } from '../../mobile/infraestrutura/arquivo-midia.orm';
import { TenantConfiguracaoOrm } from '../../tenancy/infraestrutura/tenant-configuracao.orm';
import { AlertaOperacional, ResultadoAlertasOperacionais, ServicoOperacoes } from './servico-operacoes';

function criarServico(
  opcoes: {
    health?: Record<string, unknown>;
  } = {}
) {
  const eventoFalho = {
    id: 'evento-1',
    tenantId: 'tenant-1',
    tipo: 'notificacao.enviar',
    payload: { mensagemId: 'mensagem-1' },
    status: 'falhou',
    tentativas: 3,
    erro: 'Redis indisponível',
    criadoEm: new Date('2026-01-01T00:00:00.000Z'),
    processadoEm: new Date()
  };
  const mensagens = [
    {
      id: 'mensagem-email-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      canalId: 'canal-email',
      templateId: 'template-email',
      status: 'falhou',
      payload: { destino: 'ana@example.com', evento: 'agenda.consulta.lembrete' },
      erro: 'SMTP indisponivel',
      criadoEm: new Date('2026-07-22T12:00:00.000Z')
    },
    {
      id: 'mensagem-whatsapp-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      canalId: 'canal-whatsapp',
      templateId: 'template-whatsapp',
      status: 'falhou',
      payload: { destino: '5511992362080', evento: 'agenda.consulta.lembrete' },
      erro: 'Token Meta expirado',
      criadoEm: new Date('2026-07-22T13:00:00.000Z')
    }
  ];
  const canais = [
    { id: 'canal-email', tenantId: 'tenant-1', tipo: 'email', nome: 'Email' },
    { id: 'canal-whatsapp', tenantId: 'tenant-1', tipo: 'whatsapp', nome: 'WhatsApp' }
  ];
  const consultas = [
    {
      id: 'consulta-google-1',
      tenantId: 'tenant-1',
      pacienteId: 'paciente-1',
      profissionalId: 'profissional-1',
      titulo: 'Consulta - Ana Paula',
      inicioEm: new Date('2026-07-23T12:00:00.000Z'),
      fimEm: new Date('2026-07-23T13:00:00.000Z'),
      timezone: 'America/Sao_Paulo',
      status: 'agendada',
      notificacoes: {
        googleCalendar: {
          sincronizado: false,
          motivo: 'falha_google_calendar',
          erro: 'Refresh token revogado'
        }
      },
      payload: { pacienteNome: 'Ana Paula' },
      criadoEm: new Date('2026-07-22T14:00:00.000Z'),
      atualizadoEm: new Date('2026-07-22T14:05:00.000Z')
    }
  ];
  const configuracoes = [
    {
      id: 'plano-1',
      tenantId: 'tenant-1',
      chave: 'plano_saas',
      valor: {
        planoId: 'profissional',
        status: 'trial',
        origem: 'manual_admin',
        renovacaoEm: '2026-08-22T00:00:00.000Z'
      },
      criadoEm: new Date('2026-07-20T10:00:00.000Z')
    },
    {
      id: 'interesse-1',
      tenantId: 'tenant-1',
      chave: 'assinatura_interesse',
      valor: {
        acao: 'upgrade',
        status: 'pendente',
        planoAtualId: 'profissional',
        planoAtual: 'Profissional',
        planoDesejado: 'clinica',
        observacao: 'Mais usuários administrativos.',
        solicitadoPorUsuarioId: 'cliente-1',
        solicitadoEm: '2026-07-22T10:00:00.000Z'
      },
      criadoEm: new Date('2026-07-22T10:00:00.000Z')
    }
  ];
  const paciente = { id: 'paciente-1', tenantId: 'tenant-1', statusCicloVida: 'ACTIVE' };
  const repositorios: Record<string, any> = {
    outbox: {
      count: jest.fn(async ({ where }: { where: { status: string; tipo?: unknown } | unknown[] }) => {
        if (Array.isArray(where)) return 4;
        if (JSON.stringify(where.tipo ?? '').includes('midia.copia') && Array.isArray((where.status as unknown as { value?: unknown }).value)) return 0;
        if ('criadoEm' in where) {
          if (where.status === 'pendente') return 4;
          if (where.status === 'processando') return 0;
          if (where.status === 'falhou' && 'tipo' in where) return 6;
          return 4;
        }
        const mapa: Record<string, number> = { pendente: 2, processando: 1, processado: 10, falhou: 3 };
        return mapa[where.status] ?? 0;
      }),
      find: jest.fn(async () => [eventoFalho]),
      findAndCount: jest.fn(async () => [[eventoFalho], 1]),
      findOne: jest.fn(async ({ where }: { where: { id: string; status: string } }) =>
        where.id === 'evento-1' && where.status === 'falhou' ? eventoFalho : null
      ),
      save: jest.fn(async (evento: Record<string, unknown>) => evento)
    },
    mensagens: {
      count: jest.fn(async ({ where }: { where: { criadoEm?: unknown } }) => (where.criadoEm ? 2 : 0)),
      find: jest.fn(async () => mensagens),
      findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string; status?: string } }) =>
        mensagens.find((mensagem) => mensagem.id === where.id && mensagem.tenantId === where.tenantId && (!where.status || mensagem.status === where.status)) ??
        null
      ),
      save: jest.fn(async (mensagem: Record<string, unknown>) => {
        const existente = mensagens.find((item) => item.id === mensagem.id);
        if (existente) Object.assign(existente, mensagem);
        return mensagem;
      })
    },
    canais: {
      find: jest.fn(async () => canais),
      findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string } }) =>
        canais.find((canal) => canal.id === where.id && canal.tenantId === where.tenantId) ?? null
      )
    },
    consultas: {
      find: jest.fn(async () => consultas),
      findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string } }) =>
        consultas.find((consulta) => consulta.id === where.id && consulta.tenantId === where.tenantId) ?? null
      ),
      save: jest.fn(async (consulta: Record<string, unknown>) => consulta)
    },
    // CV-02b lote 2 (R4-691-04): ficha da consulta, com o filtro Not('DELETED') do helper da agenda.
    paciente: {
      findOne: jest.fn(async ({ where }: { where: { id: string; tenantId: string; statusCicloVida?: { _type?: string; _value?: string } } }) => {
        if (where.id !== paciente.id || where.tenantId !== paciente.tenantId) return null;
        if (where.statusCicloVida?._type === 'not' && paciente.statusCicloVida === where.statusCicloVida._value) return null;
        return paciente;
      })
    },
    mobile: {
      count: jest.fn(async ({ where }: { where: { status: string; criadoEm?: unknown } }) => {
        if (where.criadoEm) return 3;
        return where.status === 'sincronizado' ? 8 : 1;
      }),
      find: jest.fn(async () => [{ idLocal: 'local-1', status: 'sincronizado' }])
    },
    arquivos: {
      count: jest.fn(async ({ where }: { where: { categoria: unknown; criadoEm?: unknown } }) => {
        if (!where.criadoEm) return 0;
        if (typeof where.categoria === 'string' && where.categoria === 'administrativo') return 5;
        if (where.categoria && typeof where.categoria === 'object' && '_value' in (where.categoria as object)) {
          const valores = (where.categoria as { _value: string[] })._value;
          return valores.includes('temporario') ? 6 : 9;
        }
        return 0;
      })
    },
    auditoria: {
      count: jest.fn(async () => 7),
      find: jest.fn(async () => [{ id: 'log-1', acao: 'pacientes.listar_dados_sensiveis', metadados: {} }]),
      findAndCount: jest.fn(async () => [[{ id: 'log-1', acao: 'pacientes.listar_dados_sensiveis', metadados: {} }], 1])
    },
    consentimentos: {
      count: jest.fn(async () => 1),
      find: jest.fn(async () => [
        {
          id: 'consentimento-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-paciente-1',
          tipo: 'solicitacao_lgpd_retificacao',
          versao: '2026-09',
          aceitoEm: new Date('2026-07-22T10:00:00.000Z'),
          metadados: {
            pacienteId: 'paciente-1',
            protocolo: 'LGPD-123',
            status: 'recebida',
            detalhes: 'Atualizar telefone cadastrado.'
          }
        },
        {
          id: 'tratativa-1',
          tenantId: 'tenant-1',
          usuarioId: 'usuario-admin-1',
          tipo: 'tratativa_lgpd',
          versao: '2026-09',
          aceitoEm: new Date('2026-07-22T11:00:00.000Z'),
          metadados: {
            pacienteId: 'paciente-1',
            protocolo: 'LGPD-123',
            status: 'em_tratamento',
            responsavelId: 'usuario-admin-1',
            detalhes: 'Validando cadastro.'
          }
        }
      ]),
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>) => ({ id: 'tratativa-2', ...dados }))
    },
    configuracoes: {
      itens: configuracoes,
      find: jest.fn(async ({ where }: { where: { tenantId: string; chave?: string } }) =>
        configuracoes.filter((item) => item.tenantId === where.tenantId && (!where.chave || item.chave === where.chave))
      ),
      findOne: jest.fn(async ({ where }: { where: { tenantId: string; chave: string } }) =>
        configuracoes.find((item) => item.tenantId === where.tenantId && item.chave === where.chave) ?? null
      ),
      create: jest.fn((dados: Record<string, unknown>) => dados),
      save: jest.fn(async (dados: Record<string, unknown>): Promise<Record<string, unknown>> => {
        const existente = configuracoes.find((item) => item.id === dados.id);
        if (existente) {
          Object.assign(existente, dados);
          return existente;
        }
        const salvo: Record<string, unknown> = {
          id: `config-${repositorios.configuracoes.itens.length + 1}`,
          criadoEm: new Date('2026-07-22T10:00:00.000Z'),
          ...dados
        };
        configuracoes.push(salvo as never);
        return salvo;
      })
    }
  };
  const gerenciador = {
    // R4-709-10/13: SQL explícito dos escritores do Google aplicado à consulta "no banco"; o resto conta zero.
    query: jest.fn(async (sql?: string, parametros: unknown[] = []) => {
      const linha = consultas.find((consulta) => consulta.id === parametros[0]) as Record<string, unknown> | undefined;
      if (typeof sql === 'string' && sql.includes('google_escrita_seq = google_escrita_seq + 1')) {
        if (!linha) return [];
        linha.googleEscritaSeq = String(Number(linha.googleEscritaSeq ?? '0') + 1);
        return [{ seq: linha.googleEscritaSeq }];
      }
      if (typeof sql === 'string' && sql.includes('SET google_destinos')) {
        if (linha) linha.googleDestinos = [...((linha.googleDestinos as string[]) ?? []), parametros[2]];
        return [[{ visto: '1' }], 1];
      }
      if (sql === SQL_OBSERVAR_EVENTO_GOOGLE) return [[], 0];
      if (typeof sql === 'string' && sql.includes('SET google_calendar_id')) {
        // Campos explícitos em vez de Object.assign com os parâmetros do SQL (Semgrep insecure-object-assign).
        if (linha) {
          linha.googleCalendarId = parametros[2];
          linha.googleEventId = parametros[3];
          linha.googleEventHtmlLink = parametros[4] ?? undefined;
        }
        return [];
      }
      if (typeof sql === 'string' && sql.includes('SET google_resumo')) {
        const resumo = JSON.parse(parametros[2] as string);
        const espelho = { googleCalendar: resumo };
        if (linha) {
          linha.googleResumo = resumo;
          linha.googleResumoSeq = parametros[3];
          linha.notificacoes = { ...((linha.notificacoes as object) ?? {}), ...espelho };
          linha.payload = { ...((linha.payload as object) ?? {}), ...espelho };
        }
        return [];
      }
      return [{ total: '0' }];
    }),
    getRepository: jest.fn((entidade: { name: string }) => {
      if (entidade === OutboxEventoOrm) return repositorios.outbox;
      if (entidade === MensagemNotificacaoOrm) return repositorios.mensagens;
      if (entidade === CanalNotificacaoOrm) return repositorios.canais;
      if (entidade === AgendaConsultaOrm) return repositorios.consultas;
      if (entidade === PacienteOrm) return repositorios.paciente;
      if (entidade === SincronizacaoMobileOrm) return repositorios.mobile;
      if (entidade === UserActionLogOrm) return repositorios.auditoria;
      if (entidade === ConsentimentoLgpdOrm) return repositorios.consentimentos;
      if (entidade === TenantConfiguracaoOrm) return repositorios.configuracoes;
      if (entidade === ArquivoMidiaOrm) return repositorios.arquivos;
      throw new Error(`Repositorio nao mapeado: ${entidade.name}`);
    })
  };
  const executorTenant = {
    executar: jest.fn((_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) =>
      operacao(gerenciador)
    )
  };

  const comunicacoes = {
    publicarEventoNotificacao: jest.fn(async () => undefined),
    retomarEventoNotificacao: jest.fn(async () => undefined)
  };
  const googleCalendar = {
    criarEvento: jest.fn(async () => ({
      sincronizado: true,
      calendarId: 'primary',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event',
      criadoAgora: true
    })),
    atualizarEvento: jest.fn(async () => ({
      sincronizado: true,
      calendarId: 'primary',
      eventId: 'google-event-1',
      htmlLink: 'https://calendar.google/event'
    })),
    cancelarEvento: jest.fn(async () => ({ sincronizado: true, calendarId: 'primary', eventId: 'google-event-1' })),
    cancelarEventoDaConsultaSemVinculo: jest.fn(async (..._args: unknown[]): Promise<Record<string, unknown>> => ({
      sincronizado: false, motivo: 'evento_google_ausente', conferidoNoGoogle: true
    }))
  };
  const servicoConexaoGoogle = {
    obterConexaoAtiva: jest.fn(async () => undefined)
  };
  const servicoSaude = {
    verificarDetalhado: jest.fn(async () =>
      opcoes.health ?? {
        status: 'degradado',
        checks: {
          backend: { status: 'ok' },
          banco: { status: 'ok' },
          redis: { status: 'degradado', mensagem: 'Redis nao configurado.' },
          email: { status: 'ok' },
          whatsapp: { status: 'ok' },
          googleCalendar: { status: 'degradado', mensagem: 'Google Calendar incompleto.' }
        }
      }
    )
  };

  return {
    servico: new ServicoOperacoes(
      executorTenant as never,
      comunicacoes as never,
      googleCalendar as never,
      servicoConexaoGoogle as never,
      servicoSaude as never
    ),
    repositorios,
    comunicacoes,
    googleCalendar,
    servicoConexaoGoogle,
    servicoSaude,
    paciente,
    consultas,
    gerenciador
  };
}

const TENANT_DA_NEGATIVA = '11111111-1111-4111-8111-111111111111';
const USUARIO_DA_NEGATIVA = '22222222-2222-4222-8222-222222222222';
const ROTA_DA_NEGATIVA = '/pacientes/:id/prontuario';
const AGORA_NEGATIVA = Date.parse('2026-09-04T10:00:00.000Z');

/** UUID deterministico e distinto por indice, para gerar negativas que a janela nao colapsa. */
function uuidDoIndice(indice: number): string {
  return `00000000-0000-4000-8000-${String(indice).padStart(12, '0')}`;
}

function criarContextoDeNegativa(indice: number) {
  class ControladorProntuario {}
  function abrir() {}

  const requisicao = {
    method: 'GET',
    baseUrl: '',
    headers: {},
    route: { path: ROTA_DA_NEGATIVA },
    params: { id: uuidDoIndice(indice) },
    requestId: 'req-1',
    usuarioAutenticado: {
      tenantId: TENANT_DA_NEGATIVA,
      usuarioId: USUARIO_DA_NEGATIVA,
      papel: 'Collaborator',
      emailHash: 'hash',
      permissoes: []
    }
  };

  return {
    getHandler: () => abrir,
    getClass: () => ControladorProntuario,
    switchToHttp: () => ({ getRequest: () => requisicao })
  } as never;
}

/** Sobe o contador de negativas pelo caminho real das guardas, com alvos distintos. */
function observarNegativas(quantidade: number): void {
  const auditoria = { registrar: jest.fn(async () => undefined) };
  for (let indice = 0; indice < quantidade; indice += 1) {
    registrarAutorizacaoNegada(
      auditoria as never,
      criarContextoDeNegativa(indice),
      { tipo: 'papel', exigido: ['SuperAdmin'] },
      AGORA_NEGATIVA
    );
  }
}

/** Sobe o contador de falhas pelo caminho real: `registrar` engole o erro e conta. */
async function falharGravacaoDaTrilha(quantidade: number, servicoAuditoria?: ServicoAuditoria): Promise<void> {
  const auditoria =
    servicoAuditoria ??
    new ServicoAuditoria({
      executar: async () => {
        throw new Error('banco indisponivel');
      }
    } as never);

  for (let indice = 0; indice < quantidade; indice += 1) {
    await auditoria.registrar({ tenantId: 'tenant-1', acao: 'teste.falha.gravacao' });
  }
}

/** Fixa o uptime do processo para que os limiares de taxa sejam deterministicos. */
function fixarUptime(servico: unknown, segundos: number): void {
  jest.spyOn(servico as { obterUptimeSegundos(): number }, 'obterUptimeSegundos').mockReturnValue(segundos);
}

const ID_ALERTA_FALHA_TRILHA = 'servico.auditoria.falha_gravacao';
const ID_ALERTA_NEGATIVAS = 'servico.autorizacao.negativas_volume';

function alertaPorId(resultado: ResultadoAlertasOperacionais, id: string): AlertaOperacional | undefined {
  return resultado.itens.find((item) => item.id === id);
}

describe('ServicoOperacoes', () => {
  beforeEach(() => {
    // Contadores de processo: sem o reset, um caso passaria a depender da ordem
    // de execucao do anterior. Ver `servico-auditoria.ts` e `auditoria-autorizacao.ts`.
    zerarTotalFalhasAuditoriaParaTeste();
    zerarTotalNegativasAutorizacaoParaTeste();
    reiniciarJanelaAutorizacaoNegada();
  });

  it('deve consolidar alertas operacionais por severidade sem expor payload sensivel', async () => {
    const { servico, servicoSaude } = criarServico({
      health: {
        status: 'falha',
        checks: {
          backend: { status: 'ok' },
          banco: { status: 'falha', mensagem: 'database unavailable password=secret' },
          redis: { status: 'degradado', mensagem: 'Redis indisponível.' },
          email: { status: 'ok' },
          whatsapp: { status: 'degradado', mensagem: 'Token Meta expirado.' },
          googleCalendar: { status: 'ok' }
        }
      }
    });

    await expect(servico.listarAlertasOperacionais('tenant-1')).resolves.toEqual(
      expect.objectContaining({
        status: 'critico',
        resumo: { total: 5, criticos: 2, atencao: 3, informativos: 0 },
        itens: expect.arrayContaining([
          expect.objectContaining({
            id: 'servico.banco.falha',
            origem: 'servico',
            severidade: 'critico',
            titulo: 'Banco indisponível',
            acaoSugerida: expect.stringContaining('/health/detalhado')
          }),
          expect.objectContaining({
            id: 'fila.outbox.pendente.atrasado',
            origem: 'fila',
            severidade: 'critico',
            metrica: 'outbox_pendente_atrasado',
            valor: 4
          }),
          expect.objectContaining({
            id: 'integracao.whatsapp.degradada',
            origem: 'integracao',
            severidade: 'atencao'
          }),
          expect.objectContaining({
            id: 'integracao.redis.degradada',
            origem: 'integracao',
            severidade: 'atencao'
          }),
          expect.objectContaining({
            id: 'integracao.comunicacoes.falhas',
            origem: 'integracao',
            severidade: 'atencao',
            valor: 4
          })
        ])
      })
    );
    expect(servicoSaude.verificarDetalhado).toHaveBeenCalledTimes(1);
    await expect(servico.listarAlertasOperacionais('tenant-1')).resolves.not.toEqual(
      expect.objectContaining({
        itens: expect.arrayContaining([expect.objectContaining({ mensagem: expect.stringContaining('password=secret') })])
      })
    );
  });

  it('deve retornar status ok quando health e filas estiverem saudaveis', async () => {
    const { servico, repositorios } = criarServico({
      health: {
        status: 'ok',
        checks: {
          backend: { status: 'ok' },
          banco: { status: 'ok' },
          redis: { status: 'ok' },
          email: { status: 'ok' },
          whatsapp: { status: 'ok' },
          googleCalendar: { status: 'ok' }
        }
      }
    });
    repositorios.outbox.count.mockResolvedValue(0);
    repositorios.mensagens.find.mockResolvedValue([]);
    repositorios.outbox.find.mockResolvedValue([]);
    repositorios.consultas.find.mockResolvedValue([]);

    await expect(servico.listarAlertasOperacionais('tenant-1')).resolves.toEqual(
      expect.objectContaining({
        status: 'ok',
        resumo: { total: 0, criticos: 0, atencao: 0, informativos: 0 },
        itens: []
      })
    );
  });

  it('avisa quando o anexo de uma ficha eliminada continua no armazenamento, só com a contagem', async () => {
    const { servico, gerenciador } = criarServico();
    const original = gerenciador.query.getMockImplementation()!;
    gerenciador.query.mockImplementation(async (sql?: string, parametros: unknown[] = []) =>
      sql?.includes('arquivos_midia') || sql?.includes('anexos_conferidos_em') ? [parametros[0] === 'tenant-1' ? { total: '3', fichas: '1' } : { total: '0', fichas: '0' }] : original(sql, parametros));

    const alerta = alertaPorId(await servico.listarAlertasOperacionais('tenant-1'), 'fila.anexos_ficha_eliminada.atrasado');

    expect(alerta).toMatchObject({ origem: 'fila', severidade: 'atencao', metrica: 'anexos_ficha_eliminada_atrasados', valor: 4 });
    // R4-781-05: com a rotina desligada, o aviso não promete uma nova tentativa.
    expect(alerta!.acaoSugerida).toContain('desligada neste ambiente');
  });

  it('deve consolidar resumo operacional por tenant', async () => {
    const { servico } = criarServico();

    await expect(servico.obterResumo('tenant-1')).resolves.toEqual({
      outbox: { pendente: 2, processando: 1, processado: 10, falhou: 3 },
      mobile: { sincronizado: 8, erro: 1 }
    });
  });

  it('deve recolocar evento falho de outbox como pendente', async () => {
    const { servico, repositorios } = criarServico();

    const evento = await servico.reprocessarOutbox('tenant-1', 'evento-1');

    expect(evento).toMatchObject({ id: 'evento-1', status: 'pendente' });
    expect(repositorios.outbox.save).toHaveBeenCalledWith(expect.objectContaining({
      id: 'evento-1', status: 'pendente', erro: undefined, processadoEm: undefined
    }));
  });

  describe('conferência de cópia de anexo (R4-742-08/09)', () => {
    const CHAVE = 'confirmados/tenant-1/paciente-sintetico/documento/anexo-sintetico/tentativa';
    const eventoDeCopia = () => ({
      id: 'evento-1', tenantId: 'tenant-1', tipo: 'midia.copia.conferir', status: 'falhou', tentativas: 2, erro: 'exclusao_nao_confirmada',
      payload: { arquivoId: 'anexo-sintetico', bucket: 'bucket-sintetico', chaveObjeto: CHAVE }, reivindicadoEm: new Date(), criadoEm: new Date()
    });

    it('listas e reprocesso devolvem só os campos operacionais, sem payload, bucket ou chave', async () => {
      const { servico, repositorios } = criarServico();
      repositorios.outbox.find.mockResolvedValue([eventoDeCopia()]);
      repositorios.outbox.findAndCount.mockResolvedValue([[eventoDeCopia()], 1]);
      repositorios.outbox.findOne.mockResolvedValue(eventoDeCopia());
      const itens = [
        ...(await servico.listarFalhasOutbox('tenant-1')),
        ...(await servico.listarFalhasOutboxPaginado('tenant-1')).itens,
        await servico.reprocessarOutbox('tenant-1', 'evento-1')
      ];
      expect(itens).toHaveLength(3);
      for (const item of itens) {
        expect(Object.keys(item).sort()).toEqual(['criadoEm', 'erro', 'id', 'mensagemId', 'processadoEm', 'status', 'tentativas', 'tipo']);
        expect(JSON.stringify(item)).not.toMatch(/sintetico|confirmados/);
      }
    });

    it('conferência aguardando o prazo não vira alerta de outbox parado', async () => {
      const { servico, repositorios } = criarServico();
      await servico.listarAlertasOperacionais('tenant-1');
      expect(repositorios.outbox.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ status: 'processando', tipo: Not(In(['midia.copia.conferir', 'midia.copia.ficha_eliminada'])) })
      });
    });

    it('R4-781-05: a cópia que só espera a rotina desligada não vira alerta de fila parada', async () => {
      const { servico, repositorios } = criarServico();
      await servico.listarAlertasOperacionais('tenant-1');
      expect(repositorios.outbox.count).toHaveBeenCalledWith({
        where: expect.objectContaining({ status: 'pendente', tipo: Not('midia.copia.ficha_eliminada'), criadoEm: expect.anything() })
      });
    });

    it('R4-781-09: passadas 24 horas e a folga da repetição, a cópia ainda em processamento vira alerta', async () => {
      const { servico, repositorios } = criarServico();
      const antes = Date.now();
      const ehCopias = (tipo: unknown) => JSON.stringify(tipo) === JSON.stringify(In(['midia.copia.conferir', 'midia.copia.ficha_eliminada']));
      repositorios.outbox.count.mockImplementation(async ({ where }: { where: { tipo?: unknown } }) => (ehCopias(where.tipo) ? 2 : 0));
      const { itens } = await servico.listarAlertasOperacionais('tenant-1') as unknown as { itens: Array<{ id: string; valor?: number }> };
      const chamadas = (repositorios.outbox.count.mock.calls as unknown as Array<[{ where: { tipo?: unknown; criadoEm: { value: Date } } }]>).map(([opcoes]) => opcoes.where);
      const chamada = chamadas.find(({ tipo }) => ehCopias(tipo))!;
      expect(chamada).toMatchObject({ tenantId: 'tenant-1', status: In(['pendente', 'processando']) });
      const corte = chamada.criadoEm.value.getTime();
      expect(antes - corte).toBeGreaterThan(25.9 * 3_600_000);
      expect(antes - corte).toBeLessThanOrEqual(26 * 3_600_000);
      expect(itens.find(({ id }) => id === 'fila.copias_anexo.atrasada')).toMatchObject({ valor: 2 });
    });

    it('a lista preserva o id da mensagem dos demais eventos', async () => {
      const { servico } = criarServico();
      const [item] = await servico.listarFalhasOutbox('tenant-1');
      expect(item).toMatchObject({ id: 'evento-1', mensagemId: expect.any(String) });
    });

    it.each([['outbox', 'midia.copia.conferir'], ['central', 'midia.copia.conferir'], ['outbox', 'midia.copia.ficha_eliminada']])('reprocessar pela %s (%s) devolve à conferência e nunca a pendente, que liberaria a publicação', async (origem, tipo) => {
      const { servico, repositorios } = criarServico();
      repositorios.outbox.findOne.mockResolvedValue({ ...eventoDeCopia(), tipo });
      if (origem === 'outbox') await servico.reprocessarOutbox('tenant-1', 'evento-1');
      else await servico.reprocessarFalhaComunicacao('tenant-1', 'outbox:evento-1');
      expect(repositorios.outbox.save).toHaveBeenCalledWith(expect.objectContaining({ id: 'evento-1', status: 'processando', reivindicadoEm: null }));
    });
  });

  it('deve rejeitar reprocessamento de evento inexistente', async () => {
    const { servico } = criarServico();

    await expect(servico.reprocessarOutbox('tenant-1', 'evento-x')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('deve listar auditoria operacional filtrada por tenant', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.listarAuditoria('tenant-1', {
        acao: 'pacientes.listar_dados_sensiveis',
        recursoTipo: 'paciente',
        usuarioId: 'usuario-1',
        inicio: '2026-01-01T00:00:00.000Z',
        limite: 500
      })
    ).resolves.toEqual([{ id: 'log-1', acao: 'pacientes.listar_dados_sensiveis', metadados: {} }]);

    expect(repositorios.auditoria.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          tenantId: 'tenant-1',
          acao: 'pacientes.listar_dados_sensiveis',
          recursoTipo: 'paciente',
          usuarioId: 'usuario-1'
        }),
        order: { criadoEm: 'DESC' },
        take: 100
      })
    );
  });

  it('deve listar auditoria operacional paginada', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.listarAuditoriaPaginada('tenant-1', {
        acao: 'pacientes.criar',
        pagina: 2,
        limite: 10
      })
    ).resolves.toEqual({
      itens: [{ id: 'log-1', acao: 'pacientes.listar_dados_sensiveis', metadados: {} }],
      total: 1,
      pagina: 2,
      limite: 10
    });

    expect(repositorios.auditoria.findAndCount).toHaveBeenCalledWith(
      expect.objectContaining({
        order: { criadoEm: 'DESC' },
        take: 10,
        skip: 10
      })
    );
  });

  it('deve exportar falhas de outbox em CSV sem payload bruto', async () => {
    const { servico } = criarServico();

    await expect(servico.exportarFalhasOutboxCsv('tenant-1')).resolves.toContain('criadoEm,tipo,status,tentativas,erro,mensagemId');
  });

  it('deve consolidar central de falhas de comunicacao por origem e canal', async () => {
    const { servico } = criarServico();

    await expect(servico.listarFalhasComunicacao('tenant-1', { pagina: 1, limite: 10 })).resolves.toEqual({
      itens: [
        expect.objectContaining({
          id: 'google_calendar:consulta-google-1',
          origem: 'google_calendar',
          canal: 'google_calendar',
          referenciaId: 'consulta-google-1',
          erro: 'Refresh token revogado'
        }),
        expect.objectContaining({
          id: 'mensagem:mensagem-whatsapp-1',
          origem: 'mensagem',
          canal: 'whatsapp',
          referenciaId: 'mensagem-whatsapp-1',
          erro: 'Token Meta expirado'
        }),
        expect.objectContaining({
          id: 'mensagem:mensagem-email-1',
          origem: 'mensagem',
          canal: 'email',
          referenciaId: 'mensagem-email-1',
          erro: 'SMTP indisponivel'
        }),
        expect.objectContaining({
          id: 'outbox:evento-1',
          origem: 'outbox',
          canal: 'outbox',
          referenciaId: 'evento-1',
          erro: 'Redis indisponível'
        })
      ],
      total: 4,
      pagina: 1,
      limite: 10,
      resumo: {
        total: 4,
        email: 1,
        whatsapp: 1,
        googleCalendar: 1,
        outbox: 1,
        outras: 0,
        reprocessaveis: 4
      }
    });
  });

  it('deve reprocessar mensagem falha pela central de comunicacao', async () => {
    const { servico, repositorios, comunicacoes, gerenciador } = criarServico();

    await servico.reprocessarFalhaComunicacao('tenant-1', 'mensagem:mensagem-email-1');

    expect(repositorios.mensagens.save).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'mensagem-email-1', status: 'pendente', erro: undefined, enviadoEm: undefined })
    );
    // R4-691-33: reprocessamento explícito retoma o job retido; a publicação automática não.
    // R4-691-49: a marca de reenvio explícito é gravada na mesma transação que já segura a linha.
    expect(comunicacoes.retomarEventoNotificacao).toHaveBeenCalledWith('tenant-1', 'mensagem-email-1', gerenciador);
    expect(comunicacoes.publicarEventoNotificacao).not.toHaveBeenCalled();
  });

  it('deve reprocessar falha de Google Calendar pela central de comunicacao', async () => {
    const { servico, repositorios, googleCalendar, servicoConexaoGoogle } = criarServico();
    const credenciais = { clientId: 'c', clientSecret: 's', refreshToken: 'r', calendarId: 'calendario-profissional' };
    servicoConexaoGoogle.obterConexaoAtiva = jest.fn(async () => credenciais) as never;

    await servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');

    expect(servicoConexaoGoogle.obterConexaoAtiva).toHaveBeenCalledWith('tenant-1', 'profissional-1');
    expect(googleCalendar.criarEvento).toHaveBeenCalledWith(
      expect.objectContaining({
        resumo: 'Consulta - Ana Paula',
        inicioEm: new Date('2026-07-23T12:00:00.000Z'),
        fimEm: new Date('2026-07-23T13:00:00.000Z'),
        timezone: 'America/Sao_Paulo',
        credenciais
      })
    );
    // R4-709-10: vínculo e resumo por SQL explícito, nunca pelo save do ORM.
    expect(repositorios.consultas.save).not.toHaveBeenCalled();
    expect(await repositorios.consultas.findOne({ where: { id: 'consulta-google-1', tenantId: 'tenant-1' } })).toEqual(
      expect.objectContaining({
        googleCalendarId: 'primary',
        googleEventId: 'google-event-1',
        googleEventHtmlLink: 'https://calendar.google/event',
        googleResumo: expect.objectContaining({ sincronizado: true }),
        googleResumoSeq: '1'
      })
    );
  });

  describe('R4-691-04: reprocessar Google pela central respeita o ciclo de vida da ficha', () => {
    function semEfeitosGoogle(montado: ReturnType<typeof criarServico>) {
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      expect(montado.repositorios.consultas.save).not.toHaveBeenCalled();
    }

    it('DELETION_PENDING responde 409 e DELETED responde o 404 da central, sem chamar o Google nem gravar', async () => {
      const pendente = criarServico();
      pendente.paciente.statusCicloVida = 'DELETION_PENDING';
      await expect(
        pendente.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1')
      ).rejects.toThrow(new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA));
      semEfeitosGoogle(pendente);

      const eliminada = criarServico();
      eliminada.paciente.statusCicloVida = 'DELETED';
      await expect(
        eliminada.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1')
      ).rejects.toThrow(new NotFoundException('Falha de Google Calendar não encontrada.'));
      semEfeitosGoogle(eliminada);
    });

    it('eliminação antes da chamada externa: o Google não é chamado', async () => {
      const montado = criarServico();
      montado.servicoConexaoGoogle.obterConexaoAtiva = jest.fn(async () => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return undefined;
      }) as never;
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      semEfeitosGoogle(montado);
    });

    it('R4-691-10: DELETION_PENDING durante a chamada: não grava e não remove o evento (outra tentativa pode adotá-lo)', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true, destinoComEvento: 'agenda-vista' } as never;
      });
      await expect(
        montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1')
      ).resolves.toEqual(expect.objectContaining({ referenciaId: 'consulta-google-1' }));
      // R4-779-11: o resultado é descartado, mas a agenda em que o evento foi visto ativo fica registrada.
      expect(montado.gerenciador.query).toHaveBeenCalledWith(SQL_OBSERVAR_EVENTO_GOOGLE, ['consulta-google-1', 'tenant-1', 'agenda-vista']);
      expect(montado.repositorios.consultas.save).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
    });

    it('R4-691-10/11: eliminação confirmada durante a chamada: remove sem aviso o evento recém-criado e responde 404', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
        montado.paciente.statusCicloVida = 'DELETED';
        return { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', htmlLink: 'https://calendar.google/event', criadoAgora: true };
      });
      await expect(
        montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1')
      ).rejects.toThrow(new NotFoundException('Falha de Google Calendar não encontrada.'));
      expect(montado.repositorios.consultas.save).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledWith(
        expect.objectContaining({ calendarId: 'primary', eventId: 'google-event-1', notificarConvidados: false })
      );
    });

    it('R4-691-11: ficha DELETED depois da trava e antes do Google responde 404 sem chamar o Google', async () => {
      const montado = criarServico();
      montado.servicoConexaoGoogle.obterConexaoAtiva = jest.fn(async () => {
        montado.paciente.statusCicloVida = 'DELETED';
        return undefined;
      }) as never;
      await expect(
        montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1')
      ).rejects.toThrow(new NotFoundException('Falha de Google Calendar não encontrada.'));
      semEfeitosGoogle(montado);
    });
  });

  describe('R4-691-44: reprocessar Google pela central confere a ficha depois do token OAuth', () => {
    type Montado = ReturnType<typeof criarServico>;
    const comIds = (montado: Montado): void => {
      Object.assign(montado.consultas[0], { googleCalendarId: 'primary', googleEventId: 'google-event-1' });
    };

    it.each([
      ['criarEvento', (_montado: Montado): void => undefined],
      ['atualizarEvento', comIds]
    ] as const)('%s: ficha em eliminação durante o OAuth não chega ao Google; controle ativo confirma', async (chamada, preparar) => {
      for (const [duranteOAuth, esperado] of [['DELETION_PENDING', false], ['DELETED', false], [undefined, true]] as const) {
        const montado = criarServico();
        preparar(montado);
        let confirmou: boolean | undefined;
        montado.googleCalendar[chamada].mockImplementationOnce((async (entrada: { confirmarNoEnvio?: () => Promise<boolean> }) => {
          if (duranteOAuth) montado.paciente.statusCicloVida = duranteOAuth;
          confirmou = entrada.confirmarNoEnvio ? await entrada.confirmarNoEnvio() : undefined;
          return confirmou === false
            ? { sincronizado: false, motivo: 'ficha_indisponivel' }
            : { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1' };
        }) as never);
        await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
        expect(confirmou).toBe(esperado);
      }
    });

    it.each([
      ['DELETION_PENDING', 'abortar'],
      ['DELETED', 'abortar'],
      [undefined, 'notificar']
    ] as const)('cancelamento: ficha %s durante o OAuth decide %s antes do DELETE', async (duranteOAuth, esperado) => {
      const montado = criarServico();
      comIds(montado);
      montado.consultas[0].status = 'cancelada';
      let decisao: string | undefined;
      montado.googleCalendar.cancelarEvento.mockImplementationOnce((async (entrada: { decidirAvisoNoEnvio?: () => Promise<string> }) => {
        if (duranteOAuth) montado.paciente.statusCicloVida = duranteOAuth;
        decisao = await entrada.decidirAvisoNoEnvio?.();
        return decisao === 'abortar' ? { sincronizado: false, motivo: 'ficha_indisponivel' } : { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1' };
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
      expect(decisao).toBe(esperado);
    });
  });

  describe('R4-691-07/08: reprocessar Google pela central sem efeito indevido', () => {
    it('R4-691-07: evento recuperado por 409 não é compensado quando a ficha bloqueia durante a chamada', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce(async () => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        return { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', htmlLink: 'https://calendar.google/event' } as never;
      });
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
    });

    it('R4-709-29: evento já cancelado no Google (409 + GET) fica visível, sem vínculo e não reprocessável, com orientação fixa', async () => {
      const montado = criarServico();
      montado.consultas[0].status = 'concluida';
      montado.googleCalendar.criarEvento.mockImplementation((async () => ({ sincronizado: false, motivo: 'evento_google_cancelado' })) as never);
      const falha = await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect((montado.consultas[0] as { googleEventId?: string }).googleEventId).toBeFalsy();
      expect(falha).toEqual(expect.objectContaining({ tipo: 'evento_google_cancelado', reprocessavel: false, erro: ERRO_EVENTO_GOOGLE_CANCELADO }));
      const lista = await montado.servico.listarFalhasComunicacao('tenant-1', { pagina: 1, limite: 10 });
      expect(lista.itens.find((item) => item.id === 'google_calendar:consulta-google-1')).toEqual(
        expect.objectContaining({ reprocessavel: false, erro: ERRO_EVENTO_GOOGLE_CANCELADO })
      );
    });

    it('R4-709-33: reprocessar direto a falha de evento excluído no Google não recria o evento', async () => {
      const montado = criarServico();
      Object.assign(montado.consultas[0], {
        googleCalendarId: null,
        googleEventId: null,
        googleResumo: { sincronizado: false, motivo: 'evento_google_cancelado' },
        googleResumoSeq: '3',
        googleEscritaSeq: '3'
      });
      const falha = await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      expect((montado.consultas[0] as { googleEventId?: string | null }).googleEventId).toBeFalsy();
      expect(montado.consultas[0]).toEqual(
        expect.objectContaining({ googleResumo: { sincronizado: false, motivo: 'evento_google_cancelado' }, googleResumoSeq: '3' })
      );
      expect(falha).toEqual(expect.objectContaining({ reprocessavel: false, erro: ERRO_EVENTO_GOOGLE_CANCELADO }));
    });

    it('R4-709-38: o POST da central decide sob lock depois do OAuth; exclusão gravada por outra tentativa o supera', async () => {
      const montado = criarServico();
      const decisoes: string[] = [];
      montado.googleCalendar.criarEvento.mockImplementationOnce((async (entrada: { confirmarVigencia?: (destino?: string) => Promise<string> }) => {
        decisoes.push(String(await entrada.confirmarVigencia?.('marca-da-agenda')));
        // Outra tentativa confirma a exclusão no Google enquanto a central espera o OAuth.
        Object.assign(montado.consultas[0], {
          googleResumo: { sincronizado: false, motivo: 'evento_google_cancelado' },
          googleResumoSeq: '7',
          googleEscritaSeq: '7'
        });
        const decisao = String(await entrada.confirmarVigencia?.('marca-de-outra'));
        decisoes.push(decisao);
        return decisao === 'vigente'
          ? { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', criadoAgora: true }
          : { sincronizado: false, motivo: 'remarcacao_superada' };
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(decisoes).toEqual(['vigente', 'superada']);
      // R4-779-04: só a decisão que autoriza o envio grava o destino.
      expect(montado.consultas[0]).toEqual(expect.objectContaining({ googleDestinos: ['marca-da-agenda'] }));
      expect((montado.consultas[0] as { googleEventId?: string | null }).googleEventId).toBeFalsy();
      expect(montado.consultas[0]).toEqual(
        expect.objectContaining({ googleResumo: { sincronizado: false, motivo: 'evento_google_cancelado' }, googleResumoSeq: '7' })
      );
    });

    it('R4-709-42: cancelamento durante o POST da central (já enviado) cancela no Google o evento vinculado', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce((async () => {
        // O cancelamento local acontece com o POST em voo (sem evento vinculado para cancelar).
        montado.consultas[0].status = 'cancelada';
        return { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', criadoAgora: true };
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledTimes(1);
      expect(montado.googleCalendar.cancelarEvento).toHaveBeenCalledWith(expect.objectContaining({ calendarId: 'primary', eventId: 'google-event-1' }));
      expect(montado.consultas[0]).toEqual(expect.objectContaining({ googleEventId: 'google-event-1' }));
    });

    it('R4-709-42: controle — sem cancelamento, a central não cancela o evento criado', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce((async () => (
        { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', criadoAgora: true }
      )) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
    });

    it('R4-709-49: resposta do POST da central perdida com a consulta cancelada no meio deixa pendência visível', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce((async () => {
        montado.consultas[0].status = 'cancelada';
        return { sincronizado: false, motivo: 'falha_google_calendar', erro: 'rede', envioIncerto: true };
      }) as never);
      const falha = await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect((montado.consultas[0] as Record<string, unknown>).googleResumo).toEqual({ sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: expect.any(String), envioIncertoDesde: expect.any(String) });
      expect(falha).toEqual(expect.objectContaining({ id: 'google_calendar:consulta-google-1', reprocessavel: true }));
    });

    it('R4-709-49: reprocessar pela central a consulta cancelada com pendência confere e apaga o evento', async () => {
      const montado = criarServico();
      Object.assign(montado.consultas[0], {
        status: 'cancelada',
        googleResumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_INCERTO, envioIncertoEm: '2026-12-16T12:00:00.000Z', envioIncertoDesde: '2026-12-16T09:00:00.000Z' },
        googleResumoSeq: '1',
        googleEscritaSeq: '1'
      });
      const evento = `octaclin-sintetico`;
      montado.googleCalendar.cancelarEventoDaConsultaSemVinculo.mockResolvedValueOnce({ sincronizado: true, calendarId: 'primary', eventId: evento });
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.cancelarEventoDaConsultaSemVinculo).toHaveBeenCalledWith(expect.objectContaining({ consultaId: 'consulta-google-1', envioIncertoDesde: '2026-12-16T09:00:00.000Z' }));
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.consultas[0]).toEqual(expect.objectContaining({ googleEventId: evento, googleResumo: expect.objectContaining({ sincronizado: true }) }));
    });

    it('R4-691-08: consulta cancelada sem evento não cria, não atualiza nem cancela no Google', async () => {
      const montado = criarServico();
      montado.consultas[0].status = 'cancelada';
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.atualizarEvento).not.toHaveBeenCalled();
      expect(montado.googleCalendar.cancelarEvento).not.toHaveBeenCalled();
      expect(montado.consultas[0]).toEqual(
        expect.objectContaining({ googleResumo: { sincronizado: false, motivo: 'evento_google_ausente' }, googleResumoSeq: '1' })
      );
    });
  });

  describe('R4-709: reprocessar Google pela central usa o PATCH condicional e só grava o resultado vigente e mais novo', () => {
    type Montado = ReturnType<typeof criarServico>;
    type EntradaAtualizar = { confirmarVigencia?: () => Promise<string>; confirmarNoEnvio?: () => Promise<boolean> };
    // Resultado de B, de uma escrita alocada depois da central (número maior) e já gravado na coluna própria.
    const resultadoB = { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', htmlLink: 'https://calendar.google/b' };
    const gravarResultadoB = (montado: Montado): void => {
      Object.assign(montado.consultas[0], { googleResumo: resultadoB, googleResumoSeq: '9', googleEscritaSeq: '9' });
    };
    const sucessoA = { sincronizado: true, calendarId: 'primary', eventId: 'google-event-1', htmlLink: 'https://calendar.google/a' };
    const falhaA = { sincronizado: false, motivo: 'falha_google_calendar', erro: 'Falha ao atualizar evento no Google Calendar.' };
    const preparar = (): Montado => {
      const montado = criarServico();
      Object.assign(montado.consultas[0], { googleCalendarId: 'primary', googleEventId: 'google-event-1' });
      return montado;
    };
    const remarcarParaB = (montado: Montado): void => {
      Object.assign(montado.consultas[0], {
        inicioEm: new Date('2026-07-24T15:00:00.000Z'),
        fimEm: new Date('2026-07-24T16:00:00.000Z')
      });
      gravarResultadoB(montado);
    };
    const semEstadoDeCoordenacao = (montado: Montado) => {
      const payload = (montado.consultas[0] as { payload?: Record<string, unknown> }).payload ?? {};
      expect(payload).not.toHaveProperty('escritaGoogle');
    };

    it('remarcação B antes do PATCH da central A: a decisão é "superada" e o resultado de B permanece', async () => {
      const montado = preparar();
      let decisao: string | undefined;
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        remarcarParaB(montado);
        decisao = await entrada.confirmarVigencia?.();
        return { sincronizado: false, motivo: 'remarcacao_superada' };
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
      expect(decisao).toBe('superada');
      expect((montado.consultas[0] as Record<string, unknown>).googleResumo).toEqual(resultadoB);
      semEstadoDeCoordenacao(montado);
    });

    it('controle: conteúdo vigente decide "vigente" e grava o resultado com o número da escrita', async () => {
      const montado = preparar();
      let decisao: string | undefined;
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        decisao = await entrada.confirmarVigencia?.();
        return sucessoA;
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(decisao).toBe('vigente');
      expect(montado.consultas[0]).toEqual(expect.objectContaining({ googleResumo: sucessoA, googleResumoSeq: '1' }));
      semEstadoDeCoordenacao(montado);
    });

    it.each([
      ['sucesso', sucessoA],
      ['falha', falhaA]
    ] as const)('%s tardio da central A depois da remarcação B não sobrescreve o resultado de B', async (_nome, resultadoA) => {
      const montado = preparar();
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        await entrada.confirmarVigencia?.();
        remarcarParaB(montado);
        return resultadoA;
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
      expect((montado.consultas[0] as Record<string, unknown>).googleResumo).toEqual(resultadoB);
      semEstadoDeCoordenacao(montado);
    });

    it('R4-709-07: mesma projeção — falha tardia da central não apaga o sucesso de uma escrita mais nova', async () => {
      const montado = preparar();
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        expect(await entrada.confirmarVigencia?.()).toBe('vigente');
        // Outra escrita do mesmo conteúdo, iniciada depois, já gravou o seu sucesso.
        gravarResultadoB(montado);
        return falhaA;
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
      expect((montado.consultas[0] as Record<string, unknown>).googleResumo).toEqual(resultadoB);
    });

    it('R4-709-12: consulta concluída e vinculada: PATCH vigente (não superada) e resultado gravado', async () => {
      const montado = preparar();
      montado.consultas[0].status = 'concluida';
      let decisao: string | undefined;
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        decisao = await entrada.confirmarVigencia?.();
        return sucessoA;
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(decisao).toBe('vigente');
      expect(montado.googleCalendar.criarEvento).not.toHaveBeenCalled();
      expect(montado.consultas[0]).toEqual(expect.objectContaining({ googleResumo: sucessoA, googleResumoSeq: '1' }));
    });

    it('R4-709-11: criação pela central superada durante o POST adota o evento e o deixa reprocessável', async () => {
      const montado = criarServico();
      montado.googleCalendar.criarEvento.mockImplementationOnce((async () => {
        remarcarParaB(montado);
        Object.assign(montado.consultas[0], { googleResumo: { sincronizado: false, motivo: 'evento_google_ausente' } });
        return sucessoA;
      }) as never);
      const falha = await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1');
      expect(montado.consultas[0]).toEqual(expect.objectContaining({
        googleEventId: 'google-event-1',
        googleResumo: { sincronizado: false, motivo: 'falha_google_calendar', erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO },
        googleResumoSeq: '9'
      }));
      expect(falha).toEqual(expect.objectContaining({ reprocessavel: true, erro: ERRO_EVENTO_GOOGLE_DESATUALIZADO }));
    });

    it('R4-709-10: a listagem lê o resumo da coluna própria, não o JSON legado regravado por outro escritor', async () => {
      const montado = criarServico();
      Object.assign(montado.consultas[0], {
        googleResumo: sucessoA,
        googleResumoSeq: '2',
        notificacoes: { googleCalendar: falhaA }
      });
      const semFalha = await montado.servico.listarFalhasComunicacao('tenant-1', { pagina: 1, limite: 10 });
      expect(semFalha.itens.filter((item) => item.origem === 'google_calendar')).toEqual([]);

      Object.assign(montado.consultas[0], {
        googleResumo: falhaA,
        googleResumoSeq: '3',
        notificacoes: { googleCalendar: sucessoA }
      });
      const comFalha = await montado.servico.listarFalhasComunicacao('tenant-1', { pagina: 1, limite: 10 });
      expect(comFalha.itens.filter((item) => item.origem === 'google_calendar')).toEqual([
        expect.objectContaining({ id: 'google_calendar:consulta-google-1', erro: falhaA.erro, reprocessavel: true })
      ]);
    });

    it('ficha em eliminação na decisão: "ficha_indisponivel"', async () => {
      const montado = preparar();
      let decisao: string | undefined;
      montado.googleCalendar.atualizarEvento.mockImplementationOnce((async (entrada: EntradaAtualizar) => {
        montado.paciente.statusCicloVida = 'DELETION_PENDING';
        decisao = await entrada.confirmarVigencia?.();
        return { sincronizado: false, motivo: 'ficha_indisponivel' };
      }) as never);
      await montado.servico.reprocessarFalhaComunicacao('tenant-1', 'google_calendar:consulta-google-1').catch(() => undefined);
      expect(decisao).toBe('ficha_indisponivel');
      semEstadoDeCoordenacao(montado);
    });
  });

  it('deve listar fila LGPD consolidada por protocolo e status atual', async () => {
    const { servico, repositorios } = criarServico();

    await expect(servico.listarSolicitacoesLgpd('tenant-1', { status: 'em_tratamento' })).resolves.toEqual({
      itens: [
        {
          protocolo: 'LGPD-123',
          pacienteId: 'paciente-1',
          usuarioPacienteId: 'usuario-paciente-1',
          tipo: 'retificacao',
          status: 'em_tratamento',
          detalhes: 'Atualizar telefone cadastrado.',
          abertoEm: new Date('2026-07-22T10:00:00.000Z'),
          atualizadoEm: new Date('2026-07-22T11:00:00.000Z'),
          responsavelId: 'usuario-admin-1',
          ultimaTratativa: 'Validando cadastro.'
        }
      ],
      total: 1,
      pagina: 1,
      limite: 25
    });
    expect(repositorios.consentimentos.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ tenantId: 'tenant-1' }),
        order: { aceitoEm: 'DESC' }
      })
    );
  });

  it('deve registrar tratativa LGPD com responsavel operacional', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.atualizarSolicitacaoLgpd('tenant-1', 'usuario-admin-1', 'LGPD-123', {
        status: 'concluida',
        detalhes: 'Dados corrigidos.'
      })
    ).resolves.toEqual(
      expect.objectContaining({
        protocolo: 'LGPD-123',
        status: 'concluida',
        responsavelId: 'usuario-admin-1'
      })
    );
    expect(repositorios.consentimentos.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        usuarioId: 'usuario-admin-1',
        tipo: 'tratativa_lgpd',
        metadados: expect.objectContaining({
          protocolo: 'LGPD-123',
          status: 'concluida',
          responsavelId: 'usuario-admin-1',
        })
      })
    );
    const salvo = repositorios.consentimentos.save.mock.calls.at(-1)?.[0];
    expect(salvo.metadados).not.toHaveProperty('detalhes');
    expect(Buffer.isBuffer(salvo.detalhesCriptografados)).toBe(true);
  });

  it('deve detalhar protocolo LGPD com linha do tempo operacional', async () => {
    const { servico } = criarServico();

    await expect(servico.obterDetalheSolicitacaoLgpd('tenant-1', 'LGPD-123')).resolves.toEqual({
      protocolo: 'LGPD-123',
      pacienteId: 'paciente-1',
      usuarioPacienteId: 'usuario-paciente-1',
      tipo: 'retificacao',
      status: 'em_tratamento',
      detalhes: 'Atualizar telefone cadastrado.',
      abertoEm: new Date('2026-07-22T10:00:00.000Z'),
      atualizadoEm: new Date('2026-07-22T11:00:00.000Z'),
      responsavelId: 'usuario-admin-1',
      ultimaTratativa: 'Validando cadastro.',
      historico: [
        {
          id: 'consentimento-1',
          tipo: 'solicitacao_lgpd_retificacao',
          status: 'recebida',
          detalhes: 'Atualizar telefone cadastrado.',
          responsavelId: undefined,
          criadoEm: new Date('2026-07-22T10:00:00.000Z')
        },
        {
          id: 'tratativa-1',
          tipo: 'tratativa_lgpd',
          status: 'em_tratamento',
          detalhes: 'Validando cadastro.',
          responsavelId: 'usuario-admin-1',
          criadoEm: new Date('2026-07-22T11:00:00.000Z')
        }
      ]
    });
  });

  it('deve exportar protocolo LGPD em CSV sem metadados brutos', async () => {
    const { servico } = criarServico();

    await expect(servico.exportarSolicitacaoLgpdCsv('tenant-1', 'LGPD-123')).resolves.toContain(
      'protocolo,pacienteId,tipo,status,criadoEm,responsavelId,detalhes'
    );
    await expect(servico.exportarSolicitacaoLgpdCsv('tenant-1', 'LGPD-123')).resolves.toContain('LGPD-123,paciente-1,retificacao,recebida');
    await expect(servico.exportarSolicitacaoLgpdCsv('tenant-1', 'LGPD-123')).resolves.not.toContain('usuarioPacienteId');
  });

  it('deve preparar resposta LGPD ao paciente e registrar evento operacional', async () => {
    const { servico, repositorios } = criarServico();

    await expect(servico.prepararRespostaSolicitacaoLgpd('tenant-1', 'usuario-admin-1', 'LGPD-123')).resolves.toEqual(
      expect.objectContaining({
        protocolo: 'LGPD-123',
        pacienteId: 'paciente-1',
        status: 'em_tratamento',
        assuntoEmail: 'Atualização da solicitação LGPD LGPD-123',
        corpoEmail: expect.stringContaining('Seu pedido LGPD LGPD-123 está em tratamento.'),
        textoWhatsapp: expect.stringContaining('Seu pedido LGPD LGPD-123 está em tratamento.'),
        canaisSugeridos: ['email', 'whatsapp']
      })
    );
    expect(repositorios.consentimentos.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        usuarioId: 'usuario-admin-1',
        tipo: 'resposta_lgpd_preparada',
        metadados: expect.objectContaining({
          protocolo: 'LGPD-123',
          status: 'em_tratamento',
          responsavelId: 'usuario-admin-1',
          assuntoEmail: 'Atualização da solicitação LGPD LGPD-123'
        })
      })
    );
  });

  it('CV-03 P1: a guarda do prontuario cita o CFN e a Lei 13.787, nunca o CFM', async () => {
    const { servico } = criarServico();
    const { politicas } = await servico.obterRetencaoDados('tenant-1');
    const clinicas = politicas.filter((politica) => politica.diasRetencao === 7300);
    expect(clinicas).toHaveLength(4);
    for (const politica of clinicas) expect(politica.baseLegal).toBe('Guarda de prontuário (Resolução CFN 594/2017 e Lei 13.787/2018)');
    expect(JSON.stringify(politicas)).not.toContain('CFM');
  });

  it('deve consolidar politicas de retencao com itens vencidos por tipo de dado', async () => {
    const { servico } = criarServico();

    await expect(servico.obterRetencaoDados('tenant-1')).resolves.toEqual(
      expect.objectContaining({
        versao: '2026-12',
        politicas: expect.arrayContaining([
          expect.objectContaining({
            id: 'auditoria_operacional',
            rotulo: 'Auditoria operacional',
            diasRetencao: 3650,
            acao: 'arquivar_exportar'
          }),
          expect.objectContaining({
            id: 'outbox_processado',
            diasRetencao: 30,
            acao: 'excluir'
          }),
          expect.objectContaining({
            id: 'consentimentos_lgpd',
            diasRetencao: 3650,
            acao: 'preservar'
          }),
          expect.objectContaining({
            id: 'mensagens_notificacao_administrativas',
            diasRetencao: 365,
            acao: 'anonimizar'
          }),
          expect.objectContaining({
            id: 'mensagens_notificacao_clinicas',
            diasRetencao: 7300,
            acao: 'preservar'
          }),
          expect.objectContaining({
            id: 'arquivos_midia_clinicos',
            diasRetencao: 7300,
            acao: 'preservar'
          }),
          expect.objectContaining({
            id: 'arquivos_midia_temporarios',
            diasRetencao: 7,
            acao: 'excluir'
          }),
          expect.objectContaining({
            id: 'arquivos_midia_administrativos',
            diasRetencao: 90,
            acao: 'excluir'
          }),
          expect.objectContaining({
            id: 'registros_analises_factuais',
            entidade: 'registros_analises_factuais',
            diasRetencao: 7300,
            acao: 'preservar'
          })
        ]),
        resumo: expect.objectContaining({
          totalVencidos: 45,
          itens: expect.arrayContaining([
            expect.objectContaining({ politicaId: 'auditoria_operacional', vencidos: 7 }),
            expect.objectContaining({ politicaId: 'outbox_processado', vencidos: 4 }),
            expect.objectContaining({ politicaId: 'outbox_falho', vencidos: 6 }),
            expect.objectContaining({ politicaId: 'sincronizacao_mobile', vencidos: 3 }),
            expect.objectContaining({ politicaId: 'mensagens_notificacao_administrativas', vencidos: 2 }),
            expect.objectContaining({ politicaId: 'mensagens_notificacao_clinicas', vencidos: 2 }),
            expect.objectContaining({ politicaId: 'consentimentos_lgpd', vencidos: 1 }),
            expect.objectContaining({ politicaId: 'arquivos_midia_clinicos', vencidos: 9 }),
            expect.objectContaining({ politicaId: 'arquivos_midia_temporarios', vencidos: 6 }),
            expect.objectContaining({ politicaId: 'arquivos_midia_administrativos', vencidos: 5 }),
            expect.objectContaining({ politicaId: 'registros_analises_factuais', vencidos: 0 })
          ])
        })
      })
    );
  });

  it('deve programar retencao LGPD com protocolo sem apagar dados no ato', async () => {
    const { servico, repositorios } = criarServico();

    const resultado = await servico.programarRetencaoDados('tenant-1', 'usuario-admin-1');

    expect(resultado).toEqual(
      expect.objectContaining({
        protocolo: expect.stringMatching(/^RET-/),
        status: 'programada',
        totalItensVencidos: 45
      })
    );
    expect(repositorios.consentimentos.save).toHaveBeenCalledWith(
      expect.objectContaining({
        tenantId: 'tenant-1',
        usuarioId: 'usuario-admin-1',
        tipo: 'retencao_dados_programada',
        versao: '2026-12',
        metadados: expect.objectContaining({
          origem: 'operacoes',
          acao: 'planejamento_retencao',
          totalItensVencidos: 45,
          politicas: expect.arrayContaining(['auditoria_operacional', 'outbox_processado'])
        })
      })
    );
  });

  it('deve listar solicitacoes comerciais de assinatura pendentes', async () => {
    const { servico, repositorios } = criarServico();

    await expect(servico.listarSolicitacoesAssinatura('tenant-1')).resolves.toEqual({
      itens: [
        {
          tenantId: 'tenant-1',
          acao: 'upgrade',
          status: 'pendente',
          planoAtualId: 'profissional',
          planoAtual: 'Profissional',
          planoDesejado: 'clinica',
          observacao: 'Mais usuários administrativos.',
          solicitadoPorUsuarioId: 'cliente-1',
          solicitadoEm: '2026-07-22T10:00:00.000Z'
        }
      ],
      total: 1,
      pagina: 1,
      limite: 25
    });
    expect(repositorios.configuracoes.find).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', chave: 'assinatura_interesse' },
      order: { criadoEm: 'DESC' },
      take: 25,
      skip: 0
    });
  });

  it('deve aplicar plano manualmente e concluir solicitacao comercial', async () => {
    const { servico, repositorios } = criarServico();

    await expect(
      servico.aplicarPlanoAssinatura('tenant-1', 'admin-1', {
        planoId: 'clinica',
        status: 'ativa',
        renovacaoEm: '2026-09-22T00:00:00.000Z',
        observacao: 'Aprovado manualmente.'
      })
    ).resolves.toEqual(
      expect.objectContaining({
        tenantId: 'tenant-1',
        planoId: 'clinica',
        plano: 'Clinica',
        status: 'ativa',
        origem: 'operacao_manual',
        renovacaoEm: '2026-09-22T00:00:00.000Z',
        atualizadoPorUsuarioId: 'admin-1'
      })
    );

    expect(repositorios.configuracoes.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'plano-1',
        tenantId: 'tenant-1',
        chave: 'plano_saas',
        valor: expect.objectContaining({
          planoId: 'clinica',
          status: 'ativa',
          origem: 'operacao_manual',
          renovacaoEm: '2026-09-22T00:00:00.000Z',
          atualizadoPorUsuarioId: 'admin-1'
        })
      })
    );
    expect(repositorios.configuracoes.save).toHaveBeenCalledWith(
      expect.objectContaining({
        id: 'interesse-1',
        tenantId: 'tenant-1',
        chave: 'assinatura_interesse',
        valor: expect.objectContaining({
          status: 'concluida',
          planoAplicadoId: 'clinica',
          resolvidoPorUsuarioId: 'admin-1',
          observacaoResolucao: 'Aprovado manualmente.'
        })
      })
    );
  });

  /**
   * Alertas de observabilidade da trilha (PR 52, fase 3).
   *
   * Os dois contadores lidos aqui sao de processo e monotonicos desde o boot, e
   * a leitura atinge uma replica so -- ver os comentarios em
   * `servico-auditoria.ts` e `auditoria-autorizacao.ts`. Os casos abaixo provam
   * o limiar, a severidade, o escopo do contador e a ausencia de identificador
   * no payload.
   */
  describe('alertas de observabilidade da trilha', () => {
    // `registrar` engole o erro e emite `warn`; aqui a falha e provocada de
    // proposito, entao o log so poluiria a saida da suite.
    let logDeFalha: jest.SpyInstance;

    beforeAll(() => {
      logDeFalha = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    });

    afterAll(() => {
      logDeFalha.mockRestore();
    });

    const healthSaudavel = {
      status: 'ok',
      checks: {
        backend: { status: 'ok' },
        banco: { status: 'ok' },
        redis: { status: 'ok' },
        email: { status: 'ok' },
        whatsapp: { status: 'ok' },
        googleCalendar: { status: 'ok' }
      }
    };

    function criarServicoIsolado() {
      const contexto = criarServico({ health: healthSaudavel });
      contexto.repositorios.outbox.count.mockResolvedValue(0);
      contexto.repositorios.mensagens.find.mockResolvedValue([]);
      contexto.repositorios.outbox.find.mockResolvedValue([]);
      contexto.repositorios.consultas.find.mockResolvedValue([]);
      fixarUptime(contexto.servico, 3_600);
      return contexto;
    }

    it('nao emite alerta algum com os dois contadores zerados', async () => {
      const { servico } = criarServicoIsolado();

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(resultado.itens).toEqual([]);
      expect(resultado.status).toBe('ok');
    });

    it('emite alerta critico na primeira falha de gravacao da trilha', async () => {
      const { servico } = criarServicoIsolado();
      await falharGravacaoDaTrilha(1);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_FALHA_TRILHA)).toEqual(
        expect.objectContaining({
          severidade: 'critico',
          origem: 'servico',
          metrica: 'auditoria_falha_gravacao_total',
          valor: 1,
          referencia: expect.stringContaining('total:1')
        })
      );
      expect(resultado.status).toBe('critico');
    });

    it('expoe uptime e taxa no payload para a conta poder ser conferida', async () => {
      const { servico } = criarServicoIsolado();
      await falharGravacaoDaTrilha(2);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_FALHA_TRILHA)?.referencia).toBe(
        'total:2;uptimeSegundos:3600;porHora:2;limiarCritico:1'
      );
    });

    /**
     * O caso que impede a regressao de "virou campo de instancia": dois
     * `ServicoAuditoria` distintos, como o container Nest cria ao declarar o
     * provider em varios modulos. Se o contador fosse de instancia, o alerta
     * veria 1 -- a fatia de um deles -- e nao os 2 do processo.
     */
    it('conta falhas de instancias distintas do servico de auditoria', async () => {
      const { servico } = criarServicoIsolado();
      const executorQueFalha = {
        executar: async () => {
          throw new Error('banco indisponivel');
        }
      };
      await falharGravacaoDaTrilha(1, new ServicoAuditoria(executorQueFalha as never));
      await falharGravacaoDaTrilha(1, new ServicoAuditoria(executorQueFalha as never));

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_FALHA_TRILHA)?.valor).toBe(2);
    });

    it('duas instancias do servico de operacoes leem o mesmo contador de processo', async () => {
      const primeiro = criarServicoIsolado();
      const segundo = criarServicoIsolado();
      await falharGravacaoDaTrilha(3);

      const resultadoA = await primeiro.servico.listarAlertasOperacionais('tenant-1');
      const resultadoB = await segundo.servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultadoA, ID_ALERTA_FALHA_TRILHA)?.valor).toBe(3);
      expect(alertaPorId(resultadoB, ID_ALERTA_FALHA_TRILHA)?.valor).toBe(3);
    });

    it('nao emite alerta de negativa no volume de fundo esperado', async () => {
      const { servico } = criarServicoIsolado();
      observarNegativas(10);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toBeUndefined();
      expect(resultado.status).toBe('ok');
    });

    it('emite atencao quando o total de negativas alcanca o limiar', async () => {
      const { servico } = criarServicoIsolado();
      observarNegativas(50);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toEqual(
        expect.objectContaining({
          severidade: 'atencao',
          origem: 'servico',
          metrica: 'autorizacao_negada_total',
          valor: 50
        })
      );
    });

    it('nao emite alerta de negativa uma unidade abaixo do limiar', async () => {
      const { servico } = criarServicoIsolado();
      observarNegativas(49);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toBeUndefined();
    });

    it('escala para critico na magnitude de enumeracao da politica', async () => {
      const { servico } = criarServicoIsolado();
      observarNegativas(500);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toEqual(
        expect.objectContaining({ severidade: 'critico', valor: 500 })
      );
    });

    // A taxa existe para pegar a rajada antes que o total absoluto a alcance.
    it('emite atencao pela taxa por hora antes do total absoluto', async () => {
      const { servico } = criarServicoIsolado();
      fixarUptime(servico, 900);
      observarNegativas(13);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      // 13 negativas em 900 s equivalem a 52/h, acima do limiar de 50/h.
      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toEqual(
        expect.objectContaining({ severidade: 'atencao', valor: 13 })
      );
    });

    // Processo recem-iniciado tem taxa instavel: 13 eventos em 10 s dariam
    // 4.680/h e transformariam o boot em alarme.
    it('ignora a taxa antes do uptime minimo', async () => {
      const { servico } = criarServicoIsolado();
      fixarUptime(servico, 10);
      observarNegativas(13);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');

      expect(alertaPorId(resultado, ID_ALERTA_NEGATIVAS)).toBeUndefined();
    });

    /**
     * Teste negativo sobre o payload. A secao 4.2 da politica de redacao e a
     * regua: so volume, contagem, taxa e vocabulario fechado. O endpoint e por
     * tenant, mas estes dois numeros sao do processo -- gravar qualquer
     * identificador aqui seria atribuir a um tenant o que pode ter vindo de
     * outro, alem de expor reconhecimento de infraestrutura.
     */
    it('nao carrega identificador algum nos alertas novos', async () => {
      const { servico } = criarServicoIsolado();
      await falharGravacaoDaTrilha(1);
      observarNegativas(500);

      const resultado = await servico.listarAlertasOperacionais('tenant-1');
      const novos = resultado.itens.filter(
        (item) => item.id === ID_ALERTA_FALHA_TRILHA || item.id === ID_ALERTA_NEGATIVAS
      );
      const serializado = JSON.stringify(novos);

      expect(novos).toHaveLength(2);
      for (const identificador of [
        'tenant-1',
        TENANT_DA_NEGATIVA,
        USUARIO_DA_NEGATIVA,
        ROTA_DA_NEGATIVA,
        'ControladorProntuario',
        'SuperAdmin',
        uuidDoIndice(1)
      ]) {
        expect(serializado).not.toContain(identificador);
      }

      for (const alerta of novos) {
        expect(Object.keys(alerta).sort()).toEqual(
          ['acaoSugerida', 'id', 'mensagem', 'metrica', 'origem', 'referencia', 'severidade', 'titulo', 'valor'].sort()
        );
      }
    });
  });
});
