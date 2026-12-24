import { ConflictException, NotFoundException, Logger } from '@nestjs/common';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { MENSAGEM_ESCRITA_FICHA_BLOQUEADA } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { AgendaConsultaOrm } from '../infraestrutura/agenda-consulta.orm';
import { OcorrenciaFollowupAgendaOrm } from '../infraestrutura/ocorrencia-followup-agenda.orm';
import { PoliticaFollowupAgendaOrm } from '../infraestrutura/politica-followup-agenda.orm';
import { ServicoFollowupsAgenda } from './servico-followups-agenda';

const usuario: UsuarioAutenticado = { usuarioId: 'usuario-a', tenantId: 'tenant-a', papel: 'Professional', emailHash: 'hash', permissoes: [] };

function cenario({ consultaExiste = true, enviados = 0, statusCicloVida = 'ACTIVE' }: { consultaExiste?: boolean; enviados?: number; statusCicloVida?: string } = {}) {
  const consulta = { id: 'consulta-a', tenantId: 'tenant-a', pacienteId: 'paciente-a', profissionalId: 'profissional-a', inicioEm: new Date('2026-10-20T15:00:00Z'), timezone: 'America/Sao_Paulo', status: 'agendada', notificacoes: {} };
  const politica = { id: 'politica-a', tenantId: 'tenant-a', consultaId: null, versao: 1, ativo: true, etapas: [{ unidade: 'hora', valor: 24, condicao: 'sempre' }] };
  const ocorrencias = Array.from({ length: enviados }, (_, indice) => ({ id: `ocorrencia-${indice}`, mensagemId: `mensagem-${indice}`, status: 'enviada', inicioConsultaEm: consulta.inicioEm, envioEm: new Date(consulta.inicioEm.getTime() - 86400000), criadoEm: new Date() }));
  const insert = jest.fn().mockReturnThis();
  const values = jest.fn().mockReturnThis();
  const orIgnore = jest.fn().mockReturnThis();
  const execute = jest.fn().mockResolvedValue(undefined);
  const repoConsulta = { findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => consultaExiste && where.tenantId === 'tenant-a' && (!where.profissionalId || where.profissionalId === 'profissional-a') ? consulta : null), update: jest.fn(async () => undefined) };
  const repoPolitica = { findOne: jest.fn(async ({ where }: { where: Record<string, unknown> }) => where.consultaId === 'consulta-a' ? null : politica) };
  const repoOcorrencia = { find: jest.fn(async () => ocorrencias), count: jest.fn(async () => ocorrencias.length), update: jest.fn(async () => undefined), createQueryBuilder: jest.fn(() => ({ insert, values, orIgnore, execute })) };
  const repoProfissional = { findOne: jest.fn(async () => ({ id: 'profissional-a' })) };
  // A ficha DELETED fica fora do filtro Not('DELETED'), como no banco.
  const repoPaciente = { findOne: jest.fn(async () => (statusCicloVida === 'DELETED' ? null : { id: 'paciente-a', tenantId: 'tenant-a', statusCicloVida })) };
  const gerenciador = { getRepository: jest.fn((entidade: unknown) => {
    if (entidade === AgendaConsultaOrm) return repoConsulta;
    if (entidade === PoliticaFollowupAgendaOrm) return repoPolitica;
    if (entidade === OcorrenciaFollowupAgendaOrm) return repoOcorrencia;
    if (entidade === ProfissionalOrm) return repoProfissional;
    if (entidade === PacienteOrm) return repoPaciente;
    throw new Error('Repositorio desconhecido');
  }) };
  const servico = new ServicoFollowupsAgenda({ executar: jest.fn(async (_tenantId: string, operacao: (gerenciador: unknown) => Promise<unknown>) => operacao(gerenciador)) } as never, { descriptografar: jest.fn() } as never);
  return { servico, gerenciador, consulta, repoConsulta, repoOcorrencia, repoPolitica, repoPaciente, values };
}

describe('ServicoFollowupsAgenda', () => {
  it('nega consulta de outro profissional antes de consultar politica ou ocorrencias', async () => {
    const { servico, repoConsulta, repoPolitica, repoOcorrencia } = cenario({ consultaExiste: false });
    await expect(servico.obterConsulta('tenant-a', 'consulta-b', usuario)).rejects.toThrow('Consulta nao encontrada');
    expect(repoConsulta.findOne).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-a', profissionalId: 'profissional-a' }) }));
    expect(repoPolitica.findOne).not.toHaveBeenCalled();
    expect(repoOcorrencia.find).not.toHaveBeenCalled();
  });

  it('cria uma ocorrencia futura e usa chave estavel no tenant da consulta', async () => {
    const { servico, gerenciador, consulta, values } = cenario();
    await servico.reconciliarConsultaNaTransacao(gerenciador as never, 'tenant-a', consulta as never, new Date('2026-10-18T12:00:00Z'));
    expect(values).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-a', consultaId: 'consulta-a', chaveIdempotencia: `agenda-followup:consulta-a:${consulta.inicioEm.getTime()}:${consulta.inicioEm.getTime() - 86400000}` }));
  });

  it('nao reinicia o teto de 30 envios apos remarcacao', async () => {
    const { servico, gerenciador, consulta, values } = cenario({ enviados: 30 });
    await servico.reconciliarConsultaNaTransacao(gerenciador as never, 'tenant-a', consulta as never, new Date('2026-10-18T12:00:00Z'));
    expect(values).not.toHaveBeenCalled();
  });

  describe('CV-02b lote 2: exceção de follow-up respeita o ciclo de vida da ficha', () => {
    const politica = { ativo: true, etapas: [{ unidade: 'hora' as const, valor: 24, condicao: 'sempre' as const }] };

    it('salvar e remover exceção: DELETION_PENDING responde 409 sem gravar', async () => {
      const { servico, repoPolitica } = cenario({ statusCicloVida: 'DELETION_PENDING' });
      await expect(servico.salvarExcecao('tenant-a', 'consulta-a', usuario, politica)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      await expect(servico.removerExcecao('tenant-a', 'consulta-a', usuario)).rejects.toThrow(
        new ConflictException(MENSAGEM_ESCRITA_FICHA_BLOQUEADA)
      );
      expect(repoPolitica.findOne).not.toHaveBeenCalled();
    });

    it('salvar, remover e consultar exceção: ficha DELETED responde o 404 da consulta', async () => {
      const { servico, repoPolitica, repoPaciente } = cenario({ statusCicloVida: 'DELETED' });
      for (const chamada of [
        () => servico.salvarExcecao('tenant-a', 'consulta-a', usuario, politica),
        () => servico.removerExcecao('tenant-a', 'consulta-a', usuario),
        () => servico.obterConsulta('tenant-a', 'consulta-a', usuario)
      ]) {
        await expect(chamada()).rejects.toThrow(new NotFoundException('Consulta nao encontrada.'));
      }
      expect(repoPaciente.findOne).toHaveBeenCalledWith(
        expect.objectContaining({ where: expect.objectContaining({ statusCicloVida: expect.objectContaining({ _type: 'not', _value: 'DELETED' }) }) })
      );
      expect(repoPolitica.findOne).not.toHaveBeenCalled();
    });

    it('consultar exceção continua em DELETION_PENDING (leitura)', async () => {
      const { servico } = cenario({ statusCicloVida: 'DELETION_PENDING' });
      await expect(servico.obterConsulta('tenant-a', 'consulta-a', usuario)).resolves.toEqual(
        expect.objectContaining({ consultaId: 'consulta-a' })
      );
    });
  });
});

describe('CV-04 fatia 2: reconciliação em lote respeita o ciclo de vida da ficha', () => {
  function lote(statusCicloVida: string) {
    const montado = cenario({ statusCicloVida });
    montado.consulta.inicioEm = new Date(Date.now() + 5 * 86_400_000);
    const query = { leftJoin: jest.fn().mockReturnThis(), where: jest.fn().mockReturnThis(), andWhere: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(), take: jest.fn().mockReturnThis(), getMany: jest.fn(async () => [montado.consulta]) };
    Object.assign(montado.repoConsulta, { createQueryBuilder: jest.fn(() => query) });
    return { ...montado, query };
  }

  it.each(['DELETION_PENDING', 'DELETED', 'ESTADO_DESCONHECIDO'])('ficha %s: não cria ocorrência nem altera a consulta', async (estado) => {
    const { servico, values, repoConsulta, repoOcorrencia } = lote(estado);
    await expect(servico.reconciliarPendentes('tenant-a')).resolves.toBe(0);
    expect(values).not.toHaveBeenCalled();
    expect(repoOcorrencia.update).not.toHaveBeenCalled();
    expect(repoConsulta.update).not.toHaveBeenCalled();
  });

  it.each(['ACTIVE', 'ARCHIVED', 'RETENTION_HELD'])('ficha %s: reconcilia com a ficha travada em FOR SHARE', async (estado) => {
    const { servico, values, repoPaciente, query } = lote(estado);
    await expect(servico.reconciliarPendentes('tenant-a')).resolves.toBe(1);
    expect(values).toHaveBeenCalledTimes(1);
    expect(repoPaciente.findOne).toHaveBeenCalledWith(expect.objectContaining({ lock: { mode: 'pessimistic_read' } }));
    expect(query.andWhere).toHaveBeenCalledWith(expect.stringContaining('status_ciclo_vida in'));
  });

  it('R4-741-08: consulta que falha não impede a reconciliação das seguintes', async () => {
    const { servico, query, consulta, repoPaciente } = lote('ACTIVE');
    query.getMany.mockResolvedValue([{ ...consulta, id: 'consulta-defeituosa' }, consulta] as never);
    repoPaciente.findOne.mockRejectedValueOnce(new Error('falha sintética'));
    const aviso = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await expect(servico.reconciliarPendentes('tenant-a')).resolves.toBe(1);
    expect(aviso).toHaveBeenCalledWith('Reconciliacao de follow-ups: 1 de 2 itens falharam nesta rodada (Error).');
    aviso.mockRestore();
  });
});
