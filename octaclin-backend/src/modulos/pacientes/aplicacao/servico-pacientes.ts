import { randomUUID } from 'crypto';
import { criarEvolucaoNoContexto } from './criar-evolucao-no-contexto';
import { revogarVinculosDoPaciente, revogarVinculosPorAlteracaoAcesso } from './servico-vinculos-representacao';
import { bloquearContextoPiloto317, invalidarContextoPiloto317 } from '../../gamificacao/aplicacao/invalidar-contexto-piloto';
import { projetarResultadoAntropometrico, projetarMedidasAntropometricas } from '../dominio/projecao-antropometria';
import { registrarContextoPediatrico, projetarPediatrico } from '../dominio/antropometria-pediatrica';
import { calcularAntropometriaGestacional } from '../dominio/antropometria-gestacional';
import { ServicoGestacoesPaciente, dataGestacionalValida, fingerprintGestacional } from './servico-gestacoes-paciente';
import { ReferenciaGestacional } from '../dominio/contexto-gestacional';
import { garantirEscopoPaciente } from './escopo-paciente';
import { exigirFichaAceitaEscrita, FinalidadeAcessoFicha } from './ciclo-vida-escrita-clinica';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException } from '@nestjs/common';
import { ArrayContains, EntityManager, FindOptionsWhere, In, IsNull, LessThan, MoreThan, Not, QueryFailedError, Raw } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { montarCsv } from '../../../infraestrutura/exportacao/csv';
import { dataIsoNoTimezoneClinico, obterTimezoneClinico } from '../../../infraestrutura/tempo/timezone-clinico';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { ServicoPortalCliente } from '../../clientes/aplicacao/servico-portal-cliente';
import { MensagemNotificacaoOrm } from '../../comunicacoes/infraestrutura/mensagem-notificacao.orm';
import { LogDiarioRapidoOrm } from '../../mobile/infraestrutura/log-diario-rapido.orm';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { PlanoAlimentarVersaoOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-versao.orm';
import { PlanoAlimentarEscolhaPacienteOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar-escolha-paciente.orm';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { podeLerResumoExames } from './autorizacao-resumo-exames';
import { obterLeituraExamesResumo } from './leitura-exames-resumo';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { EnvioQuestionarioOrm } from '../../questionarios/infraestrutura/envio-questionario.orm';
import { QuestionarioOrm } from '../../questionarios/infraestrutura/questionario.orm';
import { RespostaCheckinOrm } from '../../questionarios/infraestrutura/resposta-checkin.orm';
import { RespostaValorOrm } from '../../questionarios/infraestrutura/resposta-valor.orm';
import { registrarEventoWebhook } from '../../integracoes/aplicacao/registrar-evento-webhook';
import { resolverConsultaOpcional } from './vinculo-consulta';
import {
  calcularAntropometria,
  compararAvaliacoes,
  dataCivil,
  idadeNaData
} from '../dominio/antropometria';
import type { MedidasAntropometricas, ResultadoAntropometrico } from '../dominio/antropometria';
import {
  AtualizarPacienteDto,
  AtualizarTarefaAcompanhamentoDto,
  AvaliacaoAntropometricaRespostaDto,
  ConsultaRecenteRespostaDto,
  CriarAvaliacaoAntropometricaDto,
  CriarEvolucaoClinicaDto,
  ListarAvaliacoesAntropometricasDto,
  SerieAntropometricaRespostaDto,
  CriarPacienteDto,
  CriarTarefaAcompanhamentoDto,
  AtualizarCompartilhamentoProgressoDto,
  EventoProntuarioPacienteDto,
  ListarLinhaTempoProntuarioDto,
  TipoEventoProntuarioPaciente,
  EvolucaoClinicaRespostaDto,
  PacienteRespostaDto,
  PaginaLinhaTempoProntuarioDto,
  ProntuarioPacienteRespostaDto,
  LeituraLongitudinalPacienteDto,
  TarefaAcompanhamentoRespostaDto,
  ListarPacientesDto,
  BuscarPacientesProtegidosDto,
  PrioridadeAcompanhamentoRespostaDto,
  ResultadoSolicitacaoEliminacaoLgpdDto,
  SolicitarOverridePrioridadeAcompanhamentoDto
} from './dtos';
import { projetarRespostasQuestionario } from './projecao-leitura-longitudinal';
import { AcompanhamentoTarefaOrm } from '../infraestrutura/acompanhamento-tarefa.orm';
import { AvaliacaoAntropometricaOrm } from '../infraestrutura/avaliacao-antropometrica.orm';
import { CondutaTerapeuticaOrm } from '../infraestrutura/conduta-terapeutica.orm';
import { CondutaTerapeuticaVersaoOrm } from '../infraestrutura/conduta-terapeutica-versao.orm';
import { condutaEstaVencida, resolverVersaoVigentePorConduta } from '../dominio/condutas-vencidas';
import { EvolucaoClinicaOrm } from '../infraestrutura/evolucao-clinica.orm';
import { PacienteOrm } from '../infraestrutura/paciente.orm';
import { PerfilCadastroPacienteOrm } from '../infraestrutura/perfil-cadastro-paciente.orm';
import { cancelarTarefaRevisaoPerfil, lerDataRevisaoPerfil, reatribuirTarefaRevisaoPerfil } from './tarefa-revisao-perfil';
import { PrioridadeAcompanhamentoHistoricoOrm } from '../infraestrutura/prioridade-acompanhamento-historico.orm';
import { PrioridadeAcompanhamentoPacienteOrm } from '../infraestrutura/prioridade-acompanhamento-paciente.orm';
import { condicaoFaixaEfetivaPrioridade, consultarPrioridadesOperacionais, PrioridadeOperacional } from './projecao-prioridade-acompanhamento';
import { TombstoneExclusaoLgpdOrm } from '../../../infraestrutura/lgpd/tombstone-exclusao-lgpd.orm';
import { UsuarioOrm } from '../../usuarios/infraestrutura/usuario.orm';
import { RefreshTokenOrm } from '../../auth/infraestrutura/refresh-token.orm';
import { SessaoUsuarioOrm } from '../../auth/infraestrutura/sessao-usuario.orm';
import {
  VERSAO_FORMULA_PRIORIDADE_ACOMPANHAMENTO,
  type CodigoMotivoOverridePrioridadeAcompanhamento
} from '../dominio/prioridade-acompanhamento';

/**
 * Teto de linhas por exportacao. Exportacao em massa de PHI e vetor de
 * exfiltracao: acima disto o caminho e o protocolo LGPD, nao um GET.
 */
export const LIMITE_LINHAS_EXPORTACAO = 5000;
/** Secao 3.3 do PLANO_FASE_265.md: override nunca fica sem prazo, maximo 90 dias. */
const LIMITE_DIAS_OVERRIDE_PRIORIDADE = 90;
const PAGINA_EXPORTACAO = 100;
const LIMITE_PADRAO_TIMELINE = 20;
const LIMITE_MAXIMO_TIMELINE = 50;
const LIMITE_RESPOSTAS_POR_FORMULARIO_LEITURA_LONGITUDINAL = 100;
const CONSTRAINT_REFERENCIA_EXTERNA_PACIENTE = 'ux_pacientes_referencia_externa';
/**
 * Prazo de guarda do prontuario (Fase 261, decisao de produto LGPD): 20 anos
 * a partir do ultimo registro assistencial. Aproximado em milissegundos por
 * ano de 365.25 dias -- suficiente para uma decisao de reter/eliminar, nao
 * para calculo de calendario civil.
 */
const PRAZO_RETENCAO_PRONTUARIO_MS = 20 * 365.25 * 24 * 60 * 60 * 1000;

interface CursorTimeline {
  data: string;
  id: string;
}

interface LinhaTimelinePaginada {
  id: string;
  tipo: TipoEventoProntuarioPaciente;
  titulo: string | null;
  data: Date | string;
  status?: string | null;
  origemId?: string | null;
  origem?: string | null;
  responsavelId?: string | null;
  autorUsuarioId?: string | null;
  metadados?: Record<string, unknown> | null;
  tituloCriptografado?: Buffer | null;
}

// Marcador que nunca confere: `ServicoSenhas.verificar` só aceita o formato `pbkdf2$iteracoes$salt$hash`.
const SENHA_CONTA_ELIMINADA = 'conta-eliminada-lgpd';

@Injectable()
export class ServicoPacientes {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis,
    private readonly portalCliente: ServicoPortalCliente,
    private readonly gestacoes: ServicoGestacoesPaciente = new ServicoGestacoesPaciente(executorTenant, criptografia)
  ) {}

  async criar(tenantId: string, dados: CriarPacienteDto, usuario: UsuarioAutenticado): Promise<PacienteRespostaDto> {
    const referenciaExterna = dados.referenciaExterna?.trim();
    if (referenciaExterna) {
      const existente = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { tenantId, referenciaExterna } });
        return paciente ? this.mapearPacienteExistenteDaCarteira(gerenciador, tenantId, usuario, paciente) : null;
      });
      if (existente) return existente;
    }
    await this.garantirLimitePermitido(tenantId, 'pacientes');

    try {
      return await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const repositorio = gerenciador.getRepository(PacienteOrm);
        if (referenciaExterna) {
          const existente = await repositorio.findOne({ where: { tenantId, referenciaExterna } });
          if (existente) return this.mapearPacienteExistenteDaCarteira(gerenciador, tenantId, usuario, existente);
        }
        const profissionalResponsavelId =
          usuario.papel === 'Professional'
            ? await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
            : dados.profissionalResponsavelId;

        await this.garantirProfissionalResponsavelExiste(gerenciador, tenantId, profissionalResponsavelId);
        const paciente = repositorio.create({
          tenantId,
          profissionalResponsavelId,
          nomeCriptografado: this.criptografia.criptografar(dados.nome),
          contatoCriptografado: dados.contato ? this.criptografia.criptografar(dados.contato) : undefined,
          buscaHashes: this.criptografia.gerarHashesBuscaPii(tenantId, [dados.nome, dados.contato]),
          dataNascimento: dados.dataNascimento,
          referenciaExterna,
          statusAdesao: 'novo'
        });

        const salvo = await repositorio.save(paciente);
        await registrarEventoWebhook(gerenciador, tenantId, {
          evento: 'paciente.criado',
          recursoTipo: 'paciente',
          recursoId: salvo.id,
          dados: {
            pacienteId: salvo.id,
            profissionalResponsavelId: salvo.profissionalResponsavelId,
            referenciaExterna: salvo.referenciaExterna
          }
        });
        return this.mapearResposta(salvo);
      });
    } catch (erro) {
      if (!referenciaExterna || !this.ehConflitoReferenciaExterna(erro)) throw erro;
      const existente = await this.executorTenant.executar(tenantId, async (gerenciador) => {
        const paciente = await gerenciador.getRepository(PacienteOrm).findOne({ where: { tenantId, referenciaExterna } });
        return paciente ? this.mapearPacienteExistenteDaCarteira(gerenciador, tenantId, usuario, paciente) : null;
      });
      if (!existente) throw erro;
      return existente;
    }
  }

  private async mapearPacienteExistenteDaCarteira(
    gerenciador: EntityManager,
    tenantId: string,
    usuario: UsuarioAutenticado,
    paciente: PacienteOrm
  ): Promise<PacienteRespostaDto> {
    const profissionalId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
    if (profissionalId) {
      const visivel = await gerenciador.getRepository(PacienteOrm).findOne({
        where: {
          id: paciente.id,
          tenantId,
          profissionalResponsavelId: profissionalId,
          arquivadoEm: IsNull(),
          statusCicloVida: Not('DELETED')
        }
      });
      if (!visivel) throw new NotFoundException('Paciente nao encontrado.');
      return this.mapearResposta(visivel);
    }
    // CV-02a (R4-684-04): papel sem carteira profissional também não recebe ficha DELETED pelo replay.
    if (paciente.statusCicloVida === 'DELETED') throw new NotFoundException('Paciente nao encontrado.');
    return this.mapearResposta(paciente);
  }

  private ehConflitoReferenciaExterna(erro: unknown): boolean {
    if (!(erro instanceof QueryFailedError)) return false;
    const postgres = erro.driverError as { code?: string; constraint?: string } | undefined;
    return postgres?.code === '23505' && postgres.constraint === CONSTRAINT_REFERENCIA_EXTERNA_PACIENTE;
  }

  async listar(
    tenantId: string,
    usuario: UsuarioAutenticado,
    pagina = 1,
    limite = 25,
    filtros: ListarPacientesDto & Partial<BuscarPacientesProtegidosDto> = new ListarPacientesDto()
  ): Promise<{ itens: PacienteRespostaDto[]; total: number }> {
    if (tenantId !== usuario.tenantId) throw new ForbiddenException('Tenant invalido.');
    const paginaNormalizada = Math.max(1, pagina);
    const limiteNormalizado = Math.min(100, Math.max(1, limite));

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const hashesBusca = filtros.busca?.trim()
        ? this.criptografia.gerarHashesConsultaPii(tenantId, filtros.busca)
        : undefined;
      if (filtros.busca?.trim() && !hashesBusca?.length) return { itens: [], total: 0 };

      const where = this.montarFiltrosListagem(
        tenantId,
        profissionalResponsavelId ?? filtros.profissionalId,
        filtros,
        hashesBusca
      );
      const [itens, total] = await gerenciador.getRepository(PacienteOrm).findAndCount({
        where,
        order: { criadoEm: 'DESC' },
        skip: (paginaNormalizada - 1) * limiteNormalizado,
        take: limiteNormalizado
      });

      const pacientesIds = itens.map((paciente) => paciente.id);
      const consultas = pacientesIds.length
        ? await gerenciador.getRepository(AgendaConsultaOrm).find({
            where: { tenantId, pacienteId: In(pacientesIds) },
            order: { inicioEm: 'DESC' }
          })
        : [];
      const resumoConsultas = this.resumirConsultasPorPaciente(consultas);
      const prioridades = await consultarPrioridadesOperacionais(gerenciador, tenantId, pacientesIds);

      return {
        itens: itens.map((paciente) => this.mapearResposta(paciente, resumoConsultas.get(paciente.id), prioridades.get(paciente.id))),
        total
      };
    });
  }

  async listarArquivados(
    tenantId: string,
    usuario: UsuarioAutenticado,
    pagina = 1,
    limite = 25
  ): Promise<{ itens: PacienteRespostaDto[]; total: number }> {
    const paginaNormalizada = Math.max(1, pagina);
    const limiteNormalizado = Math.min(100, Math.max(1, limite));

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const [itens, total] = await gerenciador.getRepository(PacienteOrm).findAndCount({
        where: {
          tenantId,
          arquivadoEm: Not(IsNull()),
          statusCicloVida: Not('DELETED'),
          ...(profissionalResponsavelId ? { profissionalResponsavelId } : {})
        },
        order: { arquivadoEm: 'DESC' },
        skip: (paginaNormalizada - 1) * limiteNormalizado,
        take: limiteNormalizado
      });

      return { itens: itens.map((paciente) => this.mapearResposta(paciente)), total };
    });
  }

  /**
   * Exportacao da carteira em CSV.
   *
   * Pagina a propria `listar` de proposito: o escopo por profissional, o filtro
   * e a busca ja moram la, e uma consulta paralela so para exportar seria a
   * segunda chance de vazar paciente de outro profissional.
   */
  async exportarCsv(
    tenantId: string,
    usuario: UsuarioAutenticado,
    filtros: ListarPacientesDto = new ListarPacientesDto()
  ): Promise<string> {
    const linhas: unknown[][] = [];

    for (let pagina = 1; linhas.length < LIMITE_LINHAS_EXPORTACAO; pagina += 1) {
      const { itens } = await this.listar(tenantId, usuario, pagina, PAGINA_EXPORTACAO, filtros);
      if (!itens.length) break;

      for (const paciente of itens) {
        if (linhas.length >= LIMITE_LINHAS_EXPORTACAO) break;
        linhas.push([
          paciente.id,
          paciente.nome,
          paciente.contato ?? '',
          paciente.dataNascimento ?? '',
          paciente.statusAdesao,
          paciente.profissionalResponsavelId,
          this.serializarData(paciente.ultimaConsultaConcluidaEm),
          this.serializarData(paciente.proximaConsultaEm),
          this.serializarData(paciente.ultimoCheckinEm),
          this.serializarData(paciente.criadoEm)
        ]);
      }
      if (itens.length < PAGINA_EXPORTACAO) break;
    }

    return montarCsv(
      [
        'id',
        'nome',
        'contato',
        'dataNascimento',
        'statusAdesao',
        'profissionalResponsavelId',
        'ultimaConsultaConcluidaEm',
        'proximaConsultaEm',
        'ultimoCheckinEm',
        'criadoEm'
      ],
      linhas
    );
  }

  private serializarData(valor?: Date | string): string {
    if (!valor) return '';
    return valor instanceof Date ? valor.toISOString() : valor;
  }

  async obterPorId(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado): Promise<PacienteRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const prioridades = await consultarPrioridadesOperacionais(gerenciador, tenantId, [pacienteId]);
      return this.mapearResposta(paciente, undefined, prioridades.get(pacienteId));
    });
  }

  async atualizar(
    tenantId: string,
    pacienteId: string,
    dados: AtualizarPacienteDto,
    usuario: UsuarioAutenticado
  ): Promise<PacienteRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await bloquearContextoPiloto317(gerenciador, tenantId);
      const paciente = await this.garantirPacienteExiste(
        gerenciador,
        tenantId,
        pacienteId,
        usuario,
        dados.profissionalResponsavelId !== undefined,
        'escrita'
      );
      const responsavelAnterior = paciente.profissionalResponsavelId;
      const nascimentoAnterior = paciente.dataNascimento;
      const repositorio = gerenciador.getRepository(PacienteOrm);

      const possuiAtualizacaoDeCadastro = dados.profissionalResponsavelId !== undefined ||
        dados.nome !== undefined ||
        dados.contato !== undefined ||
        dados.dataNascimento !== undefined ||
        dados.statusAdesao !== undefined;

      if (!possuiAtualizacaoDeCadastro && dados.scoreRisco !== undefined) {
        return this.mapearResposta(paciente);
      }

      if (dados.profissionalResponsavelId) {
        if (usuario.papel === 'Professional') {
          throw new ForbiddenException('Profissional nao pode reatribuir o paciente para outro profissional.');
        }
        await this.garantirProfissionalResponsavelExiste(gerenciador, tenantId, dados.profissionalResponsavelId);
        paciente.profissionalResponsavelId = dados.profissionalResponsavelId;
      }
      if (dados.nome) paciente.nomeCriptografado = this.criptografia.criptografar(dados.nome);
      if (dados.contato) paciente.contatoCriptografado = this.criptografia.criptografar(dados.contato);
      if (dados.nome || dados.contato) {
        paciente.buscaHashes = this.criptografia.gerarHashesBuscaPii(tenantId, [
          dados.nome ?? this.criptografia.descriptografar(paciente.nomeCriptografado),
          dados.contato ?? this.mapearContato(paciente)
        ]);
      }
      if (dados.dataNascimento) paciente.dataNascimento = dados.dataNascimento;
      if (dados.statusAdesao) paciente.statusAdesao = dados.statusAdesao;

      if (dados.profissionalResponsavelId) {
        const perfil = await gerenciador.getRepository(PerfilCadastroPacienteOrm).findOne({ where: { tenantId, pacienteId } });
        const dataRevisao = lerDataRevisaoPerfil(this.criptografia, perfil?.operacaoCriptografada);
        if (dataRevisao) {
          await reatribuirTarefaRevisaoPerfil(gerenciador, tenantId, pacienteId, dataRevisao, dados.profissionalResponsavelId);
        }
      }

      if (paciente.profissionalResponsavelId !== responsavelAnterior || paciente.dataNascimento !== nascimentoAnterior) {
        await invalidarContextoPiloto317(gerenciador, tenantId, { pacienteId });
      }
      return this.mapearResposta(await repositorio.save(paciente));
    });
  }

  async arquivar(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await bloquearContextoPiloto317(gerenciador, tenantId);
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const escopo: FindOptionsWhere<PacienteOrm> = {
        id: pacienteId,
        tenantId,
        arquivadoEm: IsNull(),
        statusCicloVida: Not('DELETED'),
        ...(profissionalResponsavelId ? { profissionalResponsavelId } : {})
      };
      await this.exigirEscritaNaFichaLocalizada(gerenciador, escopo, 'Paciente nao encontrado.');
      const resultado = await gerenciador.getRepository(PacienteOrm).update(escopo, { arquivadoEm: new Date() });

      if (!resultado.affected) {
        throw new NotFoundException('Paciente nao encontrado.');
      }
      // FOOD06 P2d-3a: arquivar encerra as representações no portal; restaurar não as revive.
      await revogarVinculosDoPaciente(gerenciador, tenantId, pacienteId, usuario.usuarioId, 'arquivamento');
      await invalidarContextoPiloto317(gerenciador, tenantId, { pacienteId });
      const perfil = await gerenciador.getRepository(PerfilCadastroPacienteOrm).findOne({ where: { tenantId, pacienteId } });
      const dataRevisao = lerDataRevisaoPerfil(this.criptografia, perfil?.operacaoCriptografada);
      if (dataRevisao) await cancelarTarefaRevisaoPerfil(gerenciador, tenantId, pacienteId, dataRevisao);
    });
  }

  async restaurar(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado): Promise<void> {
    await this.garantirLimitePermitido(tenantId, 'pacientes');
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const escopo: FindOptionsWhere<PacienteOrm> = {
        id: pacienteId,
        tenantId,
        arquivadoEm: Not(IsNull()),
        statusCicloVida: Not('DELETED'),
        ...(profissionalResponsavelId ? { profissionalResponsavelId } : {})
      };
      await this.exigirEscritaNaFichaLocalizada(gerenciador, escopo, 'Paciente arquivado nao encontrado.');
      const resultado = await gerenciador.getRepository(PacienteOrm).update(escopo, { arquivadoEm: null });
      if (!resultado.affected) throw new NotFoundException('Paciente arquivado nao encontrado.');
    });
  }

  /**
   * Solicitacao de eliminacao de dados (LGPD), distinta de `arquivar`:
   * arquivar encerra o acompanhamento sem tocar retencao; isto decide se o
   * dado pode ser eliminado agora ou precisa ficar retido pelo prazo do
   * prontuario. Nunca e a mesma operacao que "excluir conta de acesso"
   * (`desativarContaAcesso`) -- uma nao implica a outra.
   *
   * Com registro assistencial dentro dos 20 anos: fica `RETENTION_HELD`,
   * preservado, nada e apagado ou reescrito. Sem registro assistencial
   * (ou fora do prazo de guarda): elimina de verdade agora -- sobrescreve o
   * identificador criptografado por um marcador de eliminacao (a coluna
   * continua NOT NULL por desenho, o conteudo original nunca mais existe),
   * limpa contato e hashes de busca, e grava um tombstone para o restore de
   * backup nao trazer o dado de volta.
   */
  async solicitarEliminacaoDadosLgpd(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<ResultadoSolicitacaoEliminacaoLgpdDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await bloquearContextoPiloto317(gerenciador, tenantId);
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const repositorio = gerenciador.getRepository(PacienteOrm);
      const where = { id: pacienteId, tenantId, ...(profissionalResponsavelId ? { profissionalResponsavelId } : {}) };
      // O portal trava conta → ficha. Descubra o vínculo e confirme-o sob lock antes de aplicar qualquer efeito.
      const vinculoInicial = await repositorio.findOne({ where, select: { id: true, usuarioId: true } });
      if (!vinculoInicial) throw new NotFoundException('Paciente nao encontrado.');
      const conta = vinculoInicial.usuarioId
        ? await gerenciador.getRepository(UsuarioOrm).findOne({
          where: { id: vinculoInicial.usuarioId, tenantId }, select: { id: true }, lock: { mode: 'for_no_key_update' }
        })
        : null;
      const paciente = await repositorio.findOne({ where, lock: { mode: 'pessimistic_write' } });
      if (!paciente) throw new NotFoundException('Paciente nao encontrado.');
      if ((paciente.usuarioId ?? null) !== (vinculoInicial.usuarioId ?? null)) {
        throw new ConflictException('O vinculo da conta mudou. Solicite a eliminacao novamente.');
      }
      if (paciente.statusCicloVida === 'DELETED') {
        throw new ConflictException('Os dados deste paciente ja foram eliminados.');
      }
      await invalidarContextoPiloto317(gerenciador, tenantId, { pacienteId });

      const agora = new Date();
      const ultimoRegistroClinico = await this.obterDataUltimoRegistroClinico(gerenciador, tenantId, pacienteId);
      const retentionUntil = ultimoRegistroClinico
        ? new Date(ultimoRegistroClinico.getTime() + PRAZO_RETENCAO_PRONTUARIO_MS)
        : undefined;

      paciente.deletionRequestedAt = agora;

      if (retentionUntil && retentionUntil.getTime() > agora.getTime()) {
        paciente.statusCicloVida = 'RETENTION_HELD';
        paciente.retentionReason = 'prontuario_clinico_20_anos';
        paciente.retentionUntil = retentionUntil;
        paciente.legalBasis = 'cfm_guarda_prontuario';
        await repositorio.save(paciente);
        await revogarVinculosDoPaciente(gerenciador, tenantId, pacienteId, usuario.usuarioId, 'eliminacao');
        if (conta) {
          // Decisão do proprietário (2026-12-17): o titular pediu para sair; a guarda é só obrigação legal. A conta
          // fica desativada, sem apagar e-mail, e quem representa o paciente perde o acesso junto.
          const desativada = await gerenciador.getRepository(UsuarioOrm).update(
            { id: conta.id, tenantId, role: 'Patient' },
            { ativo: false }
          );
          // R4-717-01: só encerra o acesso da conta quando a atualização confirmou uma conta Patient deste tenant.
          // Ficha ligada por engano a conta da equipe não derruba sessões, tokens nem representações dela.
          if (desativada.affected === 1) {
            await this.encerrarAcessoDaConta(gerenciador, tenantId, conta.id, usuario.usuarioId, agora);
          }
        }
        return { status: 'RETENTION_HELD', retentionUntil, retentionReason: paciente.retentionReason };
      }

      // Mensagens do portal integram o prontuario. Se nao houver prazo de
      // guarda vigente, remova-as junto com a eliminacao do titular; nunca
      // deixe conteudo clinico cifrado orfao apos gravar o tombstone.
      await gerenciador.query(
        'delete from conversas_portal_paciente where tenant_id = $1 and paciente_id = $2',
        [tenantId, pacienteId]
      );

      paciente.statusCicloVida = 'DELETED';
      paciente.deletedAt = agora;
      // FOOD06 P2d-3a: eliminação encerra as representações no portal.
      await revogarVinculosDoPaciente(gerenciador, tenantId, pacienteId, usuario.usuarioId, 'eliminacao');
      paciente.retentionReason = undefined;
      paciente.retentionUntil = undefined;
      paciente.legalBasis = 'lgpd_art_18_v_eliminacao';
      paciente.nomeCriptografado = this.criptografia.criptografar('[dados eliminados por solicitacao LGPD]');
      paciente.contatoCriptografado = undefined;
      paciente.buscaHashes = [];
      paciente.perfilFiltrosHashes = [];
      paciente.dataNascimento = undefined;
      paciente.referenciaExterna = undefined;
      await repositorio.save(paciente);
      // CV-01: o save do TypeORM ignora propriedades `undefined` e deixaria contato, nascimento, referência
      // externa e retenção anterior gravados. A limpeza usa NULL explícito, na mesma transação e sob o lock da
      // ficha; se não atingir exatamente esta linha já marcada DELETED, a eliminação inteira é desfeita.
      const [, limpas] = await gerenciador.query<[unknown[], number]>(
        `update pacientes set contato_criptografado = null, data_nascimento = null, referencia_externa = null,
           retention_reason = null, retention_until = null
         where tenant_id = $1 and id = $2 and status_ciclo_vida = 'DELETED'`,
        [tenantId, pacienteId]
      );
      if (limpas !== 1) throw new InternalServerErrorException('Nao foi possivel concluir a eliminacao.');
      if (conta) {
        // Decisão do proprietário (2026-12-17): no DELETED a conta do portal é desativada e perde e-mail e senha,
        // mesmo que represente outros pacientes. Só conta de paciente: nunca desativa conta da equipe.
        const [, contasEliminadas] = await gerenciador.query<[unknown[], number]>(
          `update usuarios set ativo = false, email_hash = $3, email_criptografado = $4, senha_hash = $5
           where tenant_id = $1 and id = $2 and role = 'Patient'`,
          [tenantId, conta.id, `eliminado:${randomUUID()}`,
            this.criptografia.criptografar('[conta eliminada por solicitacao LGPD]'), SENHA_CONTA_ELIMINADA]
        );
        // R4-717-01: idem ao ramo de retenção; as representações do paciente já foram revogadas acima.
        if (contasEliminadas === 1) {
          await this.encerrarAcessoDaConta(gerenciador, tenantId, conta.id, usuario.usuarioId, agora);
        }
      }

      const repositorioTombstone = gerenciador.getRepository(TombstoneExclusaoLgpdOrm);
      await repositorioTombstone.save(
        repositorioTombstone.create({
          tenantId,
          tabela: 'pacientes',
          registroId: paciente.id,
          motivo: 'lgpd_solicitacao_eliminacao'
        })
      );

      return { status: 'DELETED', deletedAt: agora };
    });
  }

  /**
   * Desativa so a conta de autenticacao do paciente -- nunca o prontuario.
   * Operacao distinta de `solicitarEliminacaoDadosLgpd` e de `arquivar`: um
   * paciente pode ficar sem acesso ao portal sem que isso vire pedido de
   * eliminacao, e uma eliminacao real nao depende de o paciente ter conta.
   */
  async desativarContaAcesso(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      await bloquearContextoPiloto317(gerenciador, tenantId);
      const profissionalResponsavelId = await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario);
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { id: pacienteId, tenantId, ...(profissionalResponsavelId ? { profissionalResponsavelId } : {}) }
      });
      if (!paciente) throw new NotFoundException('Paciente nao encontrado.');
      if (!paciente.usuarioId) throw new BadRequestException('Paciente nao possui conta de acesso.');

      await invalidarContextoPiloto317(gerenciador, tenantId, { pacienteId });
      const agora = new Date();
      await gerenciador.getRepository(UsuarioOrm).update(
        { id: paciente.usuarioId, tenantId },
        { ativo: false }
      );
      // FOOD06 P2d-3a: a conta do paciente pode representar outros pacientes; essas representações caem junto.
      await revogarVinculosPorAlteracaoAcesso(gerenciador, tenantId, paciente.usuarioId, usuario.usuarioId);
      // Decisão do proprietário (2026-11-16): desativar a conta do paciente também derruba quem o representa.
      await revogarVinculosDoPaciente(gerenciador, tenantId, pacienteId, usuario.usuarioId, 'desativacao_conta');
      await gerenciador.getRepository(RefreshTokenOrm).update(
        { tenantId, usuarioId: paciente.usuarioId },
        { revogadoEm: agora }
      );
      await gerenciador.getRepository(SessaoUsuarioOrm).update(
        { tenantId, usuarioId: paciente.usuarioId, revogadoEm: IsNull() },
        { revogadoEm: agora, motivoRevogacao: 'acesso_alterado' }
      );
    });
  }

  /** Revoga as representações que a conta exerce, os refresh tokens e as sessões abertas. */
  private async encerrarAcessoDaConta(
    gerenciador: EntityManager,
    tenantId: string,
    usuarioIdConta: string,
    atorUsuarioId: string,
    agora: Date
  ): Promise<void> {
    await revogarVinculosPorAlteracaoAcesso(gerenciador, tenantId, usuarioIdConta, atorUsuarioId);
    await gerenciador.getRepository(SessaoUsuarioOrm).update(
      { tenantId, usuarioId: usuarioIdConta, revogadoEm: IsNull() },
      { revogadoEm: agora, motivoRevogacao: 'acesso_alterado' }
    );
    await gerenciador.getRepository(RefreshTokenOrm).update(
      { tenantId, usuarioId: usuarioIdConta, revogadoEm: IsNull() }, { revogadoEm: agora }
    );
  }

  /**
   * Maior data entre os registros assistenciais do paciente. `null` quando
   * nao existe nenhum -- caso em que a retencao de 20 anos do prontuario
   * simplesmente nao se aplica.
   */
  private async obterDataUltimoRegistroClinico(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string
  ): Promise<Date | null> {
    const linhas = await gerenciador.query<Array<{ ultimo: string | null }>>(
      `
        select greatest(
          coalesce((select max(criado_em) from evolucoes_clinicas where tenant_id = $1 and paciente_id = $2), 'epoch'),
          coalesce((select max(avaliada_em) from avaliacoes_antropometricas where tenant_id = $1 and paciente_id = $2), 'epoch'),
          coalesce((select max(emitido_em) from documentos_emitidos where tenant_id = $1 and paciente_id = $2), 'epoch'),
          coalesce((select max(inicio_em) from agenda_consultas where tenant_id = $1 and paciente_id = $2 and status = 'concluida'), 'epoch'),
          coalesce((select max(coletada_em) from coletas_exames_laboratoriais where tenant_id = $1 and paciente_id = $2), 'epoch'),
          coalesce((select max(capturada_em) from evolucoes_fotograficas where tenant_id = $1 and paciente_id = $2), 'epoch')
          ,coalesce((select max(mensagem.criado_em) from mensagens_portal_paciente mensagem
            inner join conversas_portal_paciente conversa
              on conversa.tenant_id = mensagem.tenant_id and conversa.id = mensagem.conversa_id
            where conversa.tenant_id = $1 and conversa.paciente_id = $2), 'epoch')
        ) as ultimo
      `,
      [tenantId, pacienteId]
    );
    const ultimo = linhas[0]?.ultimo ? new Date(linhas[0].ultimo) : null;
    return ultimo && ultimo.getTime() > 0 ? ultimo : null;
  }

  private mapearResposta(
    paciente: PacienteOrm,
    resumoConsultas?: { ultimaConsultaConcluidaEm?: Date; proximaConsultaEm?: Date },
    prioridade?: PrioridadeOperacional
  ): PacienteRespostaDto {
    return {
      id: paciente.id,
      tenantId: paciente.tenantId,
      usuarioId: paciente.usuarioId,
      profissionalResponsavelId: paciente.profissionalResponsavelId,
      nome: this.criptografia.descriptografar(paciente.nomeCriptografado),
      contato: this.mapearContato(paciente),
      dataNascimento: paciente.dataNascimento,
      referenciaExterna: paciente.referenciaExterna,
      statusAdesao: paciente.statusAdesao,
      prioridadeAcompanhamento: prioridade ?? null,
      ultimoCheckinEm: paciente.ultimoCheckinEm,
      ultimaConsultaConcluidaEm: resumoConsultas?.ultimaConsultaConcluidaEm,
      proximaConsultaEm: resumoConsultas?.proximaConsultaEm,
      arquivadoEm: paciente.arquivadoEm,
      criadoEm: paciente.criadoEm,
      atualizadoEm: paciente.atualizadoEm
    };
  }

  private montarFiltrosListagem(
    tenantId: string,
    profissionalResponsavelId: string | undefined,
    filtros: ListarPacientesDto & Partial<BuscarPacientesProtegidosDto>,
    hashesBusca?: string[]
  ): FindOptionsWhere<PacienteOrm> | FindOptionsWhere<PacienteOrm>[] {
    const perfilFiltrosHashes = (['categoria', 'origem', 'tag'] as const)
      .filter((campo) => filtros[campo]?.trim())
      .map((campo) => this.criptografia.gerarHashPerfilExato(tenantId, campo, filtros[campo]!));
    const condicoesId: Array<(alias: string) => string> = [];
    if (filtros.semProximaConsulta) {
      condicoesId.push((alias) => `NOT EXISTS (
        SELECT 1 FROM agenda_consultas consulta
        WHERE consulta.paciente_id = ${alias}
          AND consulta.tenant_id = :tenantBusca
          AND consulta.status IN ('agendada', 'reagendada')
          AND consulta.inicio_em >= NOW()
      )`);
    }
    if (filtros.risco) condicoesId.push(condicaoFaixaEfetivaPrioridade);
    const base: FindOptionsWhere<PacienteOrm> = {
      tenantId,
      arquivadoEm: IsNull(),
      // CV-02a: DELETED nunca aparece na lista, busca ou CSV; DELETION_PENDING continua listada.
      statusCicloVida: Not('DELETED'),
      ...(profissionalResponsavelId ? { profissionalResponsavelId } : {}),
      ...(filtros.status ? { statusAdesao: filtros.status } : {}),
      ...(hashesBusca?.length ? { buscaHashes: ArrayContains(hashesBusca) } : {}),
      ...(perfilFiltrosHashes.length ? { perfilFiltrosHashes: ArrayContains(perfilFiltrosHashes) } : {}),
      ...(condicoesId.length ? {
        id: Raw((alias) => condicoesId.map((condicao) => condicao(alias)).join(' AND '), {
          tenantBusca: tenantId,
          tenantPrioridade: tenantId,
          faixaPrioridade: filtros.risco === 'alto' ? 'alta' : filtros.risco === 'medio' ? 'media' : 'baixa'
        })
      } : {})
    };
    return base;
  }

  private resumirConsultasPorPaciente(consultas: AgendaConsultaOrm[]) {
    const agora = new Date();
    const resumo = new Map<string, { ultimaConsultaConcluidaEm?: Date; proximaConsultaEm?: Date }>();

    for (const consulta of consultas) {
      const atual = resumo.get(consulta.pacienteId) ?? {};
      if (consulta.status === 'concluida' && !atual.ultimaConsultaConcluidaEm) {
        atual.ultimaConsultaConcluidaEm = consulta.inicioEm;
      }
      if (
        (consulta.status === 'agendada' || consulta.status === 'reagendada') &&
        consulta.inicioEm >= agora &&
        (!atual.proximaConsultaEm || consulta.inicioEm < atual.proximaConsultaEm)
      ) {
        atual.proximaConsultaEm = consulta.inicioEm;
      }
      resumo.set(consulta.pacienteId, atual);
    }

    return resumo;
  }

  /**
   * PB-24 (Fase 275): lista para o seletor opcional "Vincular a consulta" nas
   * telas de criacao de evolucao, avaliacao, conduta e exame. Mesmo teto de
   * 30 registros ja usado para a linha do tempo do prontuario.
   */
  async listarConsultasRecentes(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<ConsultaRecenteRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const consultas = await gerenciador.getRepository(AgendaConsultaOrm).find({
        where: { tenantId, pacienteId },
        order: { inicioEm: 'DESC' },
        take: 30
      });

      return consultas.map((consulta) => ({
        id: consulta.id,
        titulo: consulta.titulo,
        inicioEm: consulta.inicioEm,
        status: consulta.status
      }));
    });
  }

  async criarEvolucaoClinica(
    tenantId: string,
    pacienteId: string,
    autorUsuarioId: string,
    dados: CriarEvolucaoClinicaDto,
    usuario: UsuarioAutenticado
  ): Promise<EvolucaoClinicaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const evolucao = await criarEvolucaoNoContexto(gerenciador, this.criptografia, tenantId, pacienteId, autorUsuarioId, dados);
      return this.mapearEvolucao(evolucao);
    });
  }

  async listarEvolucoesClinicas(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<EvolucaoClinicaRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const evolucoes = await gerenciador.getRepository(EvolucaoClinicaOrm).find({
        where: { tenantId, pacienteId },
        order: { criadoEm: 'DESC' },
        take: 50
      });

      return evolucoes.map((evolucao) => this.mapearEvolucao(evolucao));
    });
  }

  async criarTarefaAcompanhamento(
    tenantId: string,
    pacienteId: string,
    profissionalId: string,
    dados: CriarTarefaAcompanhamentoDto,
    usuario: UsuarioAutenticado
  ): Promise<TarefaAcompanhamentoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');

      const categoria = dados.categoria ?? 'tarefa';
      if (dados.exibirNoProgresso && categoria !== 'meta') {
        throw new BadRequestException('Somente metas podem ser destacadas no progresso do paciente.');
      }

      const repositorio = gerenciador.getRepository(AcompanhamentoTarefaOrm);
      const tarefa = repositorio.create({
        tenantId,
        pacienteId,
        profissionalId,
        tituloCriptografado: this.criptografia.criptografar(dados.titulo.trim()),
        descricaoCriptografada: dados.descricao?.trim() ? this.criptografia.criptografar(dados.descricao.trim()) : undefined,
        categoria,
        prioridade: dados.prioridade ?? 'media',
        status: 'pendente',
        exibirNoProgresso: dados.exibirNoProgresso ?? false,
        vencimentoEm: dados.vencimentoEm ? new Date(dados.vencimentoEm) : undefined
      });

      return this.mapearTarefa(await repositorio.save(tarefa));
    });
  }

  async listarTarefasAcompanhamento(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<TarefaAcompanhamentoRespostaDto[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const tarefas = await gerenciador.getRepository(AcompanhamentoTarefaOrm).find({
        where: { tenantId, pacienteId },
        order: { vencimentoEm: 'ASC', criadoEm: 'DESC' },
        take: 100
      });

      return tarefas.map((tarefa) => this.mapearTarefa(tarefa));
    });
  }

  async atualizarTarefaAcompanhamento(
    tenantId: string,
    pacienteId: string,
    tarefaId: string,
    dados: AtualizarTarefaAcompanhamentoDto,
    usuario: UsuarioAutenticado
  ): Promise<TarefaAcompanhamentoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const repositorio = gerenciador.getRepository(AcompanhamentoTarefaOrm);
      const tarefa = await repositorio.findOne({ where: { id: tarefaId, tenantId, pacienteId } });

      if (!tarefa) {
        throw new NotFoundException('Tarefa de acompanhamento nao encontrada.');
      }

      if (dados.status) {
        tarefa.status = dados.status;
        tarefa.concluidoEm = dados.status === 'concluida' ? new Date() : undefined;
      }

      if (dados.exibirNoProgresso !== undefined) {
        if (dados.exibirNoProgresso && tarefa.categoria !== 'meta') {
          throw new BadRequestException('Somente metas podem ser destacadas no progresso do paciente.');
        }
        tarefa.exibirNoProgresso = dados.exibirNoProgresso;
      }

      return this.mapearTarefa(await repositorio.save(tarefa));
    });
  }

  /**
   * Fase 265.4: leitura do valor efetivo da prioridade de acompanhamento
   * (265.1-265.3), com override humano quando presente. Nunca calcula --
   * so le o que o job (265.3) ja persistiu. O default legado permanece no
   * contrato, mas `apurado=false` impede apresenta-lo como calculo real.
   */
  async obterPrioridadeAcompanhamento(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<PrioridadeAcompanhamentoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const repositorio = gerenciador.getRepository(PrioridadeAcompanhamentoPacienteOrm);
      let atual = await repositorio.findOne({ where: { tenantId, pacienteId } });

      if (!atual) {
        return {
          pacienteId,
          apurado: false,
          valorCalculado: { score: 0, faixa: 'baixa', fatores: [] },
          valorEfetivo: { faixa: 'baixa', origem: 'calculado' }
        };
      }

      if (atual.overrideExpiraEm && atual.overrideExpiraEm <= new Date()) {
        // CV-02a (R4-684-01): persistir a expiração é escrita. A ficha é travada antes da prioridade
        // (mesma ordem das escritas); se não aceita escrita, o GET responde o efetivo sem gravar nada.
        if (!(await this.fichaAceitaEscritaSobLock(gerenciador, tenantId, pacienteId, usuario))) {
          this.limparOverridePrioridade(atual);
          return this.montarRespostaPrioridade(atual, await this.prioridadeFoiApurada(gerenciador, tenantId, pacienteId));
        }
        // A primeira leitura evita lock exclusivo no caminho comum. Quando
        // parece vencido, reler com FOR UPDATE serializa GETs concorrentes:
        // somente o primeiro ainda encontra o override e grava o evento.
        const atualBloqueado = await repositorio.findOne({
          where: { tenantId, pacienteId },
          lock: { mode: 'pessimistic_write' }
        });
        if (atualBloqueado) atual = atualBloqueado;
        if (atual.overrideExpiraEm && atual.overrideExpiraEm <= new Date()) {
          await this.registrarEventoPrioridade(gerenciador, tenantId, pacienteId, 'override_expirado', atual, undefined);
          this.limparOverridePrioridade(atual);
          await repositorio.save(atual);
        }
      }

      return this.montarRespostaPrioridade(atual, await this.prioridadeFoiApurada(gerenciador, tenantId, pacienteId));
    });
  }

  /**
   * Cria ou substitui o override em vigor. "Somente papel e permissao que
   * hoje podem editar o paciente podem solicitar override" (secao 3.3 do
   * `PLANO_FASE_265.md`) e cumprido no controlador via a mesma permissao
   * `pacientes.gerenciar` das outras mutacoes de paciente; aqui a fronteira
   * revalidada e tenant/escopo profissional, via `garantirPacienteExiste`.
   * `expiraEm` obrigatorio e limitado a 90 dias -- o override nunca fica
   * sem prazo. A justificativa e cifrada antes de tocar o banco; nunca
   * entra em log comum nem no metadata do historico.
   */
  async solicitarOverridePrioridadeAcompanhamento(
    tenantId: string,
    pacienteId: string,
    atorUsuarioId: string,
    dados: SolicitarOverridePrioridadeAcompanhamentoDto,
    usuario: UsuarioAutenticado
  ): Promise<PrioridadeAcompanhamentoRespostaDto> {
    const expiraEm = new Date(dados.expiraEm);
    const agora = new Date();
    if (Number.isNaN(expiraEm.getTime()) || expiraEm <= agora) {
      throw new BadRequestException('A expiracao do override deve ser uma data futura.');
    }
    if (expiraEm.getTime() - agora.getTime() > LIMITE_DIAS_OVERRIDE_PRIORIDADE * 24 * 60 * 60 * 1000) {
      throw new BadRequestException(`A expiracao do override nao pode passar de ${LIMITE_DIAS_OVERRIDE_PRIORIDADE} dias.`);
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const repositorio = gerenciador.getRepository(PrioridadeAcompanhamentoPacienteOrm);
      const atual =
        (await repositorio.findOne({ where: { tenantId, pacienteId }, lock: { mode: 'pessimistic_write' } })) ??
        repositorio.create({
          tenantId,
          pacienteId,
          score: 0,
          faixa: 'baixa' as const,
          fatores: [],
          versaoFormula: VERSAO_FORMULA_PRIORIDADE_ACOMPANHAMENTO,
          calculadoEm: agora
        });

      const haviaOverrideAtivo = Boolean(atual.overrideFaixa && atual.overrideExpiraEm && atual.overrideExpiraEm > agora);

      atual.overrideFaixa = dados.faixa;
      atual.overrideCodigoMotivo = dados.codigoMotivo;
      atual.overrideJustificativaCriptografada = this.criptografia.criptografar(dados.justificativa);
      atual.overrideExpiraEm = expiraEm;
      atual.overrideAtorUsuarioId = atorUsuarioId;
      atual.overrideCriadoEm = agora;
      await repositorio.save(atual);

      await this.registrarEventoPrioridade(
        gerenciador,
        tenantId,
        pacienteId,
        haviaOverrideAtivo ? 'override_alterado' : 'override_criado',
        atual,
        atorUsuarioId
      );

      return this.montarRespostaPrioridade(atual, await this.prioridadeFoiApurada(gerenciador, tenantId, pacienteId));
    });
  }

  /**
   * Remocao explicita do override, pedida por quem tem permissao de gerenciar
   * o paciente. O valor efetivo volta ao calculado sem apagar o historico
   * ja gravado (mesmo principio do rollback assimetrico da migration 265.2).
   */
  async removerOverridePrioridadeAcompanhamento(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<PrioridadeAcompanhamentoRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const repositorio = gerenciador.getRepository(PrioridadeAcompanhamentoPacienteOrm);
      const atual = await repositorio.findOne({ where: { tenantId, pacienteId }, lock: { mode: 'pessimistic_write' } });
      if (!atual || !atual.overrideFaixa) {
        throw new NotFoundException('Nao ha override ativo para este paciente.');
      }

      await this.registrarEventoPrioridade(gerenciador, tenantId, pacienteId, 'override_removido', atual, usuario.usuarioId);
      this.limparOverridePrioridade(atual);
      await repositorio.save(atual);

      return this.montarRespostaPrioridade(atual, await this.prioridadeFoiApurada(gerenciador, tenantId, pacienteId));
    });
  }

  private limparOverridePrioridade(atual: PrioridadeAcompanhamentoPacienteOrm): void {
    // TypeORM ignora propriedades `undefined` no `save`; `null` e necessario
    // para emitir o UPDATE que limpa de fato as seis colunas nullable.
    atual.overrideFaixa = null;
    atual.overrideCodigoMotivo = null;
    atual.overrideJustificativaCriptografada = null;
    atual.overrideExpiraEm = null;
    atual.overrideAtorUsuarioId = null;
    atual.overrideCriadoEm = null;
  }

  /**
   * Historico append-only (265.2): registra faixa anterior/nova, codigo de
   * motivo e versao da formula -- nunca a justificativa, mesmo cifrada.
   */
  private async registrarEventoPrioridade(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    tipoEvento: 'override_criado' | 'override_alterado' | 'override_expirado' | 'override_removido',
    atual: PrioridadeAcompanhamentoPacienteOrm,
    atorUsuarioId: string | undefined
  ): Promise<void> {
    const repositorio = gerenciador.getRepository(PrioridadeAcompanhamentoHistoricoOrm);
    await repositorio.save(
      repositorio.create({
        tenantId,
        pacienteId,
        tipoEvento,
        score: atual.score,
        faixa: atual.overrideFaixa ?? atual.faixa,
        versaoFormula: atual.versaoFormula,
        atorUsuarioId,
        overrideCodigoMotivo: atual.overrideCodigoMotivo ?? undefined,
        overrideExpiraEm: atual.overrideExpiraEm ?? undefined
      })
    );
  }

  private async prioridadeFoiApurada(gerenciador: EntityManager, tenantId: string, pacienteId: string): Promise<boolean> {
    return gerenciador.getRepository(PrioridadeAcompanhamentoHistoricoOrm).exists({
      where: { tenantId, pacienteId, tipoEvento: 'calculo' }
    });
  }

  private montarRespostaPrioridade(atual: PrioridadeAcompanhamentoPacienteOrm, apurado: boolean): PrioridadeAcompanhamentoRespostaDto {
    const overrideAtivo = atual.overrideFaixa && atual.overrideExpiraEm && atual.overrideExpiraEm > new Date();
    return {
      pacienteId: atual.pacienteId,
      apurado,
      versaoFormula: atual.versaoFormula,
      calculadoEm: atual.calculadoEm,
      valorCalculado: { score: atual.score, faixa: atual.faixa, fatores: atual.fatores ?? [] },
      valorEfetivo: overrideAtivo
        ? { faixa: atual.overrideFaixa as 'baixa' | 'media' | 'alta', origem: 'override' }
        : { faixa: atual.faixa, origem: 'calculado' },
      override: overrideAtivo
        ? {
            faixa: atual.overrideFaixa as 'baixa' | 'media' | 'alta',
            codigoMotivo: atual.overrideCodigoMotivo as CodigoMotivoOverridePrioridadeAcompanhamento,
            expiraEm: atual.overrideExpiraEm as Date,
            criadoEm: atual.overrideCriadoEm as Date,
            atorUsuarioId: atual.overrideAtorUsuarioId as string
          }
        : undefined
    };
  }

  async obterProntuario(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<ProntuarioPacienteRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const pacienteOrm = await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);

      const podeLerPlanos = usuario.permissoes.includes('planos_alimentares.ler');
      const podeLerComunicacoes = usuario.permissoes.includes('comunicacoes.mensagens.ler');
      const podeLerExames = podeLerResumoExames(tenantId, usuario);
      const [
        consultas,
        envios,
        respostas,
        diarios,
        mensagens,
        evolucoes,
        tarefas,
        planoAtual,
        avaliacoesRecentes,
        primeiraAvaliacao,
        condutasPaciente,
        examesForaFaixa
      ] = await Promise.all([
        gerenciador.getRepository(AgendaConsultaOrm).find({
          where: { tenantId, pacienteId },
          order: { inicioEm: 'DESC' },
          take: 30
        }),
        gerenciador.getRepository(EnvioQuestionarioOrm).find({
          where: { tenantId, pacienteId },
          order: { enviadoEm: 'DESC' },
          take: 30
        }),
        gerenciador.getRepository(RespostaCheckinOrm).find({
          where: { tenantId, pacienteId },
          order: { finalizadoEm: 'DESC' },
          take: 30
        }),
        gerenciador.getRepository(LogDiarioRapidoOrm).find({
          where: { tenantId, pacienteId },
          order: { registradoEm: 'DESC' },
          take: 30
        }),
        gerenciador.getRepository(MensagemNotificacaoOrm).find({
          where: { tenantId, pacienteId },
          order: { criadoEm: 'DESC' },
          take: 30
        }),
        gerenciador.getRepository(EvolucaoClinicaOrm).find({
          where: { tenantId, pacienteId },
          order: { criadoEm: 'DESC' },
          take: 50
        }),
        gerenciador.getRepository(AcompanhamentoTarefaOrm).find({
          where: { tenantId, pacienteId },
          order: { vencimentoEm: 'ASC', criadoEm: 'DESC' },
          take: 100
        }),
        podeLerPlanos
          ? gerenciador.getRepository(PlanoAlimentarOrm).findOne({
              where: {
                tenantId,
                pacienteId,
                arquivadoEm: IsNull(),
                versaoPublicadaAtualId: Not(IsNull())
              },
              order: { atualizadoEm: 'DESC' }
            })
          : Promise.resolve(null),
        gerenciador.getRepository(AvaliacaoAntropometricaOrm).find({
          where: { tenantId, pacienteId, excluidaEm: IsNull() },
          order: { avaliadaEm: 'DESC', criadoEm: 'DESC' },
          take: 2
        }),
        gerenciador.getRepository(AvaliacaoAntropometricaOrm).find({
          where: { tenantId, pacienteId, excluidaEm: IsNull() },
          order: { avaliadaEm: 'ASC', criadoEm: 'ASC' },
          take: 1
        }),
        gerenciador.getRepository(CondutaTerapeuticaOrm).find({
          where: { tenantId, pacienteId, arquivadaEm: IsNull() }
        }),
        podeLerExames
          ? obterLeituraExamesResumo(gerenciador, this.criptografia, tenantId, pacienteId)
          : Promise.resolve(undefined)
      ]);

      const ultimoAtendimento = consultas.find((consulta) => consulta.status === 'concluida');

      const versaoPlanoAtual = planoAtual?.versaoPublicadaAtualId
        ? await gerenciador.getRepository(PlanoAlimentarVersaoOrm).findOne({
            where: {
              id: planoAtual.versaoPublicadaAtualId,
              tenantId,
              planoId: planoAtual.id,
              publicadaEm: Not(IsNull()),
              descartadaEm: IsNull()
            }
          })
        : null;

      const escolhasSubstituicao =
        podeLerPlanos && versaoPlanoAtual && ultimoAtendimento
          ? await gerenciador.getRepository(PlanoAlimentarEscolhaPacienteOrm).count({
              where: {
                tenantId,
                versaoId: versaoPlanoAtual.id,
                criadoEm: MoreThan(ultimoAtendimento.inicioEm)
              }
            })
          : undefined;

      const condutaIds = condutasPaciente.map((conduta) => conduta.id);
      const versoesCondutas = condutaIds.length
        ? await gerenciador.getRepository(CondutaTerapeuticaVersaoOrm).find({
            where: {
              tenantId,
              condutaTerapeuticaId: In(condutaIds),
              publicadaEm: Not(IsNull()),
              descartadaEm: IsNull()
            }
          })
        : [];
      const hojeIsoTimezoneClinico = dataIsoNoTimezoneClinico(obterTimezoneClinico());
      const vigentePorConduta = resolverVersaoVigentePorConduta(versoesCondutas);
      const tipoPorCondutaId = new Map(condutasPaciente.map((conduta) => [conduta.id, conduta.tipo]));
      const condutasVencendo: ProntuarioPacienteRespostaDto['resumo']['leituraClinica']['condutasVencendo'] = [];
      for (const [condutaId, versao] of vigentePorConduta) {
        if (!condutaEstaVencida(versao, hojeIsoTimezoneClinico)) continue;
        condutasVencendo.push({
          condutaId,
          tipo: tipoPorCondutaId.get(condutaId)!,
          validadeFim: new Date(`${versao.validadeFim}T00:00:00.000Z`)
        });
      }

      const [avaliacaoAtualOrm, avaliacaoAnteriorOrm] = avaliacoesRecentes;
      const avaliacaoAtual = avaliacaoAtualOrm ? this.mapearAvaliacaoAntropometrica(avaliacaoAtualOrm) : undefined;
      const avaliacaoAnterior = avaliacaoAnteriorOrm
        ? this.mapearAvaliacaoAntropometrica(avaliacaoAnteriorOrm)
        : undefined;
      const deltaUltimaAvaliacao =
        avaliacaoAtual && avaliacaoAnterior
          ? compararAvaliacoes(
              { ...avaliacaoAnterior.resultado, pesoKg: avaliacaoAnterior.medidas.pesoKg },
              { ...avaliacaoAtual.resultado, pesoKg: avaliacaoAtual.medidas.pesoKg }
            )
          : [];
      const avaliacaoInicialOrm = primeiraAvaliacao[0];
      const avaliacaoInicial =
        avaliacaoInicialOrm && avaliacaoInicialOrm.id !== avaliacaoAtualOrm?.id
          ? this.mapearAvaliacaoAntropometrica(avaliacaoInicialOrm)
          : undefined;
      const deltaDesdeInicio =
        avaliacaoAtual && avaliacaoInicial
          ? compararAvaliacoes(
              { ...avaliacaoInicial.resultado, pesoKg: avaliacaoInicial.medidas.pesoKg },
              { ...avaliacaoAtual.resultado, pesoKg: avaliacaoAtual.medidas.pesoKg }
            )
          : [];

      const preparacaoConsulta: ProntuarioPacienteRespostaDto['resumo']['preparacaoConsulta'] = ultimoAtendimento
        ? {
            desdeAtendimentoEm: ultimoAtendimento.inicioEm,
            novaAvaliacaoAntropometrica: Boolean(
              avaliacaoAtualOrm && dataCivil(ultimoAtendimento.inicioEm) < avaliacaoAtualOrm.avaliadaEm
            ),
            checkinsRegistrados: diarios.filter((diario) => diario.registradoEm > ultimoAtendimento.inicioEm).length,
            formulariosRespondidos: respostas.filter(
              (resposta) => resposta.finalizadoEm && resposta.finalizadoEm > ultimoAtendimento.inicioEm
            ).length,
            mensagensRecebidas: mensagens.filter(
              (mensagem) => mensagem.status === 'recebido' && mensagem.criadoEm > ultimoAtendimento.inicioEm
            ).length,
            escolhasSubstituicao
          }
        : undefined;

      const idsQuestionarios = Array.from(new Set(envios.map((envio) => envio.questionarioId).filter(Boolean)));
      const questionarios = idsQuestionarios.length
        ? await gerenciador.getRepository(QuestionarioOrm).find({ where: { tenantId, id: In(idsQuestionarios) } })
        : [];
      const questionariosPorId = new Map(questionarios.map((questionario) => [questionario.id, questionario]));
      const enviosPorId = new Map(envios.map((envio) => [envio.id, envio]));

      const eventosCanonicos = await this.selecionarEventosProntuarioCanonicos(gerenciador, tenantId, pacienteId, usuario, {
        limite: 80
      });
      const linhaDoTempo = this.projetarEventosParaResumo(eventosCanonicos, {
        consultasPorId: new Map(consultas.map((consulta) => [consulta.id, consulta])),
        enviosPorId,
        respostasPorId: new Map(respostas.map((resposta) => [resposta.id, resposta])),
        diariosPorId: new Map(diarios.map((diario) => [diario.id, diario])),
        mensagensPorId: new Map(mensagens.map((mensagem) => [mensagem.id, mensagem])),
        questionariosPorId
      });

      const agora = new Date();
      const formulariosPendentes = envios.filter((envio) => envio.status === 'pendente' || envio.status === 'enviado');
      const tarefasPendentes = tarefas.filter((tarefa) => tarefa.status === 'pendente' || tarefa.status === 'em_andamento');
      const tarefaVencida = tarefasPendentes.find((tarefa) => tarefa.vencimentoEm && tarefa.vencimentoEm < agora);
      const falhaComunicacao = podeLerComunicacoes
        ? mensagens.find((mensagem) => mensagem.status === 'falhou')
        : undefined;
      const proximaConsulta = consultas
        .filter((consulta) =>
          (consulta.status === 'agendada' || consulta.status === 'reagendada') && consulta.inicioEm >= agora
        )
        .sort((a, b) => a.inicioEm.getTime() - b.inicioEm.getTime())[0];
      const indicadoresRecentes = this.extrairIndicadoresRecentes(diarios);

      const proximaConduta: ProntuarioPacienteRespostaDto['resumo']['proximaConduta'] = falhaComunicacao
        ? {
            tipo: 'falha_comunicacao',
            titulo: 'Revisar falha de comunicacao',
            descricao: 'Uma mensagem para este paciente nao foi entregue.',
            destino: 'mensagens',
            referenciaId: falhaComunicacao.id,
            dataReferencia: falhaComunicacao.criadoEm
          }
        : tarefaVencida
          ? {
              tipo: 'tarefa_vencida',
              titulo: 'Tratar tarefa vencida',
              descricao: this.lerTituloTarefa(tarefaVencida),
              destino: 'acompanhamento',
              referenciaId: tarefaVencida.id,
              dataReferencia: tarefaVencida.vencimentoEm
            }
          : formulariosPendentes[0]
            ? {
                tipo: 'formulario_pendente',
                titulo: 'Acompanhar formulario pendente',
                descricao: `${formulariosPendentes.length} envio(s) aguardando resposta do paciente.`,
                destino: 'formularios',
                referenciaId: formulariosPendentes[0].id,
                dataReferencia: formulariosPendentes[0].enviadoEm
              }
            : proximaConsulta
              ? {
                  tipo: 'consulta_agendada',
                  titulo: 'Preparar proxima consulta',
                  descricao: proximaConsulta.titulo,
                  destino: 'agenda',
                  referenciaId: proximaConsulta.id,
                  dataReferencia: proximaConsulta.inicioEm
                }
              : undefined;

      const objetivoPlanoVigente = versaoPlanoAtual?.objetivosCriptografados
        ? this.criptografia.descriptografar(versaoPlanoAtual.objetivosCriptografados)
        : undefined;

      return {
        paciente: this.mapearResposta(pacienteOrm),
        resumo: {
          consultas: consultas.length,
          formulariosPendentes: formulariosPendentes.length,
          respostas: respostas.length,
          checkinsRapidos: diarios.length,
          mensagens: mensagens.length,
          evolucoes: evolucoes.length,
          tarefasPendentes: tarefasPendentes.length,
          ultimoEventoEm: linhaDoTempo[0]?.data,
          ultimoAtendimento: ultimoAtendimento
            ? {
                consultaId: ultimoAtendimento.id,
                titulo: ultimoAtendimento.titulo,
                concluidaEm: ultimoAtendimento.inicioEm
              }
            : undefined,
          planoAtual: planoAtual && versaoPlanoAtual?.publicadaEm
            ? {
                planoId: planoAtual.id,
                versaoId: versaoPlanoAtual.id,
                numeroVersao: versaoPlanoAtual.numero,
                publicadaEm: versaoPlanoAtual.publicadaEm
              }
            : undefined,
          tarefaVencida: tarefaVencida?.vencimentoEm
            ? {
                tarefaId: tarefaVencida.id,
                titulo: this.lerTituloTarefa(tarefaVencida),
                vencimentoEm: tarefaVencida.vencimentoEm
              }
            : undefined,
          falhaComunicacao: falhaComunicacao
            ? { mensagemId: falhaComunicacao.id, registradaEm: falhaComunicacao.criadoEm }
            : undefined,
          indicadoresRecentes,
          proximaConduta,
          leituraClinica: {
            deltaUltimaAvaliacao,
            deltaDesdeInicio,
            objetivoPlanoVigente,
            condutasVencendo,
            ...(examesForaFaixa ? { examesForaFaixa } : {})
          },
          preparacaoConsulta
        },
        linhaDoTempo
      };
    });
  }

  async obterLeituraLongitudinal(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<LeituraLongitudinalPacienteDto> {
    if (
      tenantId !== usuario.tenantId
      || !usuario.permissoes.includes('pacientes.ler')
      || !usuario.permissoes.includes('questionarios.ler')
    ) {
      throw new ForbiddenException('Permissao insuficiente para leitura longitudinal.');
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const [enviosLimitados, avaliacoesLimitadas] = await Promise.all([
        gerenciador.getRepository(EnvioQuestionarioOrm).find({
          where: { tenantId, pacienteId, status: 'respondido' },
          order: { respondidoEm: 'DESC', id: 'DESC' },
          take: 101
        }),
        gerenciador.getRepository(AvaliacaoAntropometricaOrm).find({
          where: { tenantId, pacienteId, excluidaEm: IsNull() },
          order: { avaliadaEm: 'DESC', criadoEm: 'DESC', id: 'DESC' },
          take: 101
        })
      ]);
      const envios = enviosLimitados.slice(0, 100);
      const avaliacoes = avaliacoesLimitadas.slice(0, 100);
      const idsEnvios = envios.map((envio) => envio.id);
      const respostas = idsEnvios.length
        ? await gerenciador.getRepository(RespostaCheckinOrm).find({
            where: { tenantId, pacienteId, envioQuestionarioId: In(idsEnvios), finalizadoEm: Not(IsNull()) },
            order: { finalizadoEm: 'DESC', id: 'DESC' },
            take: 101
          })
        : [];
      const respostasPorEnvio = new Map<string, RespostaCheckinOrm>();
      for (const resposta of respostas) {
        if (!respostasPorEnvio.has(resposta.envioQuestionarioId)) respostasPorEnvio.set(resposta.envioQuestionarioId, resposta);
      }
      const enviosPorId = new Map(envios.map((envio) => [envio.id, envio]));
      const respostasComEstruturaLimitada = new Set(respostas.filter((resposta) => {
        const totalPerguntas = enviosPorId.get(resposta.envioQuestionarioId)?.snapshotEstrutura?.perguntas.length;
        return totalPerguntas !== undefined && totalPerguntas > LIMITE_RESPOSTAS_POR_FORMULARIO_LEITURA_LONGITUDINAL;
      }).map((resposta) => resposta.id));
      const respostasContaveis = respostas.filter((resposta) =>
        !respostasComEstruturaLimitada.has(resposta.id)
        && Boolean(enviosPorId.get(resposta.envioQuestionarioId)?.snapshotEstrutura)
      );
      const idsRespostasContaveis = respostasContaveis.map((resposta) => resposta.id);
      const contagensValores: Array<{ respostaCheckinId: string; total: number | string }> = idsRespostasContaveis.length
        ? await gerenciador.query(
            `SELECT resposta_checkin_id AS "respostaCheckinId", COUNT(*)::int AS total
               FROM resposta_valores
              WHERE tenant_id = $1 AND resposta_checkin_id = ANY($2::uuid[])
              GROUP BY resposta_checkin_id`,
            [tenantId, idsRespostasContaveis]
          )
        : [];
      const respostasComValoresLimitados = new Set(contagensValores
        .filter((item) => Number(item.total) > LIMITE_RESPOSTAS_POR_FORMULARIO_LEITURA_LONGITUDINAL)
        .map((item) => item.respostaCheckinId));
      const respostasIndisponiveisPorLimite = new Set([
        ...respostasComEstruturaLimitada,
        ...respostasComValoresLimitados
      ]);
      const idsRespostas = respostasContaveis
        .filter((resposta) => !respostasComValoresLimitados.has(resposta.id))
        .map((resposta) => resposta.id);
      const valores = idsRespostas.length
        ? await gerenciador.getRepository(RespostaValorOrm).find({
            where: { tenantId, respostaCheckinId: In(idsRespostas) }
          })
        : [];
      const valoresPorResposta = new Map<string, RespostaValorOrm[]>();
      for (const valor of valores) {
        const atuais = valoresPorResposta.get(valor.respostaCheckinId) ?? [];
        atuais.push(valor);
        valoresPorResposta.set(valor.respostaCheckinId, atuais);
      }

      const eventos: LeituraLongitudinalPacienteDto['eventos'] = [];
      for (const envio of envios) {
        const resposta = respostasPorEnvio.get(envio.id);
        if (!resposta?.finalizadoEm) continue;
        const respostasLimitadas = respostasIndisponiveisPorLimite.has(resposta.id);
        const leitura = projetarRespostasQuestionario(
          envio.snapshotEstrutura,
          respostasLimitadas ? [] : (valoresPorResposta.get(resposta.id) ?? []).map(({ perguntaId, valor }) => ({ perguntaId, valor }))
        );
        eventos.push({
          id: envio.id,
          tipo: 'questionario',
          data: resposta.finalizadoEm.toISOString(),
          origem: 'Resposta de formulário',
          ...(leitura.titulo ? { titulo: leitura.titulo } : {}),
          ...(leitura.versao !== undefined ? { versaoQuestionario: leitura.versao } : {}),
          estruturaIndisponivel: leitura.estruturaIndisponivel,
          ...(respostasLimitadas ? { respostasIndisponiveisPorLimite: true, respostas: [] } : { respostas: leitura.respostas })
        });
      }

      for (const avaliacao of avaliacoes) {
        const medidas = this.lerJsonCriptografado<MedidasAntropometricas>(avaliacao.medidasCriptografadas, {});
        const resultado = this.lerJsonCriptografado<ResultadoAntropometrico>(avaliacao.resultadoCriptografado, {
          protocoloAplicado: 'nenhum', avisos: ['registro_ilegivel']
        });
        eventos.push({
          id: avaliacao.id,
          tipo: 'antropometria',
          data: avaliacao.avaliadaEm,
          origem: 'Avaliação antropométrica',
          protocolo: avaliacao.protocolo,
          ...(avaliacao.formulaAplicada ? { formulaAplicada: avaliacao.formulaAplicada } : {}),
          medidas: {
            ...(typeof medidas.pesoKg === 'number' ? { pesoKg: medidas.pesoKg } : {}),
            ...(typeof medidas.alturaCm === 'number' ? { alturaCm: medidas.alturaCm } : {}),
            ...(medidas.circunferencias ? { circunferencias: medidas.circunferencias } : {}),
            ...(medidas.dobras ? { dobras: medidas.dobras } : {})
          },
          resultado: {
            ...(typeof resultado.imc === 'number' ? { imc: resultado.imc } : {}),
            ...(typeof resultado.rcq === 'number' ? { rcq: resultado.rcq } : {}),
            ...(typeof resultado.circunferenciaCinturaCm === 'number'
              ? { circunferenciaCinturaCm: resultado.circunferenciaCinturaCm } : {}),
            ...(typeof resultado.percentualGordura === 'number' ? { percentualGordura: resultado.percentualGordura } : {}),
            ...(typeof resultado.massaGordaKg === 'number' ? { massaGordaKg: resultado.massaGordaKg } : {}),
            ...(typeof resultado.massaMagraKg === 'number' ? { massaMagraKg: resultado.massaMagraKg } : {})
          }
        });
      }

      eventos.sort((a, b) => b.data.localeCompare(a.data) || a.id.localeCompare(b.id));
      return {
        eventos,
        truncado: {
          questionarios: enviosLimitados.length > 100 || respostas.length > 100 || respostasIndisponiveisPorLimite.size > 0,
          antropometria: avaliacoesLimitadas.length > 100
        }
      };
    });
  }

  private extrairIndicadoresRecentes(
    diarios: LogDiarioRapidoOrm[]
  ): ProntuarioPacienteRespostaDto['resumo']['indicadoresRecentes'] {
    const indicadores: ProntuarioPacienteRespostaDto['resumo']['indicadoresRecentes'] = [];
    let encontrouAdesao = false;
    let encontrouSintomas = false;

    for (const diario of diarios) {
      const valor = this.lerValorDiario(diario);
      if (!encontrouAdesao) {
        const adesao = valor.adesaoPlano;
        if (typeof adesao === 'number' && Number.isFinite(adesao) && adesao >= 0 && adesao <= 100) {
          indicadores.push({
            tipo: 'adesao',
            valor: `${adesao}%`,
            fonte: 'Registro de habitos',
            registradoEm: diario.registradoEm
          });
          encontrouAdesao = true;
        }
      }

      if (!encontrouSintomas) {
        const sintomas = valor.sintomas;
        if (typeof sintomas === 'string' && sintomas.trim()) {
          indicadores.push({
            tipo: 'sintomas',
            valor: sintomas.trim().slice(0, 200),
            fonte: 'Registro de habitos',
            registradoEm: diario.registradoEm
          });
          encontrouSintomas = true;
        }
      }

      if (encontrouAdesao && encontrouSintomas) break;
    }

    return indicadores;
  }

  async listarLinhaDoTempoPaginada(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado,
    filtros: ListarLinhaTempoProntuarioDto = new ListarLinhaTempoProntuarioDto()
  ): Promise<PaginaLinhaTempoProntuarioDto> {
    const limite = filtros.limite ?? LIMITE_PADRAO_TIMELINE;
    if (!Number.isInteger(limite) || limite < 1 || limite > LIMITE_MAXIMO_TIMELINE) {
      throw new BadRequestException(`O limite da timeline deve estar entre 1 e ${LIMITE_MAXIMO_TIMELINE}.`);
    }
    const cursorDecodificado = filtros.cursor ? this.decodificarCursorTimeline(filtros.cursor) : undefined;
    const inicio = filtros.inicio ? new Date(filtros.inicio) : undefined;
    const fim = filtros.fim ? new Date(filtros.fim) : undefined;
    if (inicio && fim && inicio > fim) {
      throw new BadRequestException('A data inicial da timeline deve ser anterior a data final.');
    }

    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const linhas = await this.selecionarEventosProntuarioCanonicos(gerenciador, tenantId, pacienteId, usuario, {
        limite: limite + 1,
        cursor: cursorDecodificado,
        tipo: filtros.tipo,
        inicio,
        fim,
        responsavelId: filtros.responsavelId
      });

      const itens = linhas.slice(0, limite);
      const ultimo = itens.at(-1);
      return {
        itens,
        proximoCursor: linhas.length > limite && ultimo
          ? this.codificarCursorTimeline({ data: ultimo.data.toISOString(), id: ultimo.id })
          : undefined
      };
    });
  }

  /**
   * Fonte canonica dos eventos do prontuario (Fase 264.2): a mesma consulta que
   * a timeline paginada (Historico) sempre usou, extraida para que o resumo
   * (`obterProntuario`) tambem a use, em vez de manter uma segunda enumeracao
   * manual de tipos em JS. So seleciona: tipo, id, data, origem, metadados
   * estruturais minimos e as tres permissoes por tipo de evento que ja existiam
   * (`planos_alimentares.ler`, `agenda.financeiro.ler`, `comunicacoes.mensagens.ler`).
   * Nunca descriptografa conteudo clinico (so titulo, e so para os dois tipos que
   * ja tinham titulo cifrado antes desta fase). Enriquecimento de descricao para
   * o resumo e responsabilidade de `projetarEventosParaResumo`, chamado pelo
   * caller -- nunca aqui, para que o Historico continue enxuto por construcao.
   */
  private async selecionarEventosProntuarioCanonicos(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado,
    opcoes: {
      limite: number;
      cursor?: CursorTimeline;
      tipo?: TipoEventoProntuarioPaciente;
      inicio?: Date;
      fim?: Date;
      responsavelId?: string;
    }
  ): Promise<EventoProntuarioPacienteDto[]> {
    const linhas = await gerenciador.query<LinhaTimelinePaginada[]>(`
        WITH contexto AS (
          SELECT profissional_responsavel_id, usuario_id
          FROM pacientes
          WHERE tenant_id = $1 AND id = $2
        ), timeline AS (
          SELECT consulta.id::text AS id, 'consulta'::text AS tipo, consulta.titulo,
            consulta.inicio_em AS data, consulta.status, consulta.id AS "origemId",
            'Agenda'::text AS origem,
            COALESCE(consulta.profissional_id, contexto.profissional_responsavel_id) AS "responsavelId",
            NULL::uuid AS "autorUsuarioId",
            jsonb_build_object('fimEm', consulta.fim_em) AS metadados,
            NULL::bytea AS "tituloCriptografado"
          FROM agenda_consultas consulta CROSS JOIN contexto
          WHERE consulta.tenant_id = $1 AND consulta.paciente_id = $2
          UNION ALL
          SELECT envio.id::text, 'formulario'::text, 'Formulario',
            COALESCE(envio.enviado_em, envio.expira_em, 'epoch'::timestamptz), envio.status,
            envio.questionario_id, 'Formularios',
            COALESCE(questionario.profissional_id, contexto.profissional_responsavel_id), NULL::uuid,
            jsonb_build_object('envioQuestionarioId', envio.id, 'expiraEm', envio.expira_em),
            NULL::bytea
          FROM envios_questionario envio
          LEFT JOIN questionarios questionario
            ON questionario.tenant_id = envio.tenant_id AND questionario.id = envio.questionario_id
          CROSS JOIN contexto
          WHERE envio.tenant_id = $1 AND envio.paciente_id = $2
          UNION ALL
          SELECT resposta.id::text, 'resposta_formulario'::text, 'Resposta de formulario',
            COALESCE(resposta.finalizado_em, resposta.criado_em),
            CASE WHEN resposta.finalizado_em IS NULL THEN 'em_andamento' ELSE 'finalizado' END,
            resposta.envio_questionario_id, 'Formularios',
            COALESCE(questionario.profissional_id, contexto.profissional_responsavel_id), contexto.usuario_id,
            jsonb_build_object('envioQuestionarioId', resposta.envio_questionario_id),
            NULL::bytea
          FROM respostas_checkin resposta
          LEFT JOIN envios_questionario envio
            ON envio.tenant_id = resposta.tenant_id AND envio.id = resposta.envio_questionario_id
          LEFT JOIN questionarios questionario
            ON questionario.tenant_id = resposta.tenant_id AND questionario.id = envio.questionario_id
          CROSS JOIN contexto
          WHERE resposta.tenant_id = $1 AND resposta.paciente_id = $2
          UNION ALL
          SELECT diario.id::text, 'checkin_rapido'::text, 'Registro de habitos', diario.registrado_em,
            'registrado', diario.id, 'Portal do paciente', contexto.profissional_responsavel_id,
            contexto.usuario_id, jsonb_build_object('tipoDiario', diario.tipo),
            NULL::bytea
          FROM logs_diario_rapido diario CROSS JOIN contexto
          WHERE diario.tenant_id = $1 AND diario.paciente_id = $2
          UNION ALL
          SELECT mensagem.id::text, 'mensagem'::text,
            CASE WHEN mensagem.status = 'recebido' THEN 'Mensagem recebida' ELSE 'Mensagem' END,
            COALESCE(mensagem.enviado_em, mensagem.criado_em), mensagem.status, mensagem.id,
            'Comunicacoes', contexto.profissional_responsavel_id,
            CASE WHEN mensagem.status = 'recebido' THEN contexto.usuario_id ELSE NULL::uuid END,
            '{}'::jsonb,
            NULL::bytea
          FROM mensagens_notificacao mensagem CROSS JOIN contexto
          WHERE mensagem.tenant_id = $1 AND mensagem.paciente_id = $2 AND $11::boolean
          UNION ALL
          SELECT evolucao.id::text, 'evolucao_clinica'::text, evolucao.titulo,
            evolucao.criado_em, evolucao.tipo, evolucao.id, 'Prontuario',
            COALESCE(profissional.id, contexto.profissional_responsavel_id), evolucao.autor_usuario_id,
            jsonb_build_object('visibilidade', evolucao.visibilidade),
            evolucao.titulo_criptografado
          FROM evolucoes_clinicas evolucao
          LEFT JOIN profissionais profissional
            ON profissional.tenant_id = evolucao.tenant_id
            AND profissional.usuario_id = evolucao.autor_usuario_id
            AND profissional.arquivado_em IS NULL
          CROSS JOIN contexto
          WHERE evolucao.tenant_id = $1 AND evolucao.paciente_id = $2
          UNION ALL
          SELECT tarefa.id::text, 'tarefa_acompanhamento'::text, tarefa.titulo,
            COALESCE(tarefa.vencimento_em, tarefa.criado_em), tarefa.status, tarefa.id,
            'Acompanhamento', COALESCE(tarefa.profissional_id, contexto.profissional_responsavel_id),
            NULL::uuid,
            jsonb_build_object('categoria', tarefa.categoria, 'prioridade', tarefa.prioridade, 'concluidoEm', tarefa.concluido_em),
            tarefa.titulo_criptografado
          FROM acompanhamento_tarefas tarefa CROSS JOIN contexto
          WHERE tarefa.tenant_id = $1 AND tarefa.paciente_id = $2
          UNION ALL
          SELECT versao.id::text, 'plano_alimentar_publicado'::text,
            'Plano alimentar publicado', versao.publicada_em, 'publicado', plano.id,
            'Plano alimentar', COALESCE(plano.profissional_id, contexto.profissional_responsavel_id),
            COALESCE(versao.revisada_por_usuario_id, versao.criado_por_usuario_id),
            jsonb_build_object('planoId', plano.id, 'versaoId', versao.id, 'numeroVersao', versao.numero),
            NULL::bytea
          FROM plano_alimentar_versoes versao
          INNER JOIN planos_alimentares plano
            ON plano.tenant_id = versao.tenant_id AND plano.id = versao.plano_id
          CROSS JOIN contexto
          WHERE versao.tenant_id = $1 AND plano.paciente_id = $2
            AND versao.publicada_em IS NOT NULL AND $9::boolean
          UNION ALL
          SELECT avaliacao.id::text, 'avaliacao_antropometrica'::text,
            'Avaliacao antropometrica', avaliacao.avaliada_em::timestamptz,
            CASE WHEN avaliacao.excluida_em IS NULL THEN 'registrada' ELSE 'excluida' END,
            avaliacao.id, 'Antropometria',
            COALESCE(profissional.id, contexto.profissional_responsavel_id), avaliacao.autor_usuario_id,
            jsonb_build_object('protocolo', avaliacao.protocolo),
            NULL::bytea
          FROM avaliacoes_antropometricas avaliacao
          LEFT JOIN profissionais profissional
            ON profissional.tenant_id = avaliacao.tenant_id
            AND profissional.usuario_id = avaliacao.autor_usuario_id
            AND profissional.arquivado_em IS NULL
          CROSS JOIN contexto
          WHERE avaliacao.tenant_id = $1 AND avaliacao.paciente_id = $2
          UNION ALL
          SELECT documento.id::text, 'documento_emitido'::text, documento.titulo,
            documento.emitido_em,
            CASE WHEN documento.cancelado_em IS NULL THEN 'emitido' ELSE 'cancelado' END,
            documento.id, 'Documentos',
            COALESCE(documento.profissional_id, profissional.id, contexto.profissional_responsavel_id),
            documento.autor_usuario_id,
            jsonb_build_object('tipoDocumento', documento.tipo, 'consultaId', documento.consulta_id, 'enviadoEm', documento.enviado_em),
            NULL::bytea
          FROM documentos_emitidos documento
          LEFT JOIN profissionais profissional
            ON profissional.tenant_id = documento.tenant_id
            AND profissional.usuario_id = documento.autor_usuario_id
            AND profissional.arquivado_em IS NULL
          CROSS JOIN contexto
          WHERE documento.tenant_id = $1 AND documento.paciente_id = $2
          UNION ALL
          SELECT arquivo.id::text, 'anexo_confirmado'::text, 'Anexo clinico confirmado',
            arquivo.confirmado_em, 'confirmado', arquivo.id, 'Anexos',
            contexto.profissional_responsavel_id, NULL::uuid,
            jsonb_build_object('categoria', arquivo.categoria, 'tipoMidia', arquivo.tipo, 'mimeType', arquivo.mime_type),
            NULL::bytea
          FROM arquivos_midia arquivo CROSS JOIN contexto
          WHERE arquivo.tenant_id = $1 AND arquivo.paciente_id = $2
            AND arquivo.status = 'confirmado' AND arquivo.confirmado_em IS NOT NULL
          UNION ALL
          SELECT coleta.id::text, 'exame_laboratorial'::text, 'Coleta de exames laboratoriais',
            coleta.coletada_em::timestamptz,
            CASE WHEN coleta.excluida_em IS NULL THEN 'registrada' ELSE 'excluida' END,
            coleta.id, 'Exames laboratoriais',
            COALESCE(profissional.id, contexto.profissional_responsavel_id), coleta.autor_usuario_id,
            jsonb_build_object('recebidaEm', coleta.recebida_em),
            NULL::bytea
          FROM coletas_exames_laboratoriais coleta
          LEFT JOIN profissionais profissional
            ON profissional.tenant_id = coleta.tenant_id
            AND profissional.usuario_id = coleta.autor_usuario_id
            AND profissional.arquivado_em IS NULL
          CROSS JOIN contexto
          WHERE coleta.tenant_id = $1 AND coleta.paciente_id = $2
          UNION ALL
          SELECT fotografia.id::text, 'evolucao_fotografica'::text, 'Serie fotografica clinica',
            fotografia.capturada_em::timestamptz,
            CASE WHEN fotografia.excluida_em IS NULL THEN 'registrada' ELSE 'excluida' END,
            fotografia.id, 'Evolucao fotografica',
            COALESCE(profissional.id, contexto.profissional_responsavel_id), fotografia.autor_usuario_id,
            '{}'::jsonb,
            NULL::bytea
          FROM evolucoes_fotograficas fotografia
          LEFT JOIN profissionais profissional
            ON profissional.tenant_id = fotografia.tenant_id
            AND profissional.usuario_id = fotografia.autor_usuario_id
            AND profissional.arquivado_em IS NULL
          CROSS JOIN contexto
          WHERE fotografia.tenant_id = $1 AND fotografia.paciente_id = $2
          UNION ALL
          SELECT ('consulta-pagamento:' || consulta.id::text), 'evento_financeiro'::text,
            'Pagamento de consulta', consulta.pago_em, consulta.status_pagamento, consulta.id,
            'Financeiro', COALESCE(consulta.profissional_id, contexto.profissional_responsavel_id),
            NULL::uuid,
            jsonb_build_object('natureza', 'consulta', 'valorCentavos', consulta.valor_centavos, 'formaPagamento', consulta.forma_pagamento),
            NULL::bytea
          FROM agenda_consultas consulta CROSS JOIN contexto
          WHERE consulta.tenant_id = $1 AND consulta.paciente_id = $2
            AND consulta.pago_em IS NOT NULL AND $10::boolean
          UNION ALL
          SELECT ('pacote-pagamento:' || pacote.id::text), 'evento_financeiro'::text,
            'Pagamento de pacote', pacote.pago_em, pacote.status_pagamento, pacote.id,
            'Financeiro', COALESCE(pacote.profissional_id, contexto.profissional_responsavel_id),
            NULL::uuid,
            jsonb_build_object('natureza', 'pacote', 'valorCentavos', pacote.valor_total_centavos, 'formaPagamento', pacote.forma_pagamento, 'canceladoEm', pacote.cancelado_em),
            NULL::bytea
          FROM pacotes_sessao pacote CROSS JOIN contexto
          WHERE pacote.tenant_id = $1 AND pacote.paciente_id = $2
            AND pacote.pago_em IS NOT NULL AND $10::boolean
        )
        SELECT * FROM timeline
        WHERE ($3::timestamptz IS NULL
          OR data < $3::timestamptz
          OR (data = $3::timestamptz AND id < $4::text))
          AND ($5::text IS NULL OR tipo = $5::text)
          AND ($6::timestamptz IS NULL OR data >= $6::timestamptz)
          AND ($7::timestamptz IS NULL OR data <= $7::timestamptz)
          AND ($8::uuid IS NULL OR "responsavelId" = $8::uuid)
        ORDER BY data DESC, id DESC
        LIMIT $12
      `, [
      tenantId,
      pacienteId,
      opcoes.cursor?.data ?? null,
      opcoes.cursor?.id ?? null,
      opcoes.tipo ?? null,
      opcoes.inicio?.toISOString() ?? null,
      opcoes.fim?.toISOString() ?? null,
      opcoes.responsavelId ?? null,
      usuario.permissoes.includes('planos_alimentares.ler'),
      usuario.permissoes.includes('agenda.financeiro.ler'),
      usuario.permissoes.includes('comunicacoes.mensagens.ler'),
      opcoes.limite
    ]);

    return linhas.map((linha) => ({
      id: linha.id,
      tipo: linha.tipo,
      titulo: this.lerTituloTimeline(linha),
      data: new Date(linha.data),
      status: linha.status ?? undefined,
      origemId: linha.origemId ?? undefined,
      origem: linha.origem ?? undefined,
      responsavelId: linha.responsavelId ?? undefined,
      autorUsuarioId: linha.autorUsuarioId ?? undefined,
      metadados: linha.metadados ?? undefined
    }));
  }

  private async garantirLimitePermitido(tenantId: string, recurso: 'pacientes') {
    const limite = await this.portalCliente.checarLimite(tenantId, recurso);
    if (!limite.permitido) {
      throw new ForbiddenException(limite.mensagem ?? 'Limite do plano atingido para esta acao.');
    }
  }

  /**
   * Avaliacao antropometrica. Medidas e resultados sao append-only: o calculo e feito uma vez, na hora,
   * e gravado junto com o protocolo, a formula, o sexo e a idade usados. Ler o
   * historico nunca recalcula — se o dominio mudar amanha, o registro antigo
   * continua mostrando o numero que o profissional viu e assinou. A selecao de
   * compartilhamento e metadado separado e pode ser revogada.
   */
  async registrarAvaliacaoAntropometrica(
    tenantId: string,
    pacienteId: string,
    autorUsuarioId: string,
    dados: CriarAvaliacaoAntropometricaDto,
    usuario: UsuarioAutenticado
  ): Promise<AvaliacaoAntropometricaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const paciente = await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, true, 'escrita');
      // CL10 REV9: o contexto opcional não pode servir de bypass; autorização antecede replay.
      const idadeParaAutorizacao = idadeNaData(paciente.dataNascimento, dados.avaliadaEm ?? dataCivil(new Date()));
      if (dados.pediatrico || (idadeParaAutorizacao !== undefined && idadeParaAutorizacao < 20)) {
        if (usuario.papel !== 'Professional' || !usuario.permissoes.includes('pacientes.gerenciar') || usuario.tenantId !== tenantId || usuario.usuarioId !== autorUsuarioId) {
          throw new ForbiddenException('Escrita pediatrica exige profissional autorizado.');
        }
      }
      if ((dados.condicaoGestacional || dados.gestacao || dados.pediatrico) && !dados.chaveCriacao) throw new BadRequestException('Chave de confirmacao obrigatoria.');
      const repositorio = gerenciador.getRepository(AvaliacaoAntropometricaOrm);
      const fingerprint = fingerprintGestacional({ pacienteId,dados });
      if (dados.chaveCriacao) {
        await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`${tenantId}:${autorUsuarioId}:${dados.chaveCriacao}`]);
        const anterior = await repositorio.findOne({ where: { tenantId,autorUsuarioId,chaveCriacao: dados.chaveCriacao } });
        if (anterior) {
          const salvo = this.lerJsonCriptografado<{ _fingerprint?: string }>(anterior.medidasCriptografadas,{});
          if (anterior.pacienteId !== pacienteId || salvo._fingerprint !== fingerprint) throw new ConflictException('Chave usada para outro pedido.');
          return this.mapearAvaliacaoAntropometrica(anterior);
        }
      }
      const consultaId = await resolverConsultaOpcional(gerenciador, tenantId, pacienteId, dados.consultaId);

      const avaliadaEm = dados.avaliadaEm ?? dataCivil(new Date());
      if (!dataGestacionalValida(avaliadaEm) || avaliadaEm > dataCivil(new Date())) throw new BadRequestException('Data da avaliacao invalida ou futura.');
      const protocolo = dados.protocolo ?? 'nenhum';
      const idadeAnos = idadeNaData(dados.pediatrico?.nascimento ?? paciente.dataNascimento, avaliadaEm);
      const perfil = await gerenciador.getRepository(PerfilCadastroPacienteOrm).findOne({
        where: { tenantId, pacienteId }
      });
      let identificacao: { condicaoBiologica?: string } | undefined;
      try { identificacao = perfil?.identificacaoCriptografada ? JSON.parse(this.criptografia.descriptografar(perfil.identificacaoCriptografada)) as { condicaoBiologica?: string } : undefined; }
      catch { throw new ConflictException('Perfil indisponivel. Confira o cadastro antes de registrar.'); }
      const perfilGestante = identificacao?.condicaoBiologica === 'gestante';
      const condicao = dados.condicaoGestacional ?? (perfilGestante ? 'gestante' : identificacao?.condicaoBiologica && identificacao.condicaoBiologica !== 'nao_informada' ? 'nao_gestante' : 'nao_informada');
      if (dados.condicaoGestacional && identificacao?.condicaoBiologica && identificacao.condicaoBiologica !== 'nao_informada' && (dados.condicaoGestacional === 'gestante') !== perfilGestante && dados.confirmarDivergenciaPerfil !== true) throw new ConflictException('Confirme a divergencia com a condicao do cadastro.');
      if (dados.gestacao && condicao !== 'gestante') throw new BadRequestException('Contexto gestacional exige condicao gestante.');
      const contexto = dados.gestacao;
      if (contexto?.dias !== undefined && contexto.semanas === undefined) throw new BadRequestException('Dias exigem semanas gestacionais.');
      if (contexto?.dataFonteIdadeGestacional && (!dataGestacionalValida(contexto.dataFonteIdadeGestacional) || contexto.dataFonteIdadeGestacional > avaliadaEm)) throw new BadRequestException('Data da fonte gestacional invalida.');
      if (!!contexto?.gestacaoId !== !!contexto?.referenciaNumero) throw new BadRequestException('Gestacao e referencia devem ser informadas juntas.');
      let referencia: ReferenciaGestacional | undefined;
      if (contexto?.gestacaoId) {
        const episodio = await this.gestacoes.episodio(gerenciador,tenantId,pacienteId,contexto.gestacaoId,true);
        if (episodio.status !== 'ativa') throw new ConflictException('Gestacao encerrada. Reabra antes de registrar.');
        const atual = await this.gestacoes.referenciaAtual(gerenciador,episodio);
        if (atual.numero !== contexto.referenciaNumero) throw new ConflictException('Referencia mudou. Atualize e confira novamente.');
        referencia = atual.referencia;
        if (referencia.dataPeso && referencia.dataPeso > avaliadaEm) throw new BadRequestException('Peso de referencia posterior a avaliacao.');
      }
      if (dados.pediatrico && idadeAnos !== undefined && idadeAnos >= 20) throw new BadRequestException('Contexto pediatrico exige idade inferior a 20 anos.');
      if (dados.pediatrico?.nascimento && paciente.dataNascimento && dados.pediatrico.nascimento !== paciente.dataNascimento) throw new ConflictException('Nascimento diverge do cadastro. Confira antes de registrar.');
      if (dados.pediatrico && (dados.metricasCompartilhadasPortal?.length ?? 0) > 0) throw new BadRequestException('Acompanhamento pediatrico disponivel somente no console.');
      let pediatrico;
      if (dados.pediatrico) {
        try { pediatrico = registrarContextoPediatrico(dados.pediatrico, avaliadaEm, { pesoKg: dados.pesoKg, alturaCm: dados.alturaCm }); }
        catch { throw new BadRequestException('Contexto ou medidas pediatricas invalidos.'); }
      }
      const medidas: MedidasAntropometricas = {
        pesoKg: dados.pesoKg,
        alturaCm: dados.alturaCm,
        circunferencias: dados.circunferencias,
        dobras: dados.dobras
      };
      const resultado = calcularAntropometria({
        medidas, protocolo: pediatrico && (idadeAnos === undefined || idadeAnos < 18) ? 'nenhum' : protocolo, sexo: dados.sexo, idadeAnos,
        gestante: condicao === 'gestante'
      });

      resultado.pediatrico = pediatrico;
      if (pediatrico) resultado.avisos = resultado.avisos.filter(a => !['peso_fora_da_faixa','altura_fora_da_faixa','imc_fora_da_faixa_plausivel'].includes(a));
      if (pediatrico && dados.pesoKg !== undefined && dados.alturaCm !== undefined) {
        const imcFactual = dados.pesoKg / (dados.alturaCm / 100) ** 2;
        const imcArredondado = Math.round(imcFactual * 100) / 100;
        if (Number.isFinite(imcFactual) && Number.isFinite(imcArredondado)) resultado.imc = imcArredondado;
      }
      resultado.gestacional = calcularAntropometriaGestacional({ condicao,origemCondicao: dados.condicaoGestacional ? 'confirmada' : 'perfil_legado',idadeAnos,pesoKg: dados.pesoKg,contexto,referencia });
      const avaliacao = await repositorio.save(
        repositorio.create({
          tenantId,
          pacienteId,
          autorUsuarioId,
          gestacaoId: contexto?.gestacaoId,
          gestacaoReferenciaNumero: contexto?.referenciaNumero,
          chaveCriacao: dados.chaveCriacao,
          avaliadaEm,
          protocolo: resultado.protocoloAplicado,
          sexo: dados.sexo,
          idadeAnos,
          medidasCriptografadas: this.criptografia.criptografar(JSON.stringify({ ...medidas,...(dados.chaveCriacao ? { _fingerprint: fingerprint } : {}) })),
          resultadoCriptografado: this.criptografia.criptografar(JSON.stringify(resultado)),
          metricasCompartilhadasPortal: dados.metricasCompartilhadasPortal ?? [],
          formulaAplicada: resultado.formulaAplicada,
          observacoesCriptografadas: dados.observacoes?.trim()
            ? this.criptografia.criptografar(dados.observacoes.trim())
            : undefined,
          consultaId
        })
      );

      return this.mapearAvaliacaoAntropometrica(avaliacao);
    });
  }

  async listarAcompanhamentoPediatrico(tenantId: string, pacienteId: string, usuario: UsuarioAutenticado, pagina: { cursor?: string; limite?: number } = {}) {
    return this.executorTenant.executar(tenantId, async m => {
      await this.garantirPacienteExiste(m, tenantId, pacienteId, usuario);
      const limite = pagina.limite ?? 50;
      if (!Number.isInteger(limite) || limite < 1 || limite > 100) throw new BadRequestException('Limite invalido.');
      const repo = m.getRepository(AvaliacaoAntropometricaOrm);
      const qb = repo.createQueryBuilder('a').where('a.tenant_id = :tenantId and a.paciente_id = :pacienteId and a.excluida_em is null', { tenantId, pacienteId });
      if (pagina.cursor) {
        const ancora = await repo.findOne({ where: { id: pagina.cursor, tenantId, pacienteId } });
        if (!ancora) throw new BadRequestException('Cursor invalido.');
        qb.andWhere(`(a.avaliada_em,a.criado_em,a.id) < (select c.avaliada_em,c.criado_em,c.id from avaliacoes_antropometricas c where c.tenant_id = :tenantId and c.paciente_id = :pacienteId and c.id = :cursor)`, { cursor: pagina.cursor });
      }
      const linhas = await qb.orderBy('a.avaliada_em','DESC').addOrderBy('a.criado_em','DESC').addOrderBy('a.id','DESC').take(limite + 1).getMany();
      const examinadas = linhas.slice(0, limite);
      const itens = examinadas.flatMap(a => {
        const r = this.lerJsonCriptografado<{ pediatrico?: unknown } | null>(a.resultadoCriptografado, {}) ?? {};
        const snapshot = projetarPediatrico(r.pediatrico);
        return snapshot ? [{ id: a.id, snapshot }] : [];
      });
      return { itens, registrosExaminados: examinadas.length, itensExibidos: itens.length, temMaisHistorico: linhas.length > limite, proximoCursor: linhas.length > limite ? examinadas[examinadas.length - 1].id : undefined };
    });
  }

  async listarAvaliacoesAntropometricas(
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado,
    filtros?: ListarAvaliacoesAntropometricasDto
  ): Promise<SerieAntropometricaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario);
      const registros = await gerenciador.getRepository(AvaliacaoAntropometricaOrm).find({
        where: { tenantId, pacienteId, excluidaEm: IsNull() },
        order: { avaliadaEm: 'DESC', criadoEm: 'DESC' },
        take: 100
      });

      const avaliacoes = registros.map((registro) => this.mapearAvaliacaoAntropometrica(registro));
      const [atual, anterior] = avaliacoes;
      const deltaUltimas =
        atual && anterior
          ? compararAvaliacoes(
              { ...anterior.resultado, pesoKg: anterior.medidas.pesoKg },
              { ...atual.resultado, pesoKg: atual.medidas.pesoKg }
            )
          : [];

      let deltaSelecionado: SerieAntropometricaRespostaDto['deltaSelecionado'];
      if (filtros?.avaliacaoAnteriorId && filtros?.avaliacaoAtualId) {
        const anteriorSelecionada = avaliacoes.find((item) => item.id === filtros.avaliacaoAnteriorId);
        const atualSelecionada = avaliacoes.find((item) => item.id === filtros.avaliacaoAtualId);
        if (!anteriorSelecionada || !atualSelecionada) {
          throw new NotFoundException('Avaliacao antropometrica nao encontrada.');
        }
        deltaSelecionado = compararAvaliacoes(
          { ...anteriorSelecionada.resultado, pesoKg: anteriorSelecionada.medidas.pesoKg },
          { ...atualSelecionada.resultado, pesoKg: atualSelecionada.medidas.pesoKg }
        );
      }

      return { avaliacoes, deltaUltimas, ...(deltaSelecionado ? { deltaSelecionado } : {}) };
    });
  }

  /** Exclusao logica: registro errado sai da serie sem sumir do banco. */
  async excluirAvaliacaoAntropometrica(
    tenantId: string,
    pacienteId: string,
    avaliacaoId: string,
    usuario: UsuarioAutenticado
  ): Promise<{ id: string }> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const repositorio = gerenciador.getRepository(AvaliacaoAntropometricaOrm);
      const avaliacao = await repositorio.findOne({
        where: { id: avaliacaoId, tenantId, pacienteId, excluidaEm: IsNull() }
      });
      if (!avaliacao) throw new NotFoundException('Avaliacao antropometrica nao encontrada.');

      avaliacao.excluidaEm = new Date();
      await repositorio.save(avaliacao);
      return { id: avaliacao.id };
    });
  }

  async atualizarCompartilhamentoProgresso(
    tenantId: string,
    pacienteId: string,
    avaliacaoId: string,
    dados: AtualizarCompartilhamentoProgressoDto,
    usuario: UsuarioAutenticado
  ): Promise<AvaliacaoAntropometricaRespostaDto> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      const repositorio = gerenciador.getRepository(AvaliacaoAntropometricaOrm);
      const avaliacao = await repositorio.findOne({
        where: { id: avaliacaoId, tenantId, pacienteId, excluidaEm: IsNull() }
      });
      if (!avaliacao) throw new NotFoundException('Avaliacao antropometrica nao encontrada.');
      const resultadoSalvo = this.lerJsonCriptografado<{ pediatrico?: unknown } | null>(avaliacao.resultadoCriptografado, null);
      if (dados.metricasCompartilhadasPortal.length && (!resultadoSalvo || resultadoSalvo.pediatrico !== undefined)) throw new BadRequestException('Avaliacao pediatrica ou indisponivel nao pode ser compartilhada neste fluxo.');
      avaliacao.metricasCompartilhadasPortal = dados.metricasCompartilhadasPortal;
      return this.mapearAvaliacaoAntropometrica(await repositorio.save(avaliacao));
    });
  }

  private mapearAvaliacaoAntropometrica(
    avaliacao: AvaliacaoAntropometricaOrm
  ): AvaliacaoAntropometricaRespostaDto {
    return {
      id: avaliacao.id,
      pacienteId: avaliacao.pacienteId,
      avaliadaEm: avaliacao.avaliadaEm,
      protocolo: avaliacao.protocolo,
      sexo: avaliacao.sexo,
      idadeAnos: avaliacao.idadeAnos,
      medidas: (() => {
        const m = this.lerJsonCriptografado<MedidasAntropometricas>(avaliacao.medidasCriptografadas, {});
        return projetarMedidasAntropometricas(m);
      })(),
      resultado: projetarResultadoAntropometrico(this.lerJsonCriptografado(avaliacao.resultadoCriptografado, undefined)),
      metricasCompartilhadasPortal: avaliacao.metricasCompartilhadasPortal ?? [],
      formulaAplicada: avaliacao.formulaAplicada,
      observacoes: avaliacao.observacoesCriptografadas
        ? this.criptografia.descriptografar(avaliacao.observacoesCriptografadas)
        : undefined,
      consultaId: avaliacao.consultaId,
      criadoEm: avaliacao.criadoEm
    };
  }

  /**
   * Falha de descriptografia nao pode virar avaliacao vazia parecendo cadastro
   * incompleto: devolve o padrao com aviso explicito de registro ilegivel.
   */
  private lerJsonCriptografado<T>(conteudo: Buffer, padrao: T): T {
    try {
      return JSON.parse(this.criptografia.descriptografar(conteudo)) as T;
    } catch {
      return padrao;
    }
  }

  /**
   * CV-02a: arquivar e restaurar são escrita. A ficha só recebe 409 depois de achada no escopo
   * (carteira). R4-684-07: busca vazia encerra com o 404 da operação; o UPDATE só roda com a linha
   * já travada e validada.
   */
  private async exigirEscritaNaFichaLocalizada(
    gerenciador: EntityManager,
    escopo: FindOptionsWhere<PacienteOrm>,
    mensagemNaoEncontrado: string
  ) {
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      where: escopo,
      select: { id: true, statusCicloVida: true },
      lock: { mode: 'pessimistic_write' }
    });
    if (!paciente) throw new NotFoundException(mensagemNaoEncontrado);
    exigirFichaAceitaEscrita(paciente.statusCicloVida);
  }

  private async fichaAceitaEscritaSobLock(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado
  ): Promise<boolean> {
    try {
      await this.garantirPacienteExiste(gerenciador, tenantId, pacienteId, usuario, false, 'escrita');
      return true;
    } catch (erro) {
      if (erro instanceof ConflictException) return false;
      throw erro;
    }
  }

  private async garantirPacienteExiste(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario: UsuarioAutenticado,
    bloquear = false,
    finalidade: FinalidadeAcessoFicha = 'leitura'
  ) {
    return garantirEscopoPaciente(gerenciador, tenantId, pacienteId, usuario, bloquear, finalidade);
  }

  private async garantirProfissionalResponsavelExiste(
    gerenciador: EntityManager,
    tenantId: string,
    profissionalResponsavelId?: string
  ) {
    if (!profissionalResponsavelId) return;

    const profissional = await gerenciador.getRepository(ProfissionalOrm).findOne({
      where: { id: profissionalResponsavelId, tenantId, arquivadoEm: IsNull() }
    });

    if (!profissional) {
      throw new NotFoundException('Profissional responsavel nao encontrado.');
    }
  }

  private mapearEvolucao(evolucao: EvolucaoClinicaOrm): EvolucaoClinicaRespostaDto {
    return {
      id: evolucao.id,
      tenantId: evolucao.tenantId,
      pacienteId: evolucao.pacienteId,
      autorUsuarioId: evolucao.autorUsuarioId,
      titulo: this.lerTituloEvolucao(evolucao),
      conteudo: this.criptografia.descriptografar(evolucao.conteudoCriptografado),
      tipo: evolucao.tipo,
      visibilidade: evolucao.visibilidade,
      consultaId: evolucao.consultaId,
      criadoEm: evolucao.criadoEm,
      atualizadoEm: evolucao.atualizadoEm
    };
  }

  private mapearTarefa(tarefa: AcompanhamentoTarefaOrm): TarefaAcompanhamentoRespostaDto {
    return {
      id: tarefa.id,
      tenantId: tarefa.tenantId,
      pacienteId: tarefa.pacienteId,
      profissionalId: tarefa.profissionalId,
      titulo: this.lerTituloTarefa(tarefa),
      descricao: tarefa.descricaoCriptografada ? this.criptografia.descriptografar(tarefa.descricaoCriptografada) : undefined,
      categoria: tarefa.categoria,
      prioridade: tarefa.prioridade,
      status: tarefa.status,
      exibirNoProgresso: tarefa.exibirNoProgresso ?? false,
      vencimentoEm: tarefa.vencimentoEm,
      concluidoEm: tarefa.concluidoEm,
      criadoEm: tarefa.criadoEm,
      atualizadoEm: tarefa.atualizadoEm
    };
  }

  /**
   * Registro novo so tem `tituloCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `titulo` em claro. Ilegivel nao
   * derruba a evolucao, so troca o titulo por um aviso.
   */
  private lerTituloEvolucao(evolucao: EvolucaoClinicaOrm): string {
    if (evolucao.tituloCriptografado) {
      try {
        return this.criptografia.descriptografar(evolucao.tituloCriptografado);
      } catch {
        return 'Titulo ilegivel.';
      }
    }
    return evolucao.titulo ?? '';
  }

  /** Mesmo criterio de `lerTituloEvolucao`, para `acompanhamento_tarefas`. */
  private lerTituloTarefa(tarefa: AcompanhamentoTarefaOrm): string {
    if (tarefa.tituloCriptografado) {
      try {
        return this.criptografia.descriptografar(tarefa.tituloCriptografado);
      } catch {
        return 'Titulo ilegivel.';
      }
    }
    return tarefa.titulo ?? '';
  }

  private mapearContato(paciente: PacienteOrm): string | undefined {
    if (!paciente.contatoCriptografado) return undefined;
    const contato = this.criptografia.descriptografar(paciente.contatoCriptografado);
    try {
      const estruturado = JSON.parse(contato) as { email?: unknown; whatsapp?: unknown };
      if (typeof estruturado.email === 'string' && estruturado.email.trim()) return estruturado.email.trim().toLowerCase();
      if (typeof estruturado.whatsapp === 'string' && estruturado.whatsapp.trim()) return estruturado.whatsapp.replace(/\D/g, '');
      return undefined;
    } catch {
      return contato;
    }
  }

  private codificarCursorTimeline(cursor: CursorTimeline): string {
    return Buffer.from(JSON.stringify(cursor)).toString('base64url');
  }

  private decodificarCursorTimeline(cursor: string): CursorTimeline {
    try {
      const decodificado = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as Partial<CursorTimeline>;
      if (typeof decodificado.data !== 'string' || Number.isNaN(new Date(decodificado.data).getTime())) throw new Error('data');
      if (
        typeof decodificado.id !== 'string'
        || decodificado.id.length < 1
        || decodificado.id.length > 128
        || !/^[A-Za-z0-9:_-]+$/.test(decodificado.id)
      ) {
        throw new Error('id');
      }
      return { data: new Date(decodificado.data).toISOString(), id: decodificado.id };
    } catch {
      throw new BadRequestException('Cursor da timeline invalido.');
    }
  }

  /**
   * Projecao do resumo (Fase 264.2): parte da mesma fonte canonica que o
   * Historico (`selecionarEventosProntuarioCanonicos`) e enriquece, so na
   * application layer e so para os tipos que o resumo ja mostrava com detalhe
   * (consulta, formulario, resposta_formulario, checkin_rapido, mensagem),
   * usando as entidades que `obterProntuario` ja buscou -- nenhuma consulta
   * adicional ao banco. Evolucao clinica e tarefa de acompanhamento
   * permanecem sem `descricao`, pelo mesmo motivo de sempre: o resumo e uma
   * referencia, o conteudo clinico so e carregado quando a area especifica e
   * aberta.
   */
  private projetarEventosParaResumo(
    eventos: EventoProntuarioPacienteDto[],
    contexto: {
      consultasPorId: Map<string, AgendaConsultaOrm>;
      enviosPorId: Map<string, EnvioQuestionarioOrm>;
      respostasPorId: Map<string, RespostaCheckinOrm>;
      diariosPorId: Map<string, LogDiarioRapidoOrm>;
      mensagensPorId: Map<string, MensagemNotificacaoOrm>;
      questionariosPorId: Map<string, QuestionarioOrm>;
    }
  ): EventoProntuarioPacienteDto[] {
    return eventos.map((evento) => {
      switch (evento.tipo) {
        case 'consulta': {
          const consulta = contexto.consultasPorId.get(evento.id);
          return consulta ? { ...evento, descricao: consulta.local } : evento;
        }
        case 'formulario': {
          const envio = contexto.enviosPorId.get(evento.id);
          if (!envio) return evento;
          const tituloQuestionario = contexto.questionariosPorId.get(envio.questionarioId)?.titulo;
          return {
            ...evento,
            titulo: tituloQuestionario ?? evento.titulo,
            descricao: envio.expiraEm ? `Expira em ${envio.expiraEm.toISOString()}` : undefined
          };
        }
        case 'resposta_formulario': {
          const resposta = contexto.respostasPorId.get(evento.id);
          if (!resposta) return evento;
          const envio = contexto.enviosPorId.get(resposta.envioQuestionarioId);
          const tituloQuestionario = envio ? contexto.questionariosPorId.get(envio.questionarioId)?.titulo : undefined;
          return {
            ...evento,
            titulo: `Resposta de ${tituloQuestionario ?? 'formulario'}`,
            descricao: resposta.scoreFinal ? `Score final ${resposta.scoreFinal}` : undefined
          };
        }
        case 'checkin_rapido': {
          const diario = contexto.diariosPorId.get(evento.id);
          if (!diario) return evento;
          return {
            ...evento,
            titulo: this.tituloCheckinRapido(diario.tipo),
            descricao: this.descreverCheckinRapido(diario)
          };
        }
        case 'mensagem': {
          const mensagem = contexto.mensagensPorId.get(evento.id);
          if (!mensagem) return evento;
          return { ...evento, descricao: this.extrairTextoMensagem(mensagem) };
        }
        default:
          return evento;
      }
    });
  }

  private tituloCheckinRapido(tipo: LogDiarioRapidoOrm['tipo']): string {
    const titulos: Record<LogDiarioRapidoOrm['tipo'], string> = {
      refeicao: 'Registro de refeicao',
      humor: 'Registro de humor',
      agua: 'Registro de agua',
      atividade: 'Registro de atividade'
    };
    return titulos[tipo];
  }

  private descreverCheckinRapido(diario: LogDiarioRapidoOrm): string | undefined {
    const valor = this.lerValorDiario(diario);
    const detalhes = [
      typeof valor.humor === 'string' ? `Humor: ${valor.humor}` : undefined,
      typeof valor.adesaoPlano === 'number' ? `Adesao ao plano: ${valor.adesaoPlano}%` : undefined,
      typeof valor.sintomas === 'string' && valor.sintomas.trim() ? `Sintomas: ${valor.sintomas.trim()}` : undefined,
      typeof valor.observacoes === 'string' && valor.observacoes.trim() ? valor.observacoes.trim() : undefined
    ].filter((detalhe): detalhe is string => Boolean(detalhe));
    return detalhes.join(' - ') || undefined;
  }

  /**
   * So `evolucao_clinica` e `tarefa_acompanhamento` tem `tituloCriptografado`
   * na timeline (Fase B da criptografia residual, Fase 261); os demais tipos
   * de evento sempre trazem `titulo` em claro. Registro anterior a Fase B so
   * tem `titulo` em claro; ilegivel nao derruba a timeline inteira.
   */
  private lerTituloTimeline(linha: LinhaTimelinePaginada): string {
    if (linha.tituloCriptografado) {
      try {
        return this.criptografia.descriptografar(linha.tituloCriptografado);
      } catch {
        return 'Titulo ilegivel.';
      }
    }
    return linha.titulo ?? '';
  }

  /**
   * Registro novo so tem `valorCriptografado`; registro anterior a Fase B da
   * criptografia residual (Fase 261) so tem `valor` em claro. Ilegivel nao
   * derruba o prontuario, so esvazia o registro.
   */
  private lerValorDiario(diario: LogDiarioRapidoOrm): Record<string, unknown> {
    if (!diario.valorCriptografado) return diario.valor ?? {};
    try {
      return JSON.parse(this.criptografia.descriptografar(diario.valorCriptografado)) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  private extrairTextoMensagem(mensagem: MensagemNotificacaoOrm): string | undefined {
    const payload = mensagem.payload ?? {};
    const candidatos = [payload.texto, payload.mensagem, payload.body, payload.conteudo];
    const texto = candidatos.find((valor) => typeof valor === 'string' && valor.trim().length > 0);
    return typeof texto === 'string' ? texto : mensagem.erro;
  }
}
