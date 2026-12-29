import { Logger } from '@nestjs/common';
import { SQL_TIRAR_DESTINO_GOOGLE } from './escrita-google';
import { AgendaBloqueioExternoOrm } from '../infraestrutura/agenda-bloqueio-externo.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { GoogleCanalWatchOrm } from '../infraestrutura/google-canal-watch.orm';
import { identificadorEventoGoogleDaConsulta, marcaDestinoGoogle, SyncTokenExpiradoError, TokenRevogadoError } from './servico-google-calendar';
import { ServicoSincronizacaoGoogleCalendar } from './servico-sincronizacao-google-calendar';

describe('ServicoSincronizacaoGoogleCalendar', () => {
  /** R4-779-11: o número da sequência lido antes de cada pergunta ao Google. */
  const lerNumero = jest.fn(async (_sql: string, _parametros?: unknown[]): Promise<unknown[]> => [{ numero: '7' }]);
  beforeEach(() => { lerNumero.mockClear(); });
  // Consulta local já vinculada ao evento de teste (R4-691-13: evento sem vínculo não é aplicado).
  const consultaVinculada = { findOne: jest.fn(async () => ({ id: 'consulta-1', googleEventId: 'evt-consulta' })) };
  const tenantIdCanal = '11111111-1111-4111-8111-111111111111';
  const canalWatchId = `octaclin-gcal:${tenantIdCanal}:22222222-2222-4222-8222-222222222222`;

  function construirDependencias() {
    const canalRegistro = {
      canalWatchId: 'canal-1',
      tenantId: 'tenant-1',
      profissionalId: 'prof-1',
      expiraEm: new Date(Date.now() + 1000 * 60 * 60)
    };

    const fonteDados = {
      getRepository: () => ({
        findOne: jest.fn(async () => canalRegistro)
      })
    };

    const conexaoConexaoAtiva = {
      clientId: 'c',
      clientSecret: 's',
      refreshToken: 'r',
      calendarId: 'cal-1'
    };
    const servicoConexao = {
      obterConexaoAtiva: jest.fn(async () => conexaoConexaoAtiva),
      atualizarSyncToken: jest.fn(async () => undefined)
    };

    const googleCalendar = {
      listarEventosAlterados: jest.fn(async (_credenciais?: unknown, _syncToken?: string) => ({
        eventos: [
          { id: 'evt-consulta', status: 'confirmed', octaclinConsultaId: 'consulta-1', inicioEm: new Date('2026-08-01T10:00:00Z'), fimEm: new Date('2026-08-01T10:50:00Z') },
          { id: 'evt-cancelado', status: 'cancelled', octaclinConsultaId: 'consulta-2' },
          { id: 'evt-externo', status: 'confirmed', inicioEm: new Date('2026-08-02T09:00:00Z'), fimEm: new Date('2026-08-02T09:30:00Z') }
        ],
        proximoSyncToken: 'novo-sync-token'
      }))
    };

    const servicoAgenda = {
      cancelarConsultaComoSistema: jest.fn(async () => undefined),
      adotarEventoGoogleComoSistema: jest.fn(async (..._args: unknown[]) => true)
    };

    const executorTenant = {
      executar: jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
        callback({ query: lerNumero,
          getRepository: (entidade: unknown) => {
            if (entidade === GoogleCanalWatchOrm) return { findOne: jest.fn(async () => canalRegistro) };
            return {
            findOne: jest.fn(async () => null),
            create: jest.fn((dados: any) => dados),
            save: jest.fn(async (dados: any) => dados),
            delete: jest.fn(async () => undefined)
            };
          }
        })
      )
    };

    return { fonteDados, servicoConexao, googleCalendar, servicoAgenda, executorTenant, canalRegistro };
  }

  // R4-691-43 / R4-709 (decisão do proprietário, 2026-12-15): no evento de uma consulta, o OctaClin é a fonte do
  // horário. O dublê de ServicoAgenda só tem adotar e cancelar; qualquer outra chamada falharia o evento e prenderia
  // o token, então "token avança" prova que nenhum horário foi importado.
  it('evento de consulta com horário alterado no Google não é importado; o cancelamento continua aplicado', async () => {
    const deps = construirDependencias();
    const salvos: any[] = [];
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: (entidade: unknown) => {
          if (entidade === GoogleCanalWatchOrm) return { findOne: jest.fn(async () => deps.canalRegistro) };
          if (entidade === AgendaConsultaOrm) {
            return { findOne: jest.fn(async () => ({ id: 'consulta-1', googleEventId: 'evt-consulta', status: 'agendada' })) };
          }
          return {
            findOne: jest.fn(async () => ({ tenantId: 'tenant-1', profissionalId: 'prof-1', ultimoSyncToken: 'sync-antigo' })),
            create: jest.fn((dados: any) => dados),
            save: jest.fn(async (dados: any) => {
              salvos.push(dados);
              return dados;
            }),
            delete: jest.fn(async () => undefined)
          };
        }
      })
    );
    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await servico.processarNotificacao('canal-1', 'tenant-1');

    expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledTimes(1);
    expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
      'tenant-1', 'consulta-2', { motivo: 'Cancelado direto na Google Agenda.' }, 'prof-1', 'evt-cancelado'
    );
    expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
    expect(salvos.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    expect(salvos.some((dados: any) => 'inicioEm' in dados && dados.inicioEm instanceof Date && !('ultimoSyncToken' in dados))).toBe(false);
  });

  describe('R4-691-13: evento gerenciado sem vínculo local', () => {
    function montar(consultaLocal: Record<string, unknown> | null) {
      const deps = construirDependencias();
      const chamadasSave: any[] = [];
      deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
        callback({ query: lerNumero,
          getRepository: (entidade: unknown) => {
            if (entidade === AgendaConsultaOrm) return { findOne: jest.fn(async () => consultaLocal), existsBy: jest.fn(async () => true) };
            return {
              findOne: jest.fn(async () => ({ tenantId: 'tenant-1', profissionalId: 'prof-1', ultimoSyncToken: 'sync-antigo' })),
              create: jest.fn((dados: any) => dados),
              save: jest.fn(async (dados: any) => {
                chamadasSave.push(dados);
                return dados;
              }),
              delete: jest.fn(async () => undefined)
            };
          }
        })
      );
      const servico = new ServicoSincronizacaoGoogleCalendar(
        deps.fonteDados as any,
        deps.executorTenant as any,
        deps.servicoConexao as any,
        deps.googleCalendar as any,
        deps.servicoAgenda as any
      );
      return { deps, servico, chamadasSave };
    }

    it('evento sem vínculo com id que não é o da consulta: não adota, não aplica e o token avança', async () => {
      const { deps, servico, chamadasSave } = montar({ id: 'consulta-1', googleEventId: null });
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    });

    it('R4-691-14: próprio evento antes do vínculo é adotado (vínculo), sem importar o horário do Google', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico, chamadasSave } = montar({ id: 'consulta-1', googleEventId: null });
      deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
        eventos: [
          { id: idProprio, status: 'confirmed', octaclinConsultaId: 'consulta-1', inicioEm: new Date('2026-08-01T14:00:00Z'), fimEm: new Date('2026-08-01T14:50:00Z'), htmlLink: 'https://calendar.google/proprio' }
        ],
        proximoSyncToken: 'novo-sync-token'
      })) as never;
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', 'prof-1', idProprio, 'cal-1', 'escrita', 'https://calendar.google/proprio', undefined
      );
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    });

    it('R4-691-14: cancelamento do próprio evento antes do vínculo adota com a finalidade de cancelamento', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico } = montar({ id: 'consulta-1', googleEventId: null });
      deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
        eventos: [{ id: idProprio, status: 'cancelled', octaclinConsultaId: 'consulta-1' }],
        proximoSyncToken: 'novo-sync-token'
      })) as never;
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', 'prof-1', idProprio, 'cal-1', 'cancelamento', undefined, undefined
      );
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalled();
    });

    it('R4-691-13/14: próprio evento com ficha bloqueada (adoção recusada) não aplica e o token avança', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico, chamadasSave } = montar({ id: 'consulta-1', googleEventId: null });
      deps.servicoAgenda.adotarEventoGoogleComoSistema = jest.fn(async () => false);
      deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
        eventos: [
          { id: idProprio, status: 'confirmed', octaclinConsultaId: 'consulta-1', inicioEm: new Date('2026-08-01T14:00:00Z'), fimEm: new Date('2026-08-01T14:50:00Z') }
        ],
        proximoSyncToken: 'novo-sync-token'
      })) as never;
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).toHaveBeenCalled();
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    });

    it('consulta vinculada ao evento: o horário do Google não é importado e o token avança', async () => {
      const { deps, servico, chamadasSave } = montar({ id: 'consulta-1', googleEventId: 'evt-consulta' });
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    });

    it('consulta fora do escopo do profissional: alteração de horário ignorada, sem adotar nem gravar a consulta', async () => {
      const { deps, servico, chamadasSave } = montar(null);
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(true);
    });

    it('cancelamento de consulta fora do escopo segue para a rejeição existente (controle)', async () => {
      const { deps, servico, chamadasSave } = montar(null);
      deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
        eventos: [{ id: 'evt-consulta', status: 'cancelled', octaclinConsultaId: 'consulta-1' }],
        proximoSyncToken: 'novo-sync-token'
      })) as never;
      deps.servicoAgenda.cancelarConsultaComoSistema = jest.fn(async () => {
        throw new Error('Consulta nao encontrada.');
      });
      const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const loggerErrorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalled();
      expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(false);
      loggerWarnSpy.mockRestore();
      loggerErrorSpy.mockRestore();
    });
  });

  describe('R4-691-16/17: cancelamento sem marcador e consulta encerrada', () => {
    type Consulta = { id: string; tenantId: string; profissionalId: string; googleEventId: string | null; status: string };

    function casa(consulta: Consulta, where: Record<string, unknown>): boolean {
      return Object.entries(where).every(([chave, valor]) => {
        const atual = (consulta as Record<string, unknown>)[chave];
        const operador = valor as { _type?: string; _value?: unknown; _child?: { _type?: string; _value?: unknown } } | null;
        if (operador && typeof operador === 'object' && '_type' in operador) {
          if (operador._type === 'isNull') return atual === null || atual === undefined;
          if (operador._type === 'in') return (operador._value as unknown[]).includes(atual);
          if (operador._type === 'not' && operador._value && typeof operador._value === 'object') {
            const interno = operador._value as { _type?: string; _value?: unknown };
            if (interno._type === 'in') return !(interno._value as unknown[]).includes(atual);
          }
          throw new Error(`operador nao suportado no fake: ${String(operador._type)}`);
        }
        return atual === valor;
      });
    }

    function montar(consultas: Consulta[], eventos: Array<Record<string, unknown>>, aposPrimeiraLeitura?: () => void) {
      const deps = construirDependencias();
      const chamadasSave: any[] = [];
      const bloqueiosRemovidos: unknown[] = [];
      deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({ eventos, proximoSyncToken: 'novo-sync-token' })) as never;
      deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
        callback({ query: lerNumero,
          getRepository: (entidade: unknown) => {
            if (entidade === AgendaConsultaOrm) {
              // TypeORM: `where` em lista é OR numa única consulta (um snapshot).
              const casaAlguma = (c: Consulta, where: Record<string, unknown> | Array<Record<string, unknown>>) =>
                (Array.isArray(where) ? where : [where]).some((w) => casa(c, w));
              const depois = <T>(valor: T): T => {
                const gatilho = aposPrimeiraLeitura;
                aposPrimeiraLeitura = undefined;
                gatilho?.();
                return valor;
              };
              return {
                existsBy: jest.fn(async () => true),
                findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
                  depois(consultas.find((c) => casaAlguma(c, where)) ?? null)),
                find: jest.fn(async ({ where }: { where: Record<string, unknown> }) =>
                  depois(consultas.filter((c) => casaAlguma(c, where))))
              };
            }
            if (entidade === AgendaBloqueioExternoOrm) {
              return {
                findOne: jest.fn(async () => null),
                create: jest.fn((dados: any) => dados),
                save: jest.fn(async (dados: any) => dados),
                delete: jest.fn(async (criterio: unknown) => {
                  bloqueiosRemovidos.push(criterio);
                  return undefined;
                })
              };
            }
            return {
              findOne: jest.fn(async () => ({ tenantId: 'tenant-1', profissionalId: 'prof-1', ultimoSyncToken: 'sync-antigo' })),
              create: jest.fn((dados: any) => dados),
              save: jest.fn(async (dados: any) => {
                chamadasSave.push(dados);
                return dados;
              }),
              delete: jest.fn(async () => undefined)
            };
          }
        })
      );
      const servico = new ServicoSincronizacaoGoogleCalendar(
        deps.fonteDados as any,
        deps.executorTenant as any,
        deps.servicoConexao as any,
        deps.googleCalendar as any,
        deps.servicoAgenda as any
      );
      const tokenAvancou = () => chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token');
      return { deps, servico, tokenAvancou };
    }

    const consulta = (sobrescrever: Partial<Consulta> = {}): Consulta => ({
      id: 'consulta-1', tenantId: 'tenant-1', profissionalId: 'prof-1', googleEventId: null, status: 'agendada', ...sobrescrever
    });

    it('16: cancelado sem marcador de consulta já vinculada é cancelado na agenda', async () => {
      const { deps, servico, tokenAvancou } = montar(
        [consulta({ googleEventId: 'evt-vinculado' })],
        [{ id: 'evt-vinculado', status: 'cancelled' }]
      );
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', { motivo: 'Cancelado direto na Google Agenda.' }, 'prof-1', 'evt-vinculado'
      );
      expect(tokenAvancou()).toBe(true);
    });

    it('16: cancelado sem marcador com o id determinístico de consulta sem vínculo é adotado e cancelado', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico } = montar(
        [consulta({ id: 'consulta-outra' }), consulta()],
        [{ id: idProprio, status: 'cancelled' }]
      );
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', 'prof-1', idProprio, 'cal-1', 'cancelamento', undefined, undefined
      );
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', { motivo: 'Cancelado direto na Google Agenda.' }, 'prof-1', idProprio
      );
    });

    it('R4-779-01: o cancelamento leva a agenda em que o Google mostrou a exclusão, só para o id que o OctaClin envia', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      for (const [evento, destino] of [[idProprio, marcaDestinoGoogle('consulta-1', 'agenda@exemplo.test')], ['evt-vinculado', undefined]] as const) {
        const { deps, servico } = montar([consulta({ googleEventId: evento })], [{ id: evento, status: 'cancelled' }]);
        const lerAgenda = jest.fn(async () => 'agenda@exemplo.test');
        Object.assign(deps.googleCalendar, { lerAgenda });
        await servico.reconciliar('tenant-1', 'prof-1');
        expect(lerAgenda.mock.calls).toEqual(destino ? [[expect.objectContaining({ calendarId: 'cal-1', refreshToken: 'r' })]] : []);
        expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
          'tenant-1', 'consulta-1', { motivo: 'Cancelado direto na Google Agenda.' }, 'prof-1', evento
        );
        expect(lerNumero.mock.calls.filter(([sql]) => sql === SQL_TIRAR_DESTINO_GOOGLE)).toEqual(destino ? [[SQL_TIRAR_DESTINO_GOOGLE, ['consulta-1', 'tenant-1', destino, '7']]] : []);
        lerNumero.mockClear();
      }
    });

    it('R4-779-11: a agenda é lida uma vez por rodada, qualquer que seja o número de eventos', async () => {
      const ids = ['consulta-1', 'consulta-2'];
      const { deps, servico } = montar(ids.map((id) => consulta({ id })), ids.map((id) => ({ id: identificadorEventoGoogleDaConsulta(id), status: 'cancelled' })));
      const lerAgenda = jest.fn(async () => 'agenda@exemplo.test');
      Object.assign(deps.googleCalendar, { lerAgenda });
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(lerAgenda).toHaveBeenCalledTimes(1);
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledTimes(2);
    });

    it('19: vínculo confirmado entre leituras não faz o cancelamento escapar; cancela antes de avançar o token', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const alvo = consulta();
      const { deps, servico, tokenAvancou } = montar([alvo], [{ id: idProprio, status: 'cancelled' }], () => {
        alvo.googleEventId = idProprio;
      });
      let tokenAntesDoCancelamento: boolean | undefined;
      deps.servicoAgenda.cancelarConsultaComoSistema = jest.fn(async () => {
        tokenAntesDoCancelamento = tokenAvancou();
        return undefined;
      });
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
        'tenant-1', 'consulta-1', { motivo: 'Cancelado direto na Google Agenda.' }, 'prof-1', idProprio
      );
      expect(tokenAntesDoCancelamento).toBe(false);
      expect(tokenAvancou()).toBe(true);
    });

    it('16: consulta de outro profissional não é correlacionada (controle de escopo)', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico, tokenAvancou } = montar(
        [consulta({ profissionalId: 'prof-outro' })],
        [{ id: idProprio, status: 'cancelled' }]
      );
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).not.toHaveBeenCalled();
      expect(tokenAvancou()).toBe(true);
    });

    it('16: bloqueio externo cancelado continua removido como bloqueio (controle)', async () => {
      const { deps, servico, tokenAvancou } = montar([consulta()], [{ id: 'evt-externo-qualquer', status: 'cancelled' }]);
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.cancelarConsultaComoSistema).not.toHaveBeenCalled();
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(tokenAvancou()).toBe(true);
    });

    it('17: evento ativo de consulta já cancelada e sem vínculo não é adotado nem aplicado, em duas rodadas', async () => {
      const idProprio = identificadorEventoGoogleDaConsulta('consulta-1');
      const { deps, servico, tokenAvancou } = montar(
        [consulta({ status: 'cancelada' })],
        [{ id: idProprio, status: 'confirmed', octaclinConsultaId: 'consulta-1',
          inicioEm: new Date('2026-08-01T14:00:00Z'), fimEm: new Date('2026-08-01T14:50:00Z') }]
      );
      await servico.reconciliar('tenant-1', 'prof-1');
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(deps.servicoAgenda.adotarEventoGoogleComoSistema).not.toHaveBeenCalled();
      expect(tokenAvancou()).toBe(true);
    });

    it('17: evento ativo de consulta já cancelada e vinculada não é aplicado e o token avança', async () => {
      const { deps, servico, tokenAvancou } = montar(
        [consulta({ status: 'cancelada', googleEventId: 'evt-consulta' })],
        [{ id: 'evt-consulta', status: 'confirmed', octaclinConsultaId: 'consulta-1',
          inicioEm: new Date('2026-08-01T14:00:00Z'), fimEm: new Date('2026-08-01T14:50:00Z') }]
      );
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(tokenAvancou()).toBe(true);
    });
  });

  it('aplica evento cancelado com octaclinConsultaId via cancelarConsultaComoSistema', async () => {
    const deps = construirDependencias();
    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await servico.processarNotificacao('canal-1', 'tenant-1');

    expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
      'tenant-1',
      'consulta-2',
      { motivo: 'Cancelado direto na Google Agenda.' },
      'prof-1',
      'evt-cancelado'
    );
  });

  it('retorna sem erro quando o canal nao existe mais (ja desconectado)', async () => {
    const deps = construirDependencias();
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero, getRepository: () => ({ findOne: jest.fn(async () => null) }) })
    );
    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await expect(servico.processarNotificacao('canal-inexistente', 'tenant-1')).resolves.not.toThrow();
    expect(deps.googleCalendar.listarEventosAlterados).not.toHaveBeenCalled();
  });

  it('consulta o canal somente no contexto RLS do tenant recebido do webhook', async () => {
    const deps = construirDependencias();
    const canal = { ...deps.canalRegistro, canalWatchId, tenantId: tenantIdCanal };
    const repositorioCanal = { findOne: jest.fn(async () => canal) };
    deps.fonteDados.getRepository = jest.fn(() => {
      throw new Error('nao deve ler google_canais_watch fora de ExecutorTenant');
    });
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: () => repositorioCanal
      })
    );
    (deps.servicoConexao as any).obterConexaoAtiva = jest.fn(async () => undefined);

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await servico.processarNotificacao(canalWatchId, tenantIdCanal);

    expect(deps.executorTenant.executar).toHaveBeenCalledWith(tenantIdCanal, expect.any(Function));
    expect(repositorioCanal.findOne).toHaveBeenCalledWith({ where: { canalWatchId, tenantId: tenantIdCanal } });
  });

  it('nao interrompe o lote quando aplicarBloqueioExterno falha para um evento externo, e continua processando os demais eventos', async () => {
    const deps = construirDependencias();

    // Evento de bloqueio externo (falho) vem primeiro no lote, seguido por eventos ligados a consultas,
    // para provar que uma falha no primeiro evento nao impede o processamento dos seguintes.
    deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
      eventos: [
        { id: 'evt-externo-falho', status: 'confirmed', inicioEm: new Date('2026-08-02T09:00:00Z'), fimEm: new Date('2026-08-02T09:30:00Z') },
        { id: 'evt-consulta', status: 'confirmed', octaclinConsultaId: 'consulta-1', inicioEm: new Date('2026-08-01T10:00:00Z'), fimEm: new Date('2026-08-01T10:50:00Z') },
        { id: 'evt-cancelado', status: 'cancelled', octaclinConsultaId: 'consulta-2' }
      ],
      proximoSyncToken: 'novo-sync-token'
    }));

    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: (entidade: any) => {
          if (entidade === GoogleCanalWatchOrm) {
            return { findOne: jest.fn(async () => deps.canalRegistro) };
          }
          if (entidade === AgendaBloqueioExternoOrm) {
            return {
              findOne: jest.fn(async () => null),
              create: jest.fn((dados: any) => dados),
              save: jest.fn(async () => {
                throw new Error('Falha simulada de banco ao salvar bloqueio externo');
              }),
              delete: jest.fn(async () => undefined)
            };
          }
          return {
            findOne: jest.fn(async () => null),
            create: jest.fn((dados: any) => dados),
            save: jest.fn(async (dados: any) => dados),
            delete: jest.fn(async () => undefined)
          };
        }
      })
    );

    const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await expect(servico.processarNotificacao('canal-1', 'tenant-1')).resolves.not.toThrow();

    expect(loggerWarnSpy).toHaveBeenCalledWith(expect.stringContaining('evt-externo-falho'));

    expect(deps.servicoAgenda.cancelarConsultaComoSistema).toHaveBeenCalledWith(
      'tenant-1',
      'consulta-2',
      { motivo: 'Cancelado direto na Google Agenda.' },
      'prof-1',
      'evt-cancelado'
    );

    loggerWarnSpy.mockRestore();
  });

  it('desconecta a integracao quando o Google retorna token revogado (TokenRevogadoError)', async () => {
    const deps = construirDependencias();
    deps.googleCalendar.listarEventosAlterados = jest.fn(async () => {
      throw new TokenRevogadoError();
    });
    const servicoConexaoComDesconectar = { ...deps.servicoConexao, desconectar: jest.fn(async () => undefined) };

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      servicoConexaoComDesconectar as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await expect(servico.reconciliar('tenant-1', 'prof-1')).resolves.not.toThrow();
    expect(servicoConexaoComDesconectar.desconectar).toHaveBeenCalledWith('tenant-1', 'prof-1');
  });

  it('refaz a sincronizacao do zero quando o sync token expirou (SyncTokenExpiradoError)', async () => {
    const deps = construirDependencias();
    let chamada = 0;
    deps.googleCalendar.listarEventosAlterados = jest.fn(async (_credenciais: unknown, syncToken?: string) => {
      chamada += 1;
      if (chamada === 1) {
        expect(syncToken).toBeUndefined();
        throw new SyncTokenExpiradoError();
      }
      expect(syncToken).toBeUndefined();
      return { eventos: [], proximoSyncToken: 'sync-recem-gerado' };
    });

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await expect(servico.reconciliar('tenant-1', 'prof-1')).resolves.not.toThrow();
    expect(deps.googleCalendar.listarEventosAlterados).toHaveBeenCalledTimes(2);
  });

  it('nao avanca o syncToken armazenado quando algum evento do lote falhou ao ser aplicado', async () => {
    const deps = construirDependencias();
    deps.servicoAgenda.cancelarConsultaComoSistema = jest.fn(async () => {
      throw new Error('falha simulada ao aplicar evento');
    });

    const chamadasSave: unknown[] = [];
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: (entidade: unknown) => entidade === AgendaConsultaOrm ? consultaVinculada : ({
          findOne: jest.fn(async () => ({ tenantId: 'tenant-1', profissionalId: 'prof-1', ultimoSyncToken: 'sync-antigo' })),
          create: jest.fn((dados: any) => dados),
          save: jest.fn(async (dados: any) => {
            chamadasSave.push(dados);
            return dados;
          }),
          delete: jest.fn(async () => undefined)
        })
      })
    );

    const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    await servico.reconciliar('tenant-1', 'prof-1');

    expect(chamadasSave.some((dados: any) => dados.ultimoSyncToken === 'novo-sync-token')).toBe(false);

    loggerWarnSpy.mockRestore();
  });

  it('remove bloqueios fora da janela depois de uma sincronizacao inicial concluida', async () => {
    const deps = construirDependencias();
    const executarDelete = jest.fn(async () => undefined);
    const queryBuilder = {
      delete: jest.fn(),
      where: jest.fn(),
      andWhere: jest.fn(),
      execute: executarDelete
    };
    queryBuilder.delete.mockReturnValue(queryBuilder);
    queryBuilder.where.mockReturnValue(queryBuilder);
    queryBuilder.andWhere.mockReturnValue(queryBuilder);

    deps.googleCalendar.listarEventosAlterados = jest.fn(async () => ({
      eventos: [],
      proximoSyncToken: 'sync-limitado',
      janelaInicial: {
        inicioEm: new Date('2026-07-11T00:00:00.000Z'),
        fimEm: new Date('2027-09-14T00:00:00.000Z')
      }
    }));
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: () => ({
          findOne: jest.fn(async () => ({
            tenantId: 'tenant-1',
            profissionalId: 'prof-1',
            ultimoSyncToken: undefined,
            falhasConsecutivasSincronizacao: 0
          })),
          save: jest.fn(async (dados: any) => dados),
          createQueryBuilder: jest.fn(() => queryBuilder)
        })
      })
    );

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );
    await servico.reconciliar('tenant-1', 'prof-1');

    expect(queryBuilder.andWhere).toHaveBeenCalledWith(
      '(fim_em <= :inicioEm OR inicio_em >= :fimEm)',
      expect.objectContaining({
        inicioEm: new Date('2026-07-11T00:00:00.000Z'),
        fimEm: new Date('2027-09-14T00:00:00.000Z')
      })
    );
    expect(executarDelete).toHaveBeenCalledTimes(1);
  });

  it('preserva o syncToken apos falhas consecutivas para nao perder alteracoes do Google', async () => {
    const deps = construirDependencias();
    deps.servicoAgenda.cancelarConsultaComoSistema = jest.fn(async () => {
      throw new Error('falha simulada ao aplicar evento');
    });

    const conexaoFake = {
      tenantId: 'tenant-1',
      profissionalId: 'prof-1',
      ultimoSyncToken: 'sync-antigo',
      falhasConsecutivasSincronizacao: 0
    };
    deps.executorTenant.executar = jest.fn((_tenantId: string, callback: (gerenciador: any) => any) =>
      callback({ query: lerNumero,
        getRepository: (entidade: unknown) => entidade === AgendaConsultaOrm ? consultaVinculada : ({
          findOne: jest.fn(async () => conexaoFake),
          create: jest.fn((dados: any) => dados),
          save: jest.fn(async (dados: any) => {
            Object.assign(conexaoFake, dados);
            return conexaoFake;
          }),
          delete: jest.fn(async () => undefined)
        })
      })
    );

    const loggerWarnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    const loggerErrorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);

    const servico = new ServicoSincronizacaoGoogleCalendar(
      deps.fonteDados as any,
      deps.executorTenant as any,
      deps.servicoConexao as any,
      deps.googleCalendar as any,
      deps.servicoAgenda as any
    );

    for (let chamada = 1; chamada <= 4; chamada += 1) {
      await servico.reconciliar('tenant-1', 'prof-1');
      expect(conexaoFake.ultimoSyncToken).toBe('sync-antigo');
      expect(conexaoFake.falhasConsecutivasSincronizacao).toBe(chamada);
    }
    expect(loggerErrorSpy).toHaveBeenCalledTimes(4);

    await servico.reconciliar('tenant-1', 'prof-1');

    expect(conexaoFake.falhasConsecutivasSincronizacao).toBe(5);
    expect(conexaoFake.ultimoSyncToken).toBe('sync-antigo');
    expect(loggerErrorSpy).toHaveBeenLastCalledWith(expect.stringContaining('5 falha(s) consecutiva(s)'));

    loggerWarnSpy.mockRestore();
    loggerErrorSpy.mockRestore();
  });
});
