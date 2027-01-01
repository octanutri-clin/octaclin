import { InjectQueue } from '@nestjs/bullmq';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Queue } from 'bullmq';
import { EntityManager, In, IsNull, JsonContains, MoreThanOrEqual, Not, QueryFailedError, Repository } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { OutboxEventoOrm } from '../../../infraestrutura/outbox/outbox-evento.orm';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { resolverProfissionalIdDoUsuario } from '../../../infraestrutura/seguranca/escopo-profissional';
import { UsuarioAutenticado } from '../../auth/dominio/usuario-autenticado';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { ProfissionalOrm } from '../../profissionais/infraestrutura/profissional.orm';
import { exigirFichaAceitaEscrita, fichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { lerReagendamentoAposFalta, prazoReagendamentoVencido } from '../../agenda/dominio/reagendamento-apos-falta';
import { PlanoAlimentarOrm } from '../../planos-alimentares/infraestrutura/plano-alimentar.orm';
import { EnvioMaterialPacienteOrm } from '../../materiais/infraestrutura/envio-material-paciente.orm';
import { OrigemLembreteAcompanhamento, validarOrigemLembreteAcompanhamento } from './validar-origem-lembrete-acompanhamento';
import {
  AssociarContatoWhatsappDto,
  CriarCanalNotificacaoDto,
  CriarTemplateMensagemDto,
  DispararMensagemDto,
  RegistrarNotaWhatsappDto
} from './dtos';
import { redisConfigurado } from './configuracao-redis';
import {
  canalAutorizado,
  dentroHorarioPermitido,
  interpretarPreferenciasComunicacao,
  normalizarDestino,
  preferenciasComunicacaoPadrao
} from '../dominio/preferencias-comunicacao';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { EVENTO_RETORNO, impedimentoRetorno } from '../dominio/politica-retorno';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { aplicarConteudoMensagem, comPayloadCompleto, lerPayloadMensagem } from './cripto-conteudo-mensagem';
import { TemplateMensagemOrm } from '../infraestrutura/template-mensagem.orm';
import { chaveMensagemSubstituta, revisaoTemplateMensagem } from '../dominio/revisao-mensagem';
import { avisoConsultaVigente, lerAvisoConsulta, TipoAvisoConsulta } from '../../agenda/dominio/aviso-consulta';
import { ultimaSaidaAvisoConsulta, ultimaSaidaDeOutroAvisoConsulta } from './saida-aviso-consulta';
import { semRastroDeProvedor } from './evidencia-provedor';
import {
  instalarTemplatesIniciaisNoTenant,
  TEMPLATES_INICIAIS_EMAIL,
  TEMPLATES_INICIAIS_WHATSAPP
} from './templates-iniciais';

export const FILA_NOTIFICACOES = 'notificacoes';

export type DecisaoConferenciaMensagem = {
  decisao: 'republicar' | 'substituir' | 'em_envio' | 'enviada' | 'obsoleto' | 'falha_preservada' | 'entrega_anterior';
  mensagemId: string;
  /** R4-691-46: em `entrega_anterior`, o elo da mesma cadeia que já saiu; `mensagemId` continua sendo o elo atual. */
  entregueId?: string;
  /** R4-691-32: em `republicar`, se a mensagem ainda aguarda envio ou se a última tentativa falhou. */
  situacao?: 'pendente' | 'falhou';
};
/** Rodada 25 (R4-691-49): o que a retomada explícita conseguiu fazer com o id pedido. */
export type ResultadoRetomadaNotificacao = 'retomada' | 'em_envio' | 'indisponivel';
const LIMITE_CADEIA_SUBSTITUTOS = 20;
// R4-691-34: voltas de getJob/getState para confirmar o job na fila diante da retenção concorrente.
const LIMITE_VOLTAS_PUBLICACAO = 3;

const CONSTRAINT_IDEMPOTENCIA_MENSAGEM = 'uq_mensagens_notificacao_tenant_chave_idempotencia';

/** A chave de idempotência já é de outra mensagem, gravada por outra operação. */
export function ehConflitoIdempotenciaMensagem(erro: unknown): boolean {
  if (!(erro instanceof QueryFailedError)) return false;
  const postgres = erro.driverError as { code?: string; constraint?: string } | undefined;
  return postgres?.code === '23505' && postgres.constraint === CONSTRAINT_IDEMPOTENCIA_MENSAGEM;
}
export const EVENTO_TEMPLATE_AUTOMACAO = 'automacao.regra.template';
const INTERVALO_MINIMO_LEMBRETE_MATERIAL_HORAS = 72;

export interface EntradaMensagemAutomacao {
  pacienteId: string;
  canalId: string;
  templateId: string;
  intervaloMinimoHoras: number;
  chaveIdempotencia: string;
  origemAcompanhamento?: OrigemLembreteAcompanhamento;
}

export type ResultadoMensagemAutomacao =
  | { status: 'enfileirada'; mensagemId: string }
  | { status: 'ignorada'; motivo: 'opt_out' | 'fora_horario_permitido' | 'limite_frequencia' | 'origem_indisponivel' | 'ficha_indisponivel' }
  | {
      status: 'indisponivel';
      motivo:
        | 'paciente_indisponivel'
        | 'canal_indisponivel'
        | 'template_indisponivel'
        | 'contato_ausente'
        | 'contato_ilegivel';
    };

/**
 * R4-788-21: de onde vem o destino do aviso. `da_ficha`: precisa continuar sendo o contato da ficha até sair, e a mensagem guarda
 * isso em `destinoDaFicha`. `livre`: foi informado no agendamento. `perdido`: a ficha tem outro contato, e nada é gravado.
 * `recusado` (R4-788-28): é o contato da ficha, mas o paciente recusa o canal; nada é gravado. `invalido` (R4-788-35): o valor informado
 * no agendamento não é um contato, e nada é gravado.
 */
export type OrigemDoDestino = 'da_ficha' | 'livre' | 'perdido' | 'recusado' | 'invalido';
type ConferenciaDeDestino = (gerenciador: EntityManager) => Promise<OrigemDoDestino>;
export class ContatoNaoConfirmado extends Error {
  constructor(readonly origem: 'perdido' | 'recusado' | 'invalido') { super(); }
}

/** Opção interna (nunca vem do DTO HTTP): exige que a ficha aceite escrita clínica. */
type OpcoesEscopoFicha = {
  exigirFichaAceitaEscrita?: boolean;
  /** CV-03 D6: quem grava mensagem trava a ficha e nunca a grava em ficha DELETED, inclusive nos fluxos de sistema. */
  criarMensagem?: boolean;
  reenvioExplicito?: boolean;
  fichaBloqueadaSemErro?: boolean;
  /** R4-711-03: o fluxo grava na propria ficha; trava FOR UPDATE em vez de FOR SHARE. */
  travarParaAtualizar?: boolean;
  /** R4-711-02: repeticao de chave no disparo manual passa pela ficha e pela carteira. */
  repeticaoNoEscopo?: boolean;
  /** CV-04 fatia 4a: grava na transação de quem chama, que já trava a ficha. */
  transacao?: EntityManager;
  /** R4-788-21: conferido com a ficha travada, na transação que grava a mensagem. */
  conferirDestino?: ConferenciaDeDestino;
};

/** R4-691-40: sinal interno de `dispararMensagemSistema`; nunca sai do serviço. */
class FichaIndisponivelParaAviso extends Error {}

/** R4-703-08: prazo da espera pelo Redis enquanto a linha da mensagem está travada. */
export const PRAZO_RECUPERACAO_FILA_MS = 5000;
const MENSAGEM_FILA_SEM_RESPOSTA = 'Fila indisponível; reprocesse para tentar de novo.';

/**
 * R4-703-10: além de rejeitar no prazo, entrega à operação um `conferirPrazo` que lança depois da expiração. A
 * operação o chama depois de cada leitura e antes de cada escrita, então nada novo sai depois do rollback.
 */
async function comPrazo<T>(
  operacao: (conferirPrazo: () => void) => Promise<T>, prazoMs: number, mensagem: string
): Promise<T> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  let expirado = false;
  const conferirPrazo = () => {
    if (expirado) throw new Error(mensagem);
  };
  const expirou = new Promise<never>((_, rejeitar) => {
    temporizador = setTimeout(() => {
      expirado = true;
      rejeitar(new Error(mensagem));
    }, prazoMs);
  });
  const emCurso = operacao(conferirPrazo);
  // A operação abandonada pode rejeitar depois do prazo; o erro dela já foi substituído pelo do prazo.
  emCurso.catch(() => undefined);
  try {
    return await Promise.race([emCurso, expirou]);
  } finally {
    clearTimeout(temporizador);
  }
}

@Injectable()
export class ServicoComunicacoes {
  constructor(
    private readonly executorTenant: ExecutorTenant,
    @InjectQueue(FILA_NOTIFICACOES) private readonly filaNotificacoes: Queue,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  async criarCanal(tenantId: string, dados: CriarCanalNotificacaoDto): Promise<CanalNotificacaoOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) =>
      gerenciador.getRepository(CanalNotificacaoOrm).save(
        gerenciador.getRepository(CanalNotificacaoOrm).create({
          tenantId,
          tipo: dados.tipo,
          nome: dados.nome,
          configuracao: dados.configuracao,
          ativo: dados.ativo ?? true
        })
      )
    );
  }

  /** Na transação de quem chama, quando informada (CV-04 fatia 4a); senão, em uma própria. */
  private noTenant<T>(tenantId: string, transacao: EntityManager | undefined, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
    return transacao ? operacao(transacao) : this.executorTenant.executar(tenantId, operacao);
  }

  async listarCanais(tenantId: string, transacao?: EntityManager): Promise<CanalNotificacaoOrm[]> {
    return this.noTenant(tenantId, transacao, (gerenciador) =>
      gerenciador.getRepository(CanalNotificacaoOrm).find({ where: { tenantId }, order: { nome: 'ASC' } })
    );
  }

  async criarTemplate(tenantId: string, dados: CriarTemplateMensagemDto): Promise<TemplateMensagemOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) =>
      gerenciador.getRepository(TemplateMensagemOrm).save(
        gerenciador.getRepository(TemplateMensagemOrm).create({
          tenantId,
          canal: dados.canal,
          codigoExterno: dados.codigoExterno,
          nome: dados.nome,
          conteudo: dados.conteudo,
          aprovado: dados.aprovado ?? false
        })
      )
    );
  }

  async listarTemplates(tenantId: string, transacao?: EntityManager): Promise<TemplateMensagemOrm[]> {
    return this.noTenant(tenantId, transacao, (gerenciador) =>
      gerenciador.getRepository(TemplateMensagemOrm).find({ where: { tenantId }, order: { nome: 'ASC' } })
    );
  }

  async instalarTemplatesIniciais(tenantId: string): Promise<{ criados: TemplateMensagemOrm[] }> {
    return this.executorTenant.executar(tenantId, (gerenciador) =>
      instalarTemplatesIniciaisNoTenant(gerenciador, tenantId)
    );
  }

  /** Envia aviso genérico após publicação, respeitando preferências e um canal externo por versão. */
  async processarAvisoPlanoPublicado(
    tenantId: string,
    dados: { pacienteId: string; planoId: string; versaoId: string }
  ): Promise<void> {
    const candidatos = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const planoVigente = await gerenciador.getRepository(PlanoAlimentarOrm).findOne({
        where: {
          id: dados.planoId,
          tenantId,
          pacienteId: dados.pacienteId,
          versaoPublicadaAtualId: dados.versaoId,
          arquivadoEm: IsNull()
        }
      });
      if (!planoVigente) return [];
      await instalarTemplatesIniciaisNoTenant(gerenciador, tenantId);
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { id: dados.pacienteId, tenantId }
      });
      if (!paciente) return [];
      let preferencias;
      try {
        preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
      } catch {
        return [];
      }
      const tipos: Array<'email' | 'whatsapp'> = preferencias.canalPreferido === 'email'
        ? ['email']
        : preferencias.canalPreferido === 'whatsapp'
          ? ['whatsapp']
          : ['email', 'whatsapp'];
      const [canais, templates] = await Promise.all([
        gerenciador.getRepository(CanalNotificacaoOrm).find({ where: { tenantId, ativo: true } }),
        gerenciador.getRepository(TemplateMensagemOrm).find({ where: { tenantId } })
      ]);
      return tipos.flatMap((tipo) => {
        if (!canalAutorizado(preferencias, tipo) || !preferencias.contatos[tipo]) return [];
        const canal = canais.find((item) => item.tipo === tipo);
        const codigo = tipo === 'email' ? 'octaclin_inicial_plano_publicado' : 'octaclin_plano_publicado';
        const template = templates.find((item) => item.canal === tipo && item.codigoExterno === codigo);
        if (!canal || !template || (tipo === 'whatsapp' && !template.aprovado)) return [];
        return [{ canal, template }];
      });
    });

    for (const { canal, template } of candidatos) {
      const resultado = await this.enfileirarMensagemAutomacao(tenantId, {
        pacienteId: dados.pacienteId,
        canalId: canal.id,
        templateId: template.id,
        intervaloMinimoHoras: 0,
        chaveIdempotencia: `plano-publicado:${dados.pacienteId}:${dados.versaoId}:${canal.tipo}`
      });
      if (resultado.status === 'enfileirada') return;
      if (resultado.status === 'ignorada') return;
      if (resultado.motivo !== 'canal_indisponivel' && resultado.motivo !== 'template_indisponivel' &&
          resultado.motivo !== 'contato_ausente') return;
    }
  }

  /** Revalida a leitura antes de gravar o aviso e seleciona no maximo um canal permitido. */
  async processarLembreteMaterialNaoVisualizado(
    tenantId: string,
    dados: { envioId: string; chaveIdempotencia: string }
  ): Promise<void> {
    const candidatos = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const envio = await gerenciador.getRepository(EnvioMaterialPacienteOrm).findOne({
        where: { id: dados.envioId, tenantId, status: 'enviado', visualizadoEm: IsNull() }
      });
      if (!envio) return [];

      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { id: envio.pacienteId, tenantId },
        // CV-04 fatia 2: o aviso do portal nasce aqui, já `enviado`, sem passar pelo processador de notificações.
        lock: { mode: 'pessimistic_read' }
      });
      if (!paciente || paciente.arquivadoEm || !fichaAceitaEscrita(paciente.statusCicloVida)) return [];

      const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
      const chavePortal = `${dados.chaveIdempotencia}:portal`;
      const avisoExistente = await repositorioMensagens.findOne({
        select: { id: true }, where: { tenantId, chaveIdempotencia: chavePortal }
      });
      if (!avisoExistente) {
        const aviso = repositorioMensagens.create({
          tenantId,
          pacienteId: paciente.id,
          canalId: undefined,
          templateId: undefined,
          status: 'enviado',
          categoria: 'administrativo',
          chaveIdempotencia: chavePortal,
          payload: {}
        } as Partial<MensagemNotificacaoOrm>);
        aplicarConteudoMensagem(aviso, {
          canal: 'portal',
          evento: 'material_nao_visualizado_portal',
          assunto: 'Material disponível no portal',
          texto: 'Um material educativo enviado pela equipe continua disponível no portal. Acesse a seção Materiais para consultá-lo. Se já o visualizou, você pode desconsiderar este aviso.'
        }, this.criptografia);
        await repositorioMensagens.save(aviso);
      }

      await instalarTemplatesIniciaisNoTenant(gerenciador, tenantId);
      let preferencias;
      try {
        preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
      } catch {
        return [];
      }
      const tipos: Array<'email' | 'whatsapp'> = preferencias.canalPreferido === 'email'
        ? ['email']
        : preferencias.canalPreferido === 'whatsapp'
          ? ['whatsapp']
          : ['email', 'whatsapp'];
      const [canais, templates] = await Promise.all([
        gerenciador.getRepository(CanalNotificacaoOrm).find({ where: { tenantId, ativo: true } }),
        gerenciador.getRepository(TemplateMensagemOrm).find({ where: { tenantId } })
      ]);
      return tipos.flatMap((tipo) => {
        if (!canalAutorizado(preferencias, tipo) || !preferencias.contatos[tipo]) return [];
        const canal = canais.find((item) => item.tipo === tipo);
        const codigo = tipo === 'email'
          ? 'octaclin_inicial_material_nao_visualizado'
          : 'octaclin_material_nao_visualizado';
        const template = templates.find((item) => item.canal === tipo && item.codigoExterno === codigo);
        if (!canal || !template || (tipo === 'whatsapp' && !template.aprovado)) return [];
        return [{ pacienteId: paciente.id, canal, template }];
      });
    });

    for (const { pacienteId, canal, template } of candidatos) {
      const resultado = await this.enfileirarMensagemAutomacao(tenantId, {
        pacienteId,
        canalId: canal.id,
        templateId: template.id,
        intervaloMinimoHoras: INTERVALO_MINIMO_LEMBRETE_MATERIAL_HORAS,
        chaveIdempotencia: `${dados.chaveIdempotencia}:${canal.tipo}`
      });
      if (resultado.status === 'enfileirada' || resultado.status === 'ignorada') return;
      if (resultado.motivo !== 'canal_indisponivel' && resultado.motivo !== 'template_indisponivel' &&
          resultado.motivo !== 'contato_ausente' && resultado.motivo !== 'paciente_indisponivel') return;
    }
  }

  /** Revalida a origem e escolhe no máximo um canal externo permitido. */
  async processarLembreteAcompanhamento(tenantId: string, origem: OrigemLembreteAcompanhamento): Promise<void> {
    const candidatos = await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const valido = await validarOrigemLembreteAcompanhamento(gerenciador, tenantId, origem);
      if (!valido) return [];
      const aviso = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        select: { id: true }, where: { tenantId, pacienteId: valido.pacienteId,
          chaveIdempotencia: `${origem.chaveIdempotencia}:portal` }
      });
      if (!aviso) return [];
      const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
        where: { id: valido.pacienteId, tenantId }
      });
      if (!paciente) return [];
      let preferencias;
      try {
        preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
      } catch { return []; }
      await instalarTemplatesIniciaisNoTenant(gerenciador, tenantId);
      const tipos: Array<'email' | 'whatsapp'> = preferencias.canalPreferido === 'email'
        ? ['email'] : preferencias.canalPreferido === 'whatsapp' ? ['whatsapp'] : ['email', 'whatsapp'];
      const [canais, templates] = await Promise.all([
        gerenciador.getRepository(CanalNotificacaoOrm).find({ where: { tenantId, ativo: true } }),
        gerenciador.getRepository(TemplateMensagemOrm).find({ where: { tenantId } })
      ]);
      return tipos.flatMap((tipo) => {
        if (!canalAutorizado(preferencias, tipo) || !preferencias.contatos[tipo]) return [];
        const codigo = tipo === 'email'
          ? origem.tipo === 'plano' ? 'octaclin_inicial_lembrete_plano' : 'octaclin_inicial_lembrete_tarefa'
          : origem.tipo === 'plano' ? 'octaclin_lembrete_plano' : 'octaclin_lembrete_tarefa';
        const canal = canais.find((item) => item.tipo === tipo);
        const template = templates.find((item) => item.canal === tipo && item.codigoExterno === codigo);
        if (!canal || !template || (tipo === 'whatsapp' && !template.aprovado)) return [];
        return [{ pacienteId: valido.pacienteId, canal, template }];
      });
    });
    for (const { pacienteId, canal, template } of candidatos) {
      const resultado = await this.enfileirarMensagemAutomacao(tenantId, {
        pacienteId, canalId: canal.id, templateId: template.id, intervaloMinimoHoras: 24,
        chaveIdempotencia: `${origem.chaveIdempotencia}:${canal.tipo}`, origemAcompanhamento: origem
      });
      if (resultado.status === 'enfileirada' || resultado.status === 'ignorada') return;
      if (resultado.motivo !== 'canal_indisponivel' && resultado.motivo !== 'template_indisponivel' &&
          resultado.motivo !== 'contato_ausente' && resultado.motivo !== 'paciente_indisponivel') return;
    }
  }

  async atualizarTemplate(
    tenantId: string,
    templateId: string,
    dados: CriarTemplateMensagemDto
  ): Promise<TemplateMensagemOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(TemplateMensagemOrm);
      const template = await repositorio.findOne({ where: { tenantId, id: templateId } });
      if (!template) throw new NotFoundException('Template de mensagem não encontrado.');
      if (template.canal !== dados.canal) throw new BadRequestException('O canal do template não pode ser alterado.');
      if ([...TEMPLATES_INICIAIS_EMAIL, ...TEMPLATES_INICIAIS_WHATSAPP]
        .some((inicial) => inicial.codigoExterno === template.codigoExterno)
        && template.codigoExterno !== dados.codigoExterno) {
        throw new BadRequestException('O código de um modelo inicial não pode ser alterado.');
      }

      const mudouConteudoExterno = template.canal === 'whatsapp' && (
        template.codigoExterno !== dados.codigoExterno ||
        JSON.stringify(template.conteudo) !== JSON.stringify(dados.conteudo)
      );
      template.codigoExterno = dados.codigoExterno;
      template.nome = dados.nome;
      template.conteudo = dados.conteudo;
      template.aprovado = mudouConteudoExterno ? false : (dados.aprovado ?? false);
      return repositorio.save(template);
    });
  }

  async listarMensagens(tenantId: string, usuario: UsuarioAutenticado): Promise<MensagemNotificacaoOrm[]> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      if (usuario.papel === 'Professional') {
        // R4-711-12: vínculo, carteira e estado precisam ser lidos com as mensagens na mesma consulta.
        const mensagens = await this.consultaMensagensDaEquipe(gerenciador, tenantId, usuario)
          .orderBy('mensagem.criadoEm', 'DESC')
          .limit(200)
          .getMany();
        return mensagens.map((mensagem) => comPayloadCompleto(mensagem, this.criptografia));
      }

      const mensagens = await gerenciador.getRepository(MensagemNotificacaoOrm).find({
        where: { tenantId },
        order: { criadoEm: 'DESC' },
        take: 200
      });
      const eliminados = await this.pacientesEliminados(gerenciador, tenantId, mensagens);
      return mensagens
        .filter((mensagem) => !mensagem.pacienteId || !eliminados.has(mensagem.pacienteId))
        .map((mensagem) => comPayloadCompleto(mensagem, this.criptografia));
    });
  }

  /** CV-02b lote 3: mensagem de ficha DELETED sai da listagem geral, como a ficha. */
  private async pacientesEliminados(
    gerenciador: EntityManager,
    tenantId: string,
    mensagens: MensagemNotificacaoOrm[]
  ): Promise<Set<string>> {
    const ids = [...new Set(mensagens.map((mensagem) => mensagem.pacienteId).filter((id): id is string => Boolean(id)))];
    if (!ids.length) return new Set();
    const pacientes = await gerenciador.getRepository(PacienteOrm).find({
      select: { id: true, statusCicloVida: true },
      where: { tenantId, id: In(ids), statusCicloVida: 'DELETED' }
    });
    return new Set(pacientes.filter((paciente) => paciente.statusCicloVida === 'DELETED').map((paciente) => paciente.id));
  }

  async obterMensagem(tenantId: string, mensagemId: string): Promise<MensagemNotificacaoOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const mensagem = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        where: { id: mensagemId, tenantId }
      });
      if (!mensagem) throw new NotFoundException('Mensagem de notificação não encontrada.');
      return comPayloadCompleto(mensagem, this.criptografia);
    });
  }

  private consultaMensagensDaEquipe(gerenciador: EntityManager, tenantId: string, usuario: UsuarioAutenticado) {
    const consulta = gerenciador.getRepository(MensagemNotificacaoOrm).createQueryBuilder('mensagem')
      .innerJoin(PacienteOrm, 'paciente',
        'paciente.id = mensagem.pacienteId AND paciente.tenantId = mensagem.tenantId AND paciente.statusCicloVida <> :eliminado',
        { eliminado: 'DELETED' })
      .where('mensagem.tenantId = :tenantId', { tenantId });
    if (usuario.papel === 'Professional') {
      consulta.innerJoin(ProfissionalOrm, 'profissional',
        'profissional.id = paciente.profissionalResponsavelId AND profissional.tenantId = paciente.tenantId ' +
        'AND profissional.usuarioId = :usuarioId AND profissional.arquivadoEm IS NULL',
        { usuarioId: usuario.usuarioId });
    }
    return consulta;
  }

  private async lerMensagemDaFicha(
    gerenciador: EntityManager, tenantId: string, mensagemId: string, pacienteId: string,
    usuario: UsuarioAutenticado, travarMensagem = false
  ) {
    const consulta = this.consultaMensagensDaEquipe(gerenciador, tenantId, usuario)
      .addSelect('paciente.statusCicloVida', 'estado_ficha')
      .andWhere('mensagem.id = :mensagemId AND mensagem.pacienteId = :pacienteId', { mensagemId, pacienteId });
    if (travarMensagem) consulta.setLock('pessimistic_read', undefined, ['mensagem']);
    const { entities: [mensagem], raw: [ficha] } =
      await consulta.getRawAndEntities<{ estado_ficha: PacienteOrm['statusCicloVida'] }>();
    if (!mensagem) throw new NotFoundException('Paciente não encontrado.');
    return { mensagem, estadoFicha: ficha?.estado_ficha };
  }

  /** R4-711-10/11: no HTTP, só uma ficha ainda apta pode recuperar a publicação de uma mensagem sua. */
  async concluirDisparoManual(
    tenantId: string, mensagemId: string, pacienteId: string, usuario: UsuarioAutenticado
  ): Promise<MensagemNotificacaoOrm> {
    const ler = (gerenciador: EntityManager) => this.lerMensagemDaFicha(gerenciador, tenantId, mensagemId, pacienteId, usuario);
    const { mensagem, estadoFicha } = await this.executorTenant.executar(tenantId, ler);
    if (!fichaAceitaEscrita(estadoFicha) || !redisConfigurado()) {
      return comPayloadCompleto(mensagem, this.criptografia);
    }

    // R4-711-16: sondagem sem locks. A recuperação só trava as linhas se o job estiver ausente ou incerto.
    const prazo = this.prazoRecuperacaoFilaMs ?? PRAZO_RECUPERACAO_FILA_MS;
    const inicioSondagem = performance.now();
    const { estado } = await comPrazo(
      (conferirPrazo) => this.lerJobNotificacao(`mensagem-${mensagemId}`, conferirPrazo),
      prazo,
      MENSAGEM_FILA_SEM_RESPOSTA
    );
    const prazoRestante = prazo - (performance.now() - inicioSondagem);
    const somenteLeitura = estado === 'unknown'
      ? await this.recuperarPublicacaoManual(tenantId, mensagemId, pacienteId, usuario, prazoRestante)
      : undefined;
    // Depois de consultar a fila, releia o estado persistido com a mesma prova de acesso.
    const resposta = somenteLeitura ?? (await this.executorTenant.executar(tenantId, ler)).mensagem;
    return comPayloadCompleto(resposta, this.criptografia);
  }

  private async recuperarPublicacaoManual(
    tenantId: string, mensagemId: string, pacienteId: string, usuario: UsuarioAutenticado, prazo: number
  ): Promise<MensagemNotificacaoOrm | undefined> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      // Trave a ficha antes da mensagem, na mesma ordem da associação de WhatsApp.
      const ficha = await gerenciador.getRepository(PacienteOrm).findOne({
        select: { id: true, statusCicloVida: true },
        where: { id: pacienteId, tenantId, statusCicloVida: Not('DELETED') },
        lock: { mode: 'pessimistic_read' }
      });
      if (!ficha) throw new NotFoundException('Paciente não encontrado.');
      const podePublicar = fichaAceitaEscrita(ficha.statusCicloVida);
      const { mensagem } = await this.lerMensagemDaFicha(gerenciador, tenantId, mensagemId, pacienteId, usuario, podePublicar);
      if (!podePublicar) return mensagem;

      if (prazo <= 0) throw new Error(MENSAGEM_FILA_SEM_RESPOSTA);
      await comPrazo(
        (conferirPrazo) => this.enfileirarNotificacao(tenantId, mensagemId, false, conferirPrazo),
        prazo,
        MENSAGEM_FILA_SEM_RESPOSTA
      );
      return undefined;
    });
  }

  async associarContatoWhatsapp(
    tenantId: string,
    dados: AssociarContatoWhatsappDto,
    usuario: UsuarioAutenticado
  ) {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorioPacientes = gerenciador.getRepository(PacienteOrm);
      const contatoNormalizado = this.normalizarTelefone(dados.contato);
      if (!contatoNormalizado) throw new BadRequestException('Contato WhatsApp inválido.');

      // R4-711-08: primeiro o escopo (sem trava) e as fichas envolvidas; depois as travas na ordem crescente de id,
      // a mesma em qualquer operacao, para que duas associacoes ao mesmo contato nao travem em ordem inversa.
      const escopo = await this.obterPacienteNoEscopo(gerenciador, tenantId, dados.pacienteId, usuario);
      const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
      const lerCandidatas = async () => (await repositorioMensagens.find({
        where: { tenantId },
        order: { criadoEm: 'DESC' },
        take: 200
      })).filter(
        (mensagem) =>
          this.mensagemPertenceAoContatoWhatsapp(mensagem, contatoNormalizado) &&
          (!escopo.profissionalId || !mensagem.pacienteId || mensagem.pacienteId === escopo.paciente.id)
      );
      const outrasFichas = [...new Set((await lerCandidatas())
        .map((mensagem) => mensagem.pacienteId)
        .filter((id): id is string => Boolean(id) && id !== escopo.paciente.id))];

      // CV-02b lote 3: associar contato grava na ficha (FOR UPDATE) e nas mensagens dela.
      // R4-711-01: mensagem ligada a outra ficha so muda de dono se aquela ficha aceitar escrita (travada na mesma
      // transacao). R4-788-21: FOR NO KEY UPDATE, para esperar quem estiver gravando uma mensagem nela (FOR SHARE) e, na releitura,
      // levar essa mensagem junto. DELETED, DELETION_PENDING ou ficha sumida ficam como estao.
      let destino: Awaited<ReturnType<typeof this.obterPacienteNoEscopo>> | undefined;
      const outrasAceitas = new Set<string>();
      for (const id of [escopo.paciente.id, ...outrasFichas].sort()) {
        if (id === escopo.paciente.id) {
          destino = await this.obterPacienteNoEscopo(
            gerenciador,
            tenantId,
            dados.pacienteId,
            usuario,
            { exigirFichaAceitaEscrita: true, travarParaAtualizar: true }
          );
          continue;
        }
        const [outra] = (await repositorioPacientes.find({
          select: { id: true, statusCicloVida: true },
          where: { tenantId, id: In([id]) },
          lock: { mode: 'for_no_key_update' }
        })).filter((ficha) => ficha.id === id);
        if (outra && fichaAceitaEscrita(outra.statusCicloVida)) outrasAceitas.add(id);
      }
      if (!destino) throw new NotFoundException('Paciente não encontrado.');
      const { paciente } = destino;

      // Releitura sob as travas: mensagem ligada a uma ficha que esta transacao nao travou fica com o dono atual.
      const mensagensAssociadas = (await lerCandidatas()).filter(
        (mensagem) => !mensagem.pacienteId || mensagem.pacienteId === paciente.id || outrasAceitas.has(mensagem.pacienteId)
      );

      const contatoPacienteAtualizado = Boolean(dados.atualizarContatoPaciente && !paciente.contatoCriptografado);
      if (contatoPacienteAtualizado) {
        paciente.contatoCriptografado = this.criptografia.criptografar(dados.contato);
        paciente.buscaHashes = this.criptografia.gerarHashesBuscaPii(tenantId, [
          this.criptografia.descriptografar(paciente.nomeCriptografado),
          dados.contato
        ]);
        await repositorioPacientes.save(paciente);
      }

      const metadadosAssociacao = JSON.stringify({
        contatoAssociadoManualmente: true,
        contatoAssociadoEm: new Date().toISOString()
      });
      let mensagensAtualizadas = 0;
      // Após os locks das fichas, trave as mensagens na mesma ordem em todas as associações.
      for (const mensagem of mensagensAssociadas.sort((a, b) => a.id.localeCompare(b.id))) {
        const vinculoRelido = { tenantId, id: mensagem.id, pacienteId: mensagem.pacienteId ?? IsNull() };
        // R4-711-09/15: confira o vínculo e o contato atuais, inclusive quando o webhook atualiza o destinatário.
        const atual = await repositorioMensagens.findOne({
          select: { id: true, canalId: true, payload: true },
          where: vinculoRelido,
          lock: { mode: 'pessimistic_write' }
        });
        if (!atual || !this.mensagemPertenceAoContatoWhatsapp(atual, contatoNormalizado)) continue;

        const { affected } = await repositorioMensagens.createQueryBuilder()
          .update()
          .set({
            pacienteId: paciente.id,
            payload: () => '"payload" || CAST(:metadadosAssociacao AS jsonb)'
          })
          .where(vinculoRelido)
          .setParameter('metadadosAssociacao', metadadosAssociacao)
          .execute();
        mensagensAtualizadas += affected ?? 0;
      }

      return {
        pacienteId: paciente.id,
        contato: dados.contato,
        mensagensAtualizadas,
        contatoPacienteAtualizado
      };
    });
  }

  async registrarNotaWhatsapp(
    tenantId: string,
    dados: RegistrarNotaWhatsappDto,
    usuario: UsuarioAutenticado
  ): Promise<MensagemNotificacaoOrm> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const texto = dados.texto.trim();
      if (!texto) throw new BadRequestException('Nota interna não pode ficar vazia.');

      if (dados.pacienteId) {
        // CV-02b lote 3: nota ligada a paciente e escrita na ficha.
        await this.obterPacienteNoEscopo(gerenciador, tenantId, dados.pacienteId, usuario, { exigirFichaAceitaEscrita: true });
      }

      const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
      const nota = repositorioMensagens.create({
        tenantId,
        pacienteId: dados.pacienteId,
        status: 'nota'
      });
      aplicarConteudoMensagem(
        nota,
        {
          origem: 'whatsapp',
          direcao: 'nota',
          tipo: 'nota_interna',
          contato: dados.contato,
          texto,
          statusAtendimento: dados.statusAtendimento,
          registradoEm: new Date().toISOString()
        },
        this.criptografia
      );

      return comPayloadCompleto(await repositorioMensagens.save(nota), this.criptografia);
    });
  }

  async dispararMensagem(
    tenantId: string,
    dados: DispararMensagemDto,
    usuario: UsuarioAutenticado
  ): Promise<MensagemNotificacaoOrm> {
    // CV-02b lote 3: disparo manual da equipe segue a mesma regra do documento clinico.
    return this.dispararMensagemNoEscopo(tenantId, dados, usuario, { exigirFichaAceitaEscrita: true, repeticaoNoEscopo: true });
  }

  /**
   * CV-02b (R4-688-03): envio de documento clinico. Mesmo escopo do disparo manual, mas a ficha
   * e lida sem DELETED, travada FOR SHARE e precisa aceitar escrita (409 em DELETION_PENDING)
   * na mesma transacao que grava a mensagem e a outbox. Nao e exposto por HTTP.
   */
  async dispararMensagemDocumentoClinico(
    tenantId: string,
    dados: DispararMensagemDto,
    usuario: UsuarioAutenticado
  ): Promise<MensagemNotificacaoOrm> {
    return this.dispararMensagemNoEscopo(tenantId, dados, usuario, { exigirFichaAceitaEscrita: true });
  }

  /**
   * Uso exclusivo de fluxos internos que ja validaram o recurso de origem
   * (agenda, documentos e automacoes). Endpoints HTTP nunca devem chamar este
   * metodo, porque ele opera no escopo integral do tenant.
   *
   * CV-04 fatia 2 (estende o R4-691-40 a todo chamador de sistema): a ficha e lida sem DELETED e travada em FOR SHARE
   * na transacao que grava a mensagem e a outbox, ate o commit. Ficha que nao aceita escrita (DELETION_PENDING, DELETED
   * ou ausente) devolve `null`, sem gravar nada: para quem chama e "nada a enviar", nao erro.
   * R4-701-01: o `null` e o FOR SHARE valem para a tentativa de criacao. Com `chaveIdempotencia` ja usada, a mensagem
   * existente volta antes de ler a ficha (tambem na recuperacao de conflito de unicidade), sem gravar nada. O
   * processador de notificacoes rele a ficha antes do envio.
   */
  async dispararMensagemSistema(
    tenantId: string,
    dados: DispararMensagemDto,
    opcoes: Pick<OpcoesEscopoFicha, 'reenvioExplicito' | 'transacao' | 'conferirDestino'> = {}
  ): Promise<MensagemNotificacaoOrm | null> {
    try {
      // R4-691-39: só o reprocessamento explícito da agenda marca a mensagem; o worker não a suprime por entrega anterior.
      return await this.dispararMensagemNoEscopo(tenantId, dados, undefined, {
        reenvioExplicito: opcoes.reenvioExplicito === true,
        exigirFichaAceitaEscrita: true,
        fichaBloqueadaSemErro: true,
        transacao: opcoes.transacao,
        conferirDestino: opcoes.conferirDestino
      });
    } catch (erro) {
      if (erro instanceof FichaIndisponivelParaAviso) return null;
      throw erro;
    }
  }

  /**
   * R4-691-40: avisos da agenda (agendamento, cancelamento e reprocessamento). Mesmo caminho e mesma garantia de
   * `dispararMensagemSistema`; `null` é "nada a avisar" (`ficha_indisponivel`). Mensagem devolvida não autoriza
   * publicar: a agenda confere a ficha de novo antes de publicar (R4-701-01).
   *
   * CV-04 fatia 4a: com `transacao`, a mensagem e a outbox entram na transação que grava a consulta e só existem se ela
   * for confirmada. Quem chama abre um savepoint: qualquer erro aqui deixa a transação inutilizável até voltar a ele. A
   * mensagem devolvida é sempre nova; chave já usada é erro (`ehConflitoIdempotenciaMensagem`).
   */
  async dispararAvisoAgenda(
    tenantId: string,
    dados: DispararMensagemDto,
    opcoes: Pick<OpcoesEscopoFicha, 'reenvioExplicito' | 'transacao' | 'conferirDestino'> = {}
  ): Promise<MensagemNotificacaoOrm | null> {
    return this.dispararMensagemSistema(tenantId, dados, opcoes);
  }

  /**
   * Caminho fechado das automacoes genericas. Idempotencia, politicas do
   * paciente, limite de frequencia, mensagem e outbox compartilham a mesma
   * transacao. O advisory lock impede duas regras concorrentes de furarem o
   * limite do mesmo paciente/canal.
   */
  async enfileirarMensagemAutomacao(
    tenantId: string,
    dados: EntradaMensagemAutomacao,
    agora = new Date()
  ): Promise<ResultadoMensagemAutomacao> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [
        `automacao-comunicacao:${tenantId}:${dados.pacienteId}:${dados.canalId}`
      ]);

      const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
      const existente = await repositorioMensagens.findOne({
        select: { id: true },
        where: { tenantId, chaveIdempotencia: dados.chaveIdempotencia }
      });
      if (existente) return { status: 'enfileirada', mensagemId: existente.id };

      if (dados.origemAcompanhamento) {
        const origem = await validarOrigemLembreteAcompanhamento(gerenciador, tenantId, dados.origemAcompanhamento, agora);
        if (!origem || origem.pacienteId !== dados.pacienteId) return { status: 'ignorada', motivo: 'origem_indisponivel' };
      }

      const [paciente, canal, template] = await Promise.all([
        gerenciador.getRepository(PacienteOrm).findOne({
          where: { id: dados.pacienteId, tenantId },
          // CV-04 fatia 2: a ficha fica travada até o commit da mensagem e da outbox.
          lock: { mode: 'pessimistic_read' }
        }),
        gerenciador.getRepository(CanalNotificacaoOrm).findOne({
          where: { id: dados.canalId, tenantId, ativo: true }
        }),
        gerenciador.getRepository(TemplateMensagemOrm).findOne({
          where: { id: dados.templateId, tenantId }
        })
      ]);

      if (!paciente) return { status: 'indisponivel', motivo: 'paciente_indisponivel' };
      if (!fichaAceitaEscrita(paciente.statusCicloVida)) return { status: 'ignorada', motivo: 'ficha_indisponivel' };
      if (!canal || (canal.tipo !== 'email' && canal.tipo !== 'whatsapp')) {
        return { status: 'indisponivel', motivo: 'canal_indisponivel' };
      }
      if (!template || template.canal !== canal.tipo || (canal.tipo === 'whatsapp' && !template.aprovado)) {
        return { status: 'indisponivel', motivo: 'template_indisponivel' };
      }

      let preferencias;
      try {
        preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
      } catch {
        return { status: 'indisponivel', motivo: 'contato_ilegivel' };
      }

      if (!canalAutorizado(preferencias, canal.tipo)) {
        return { status: 'ignorada', motivo: 'opt_out' };
      }
      if (!dentroHorarioPermitido(agora, preferencias.horarioPermitido)) {
        return { status: 'ignorada', motivo: 'fora_horario_permitido' };
      }

      const destino = preferencias.contatos[canal.tipo];
      if (!destino) return { status: 'indisponivel', motivo: 'contato_ausente' };

      const criadoDepoisDe = new Date(agora.getTime() - dados.intervaloMinimoHoras * 60 * 60 * 1000);
      const recente = await repositorioMensagens.findOne({
        select: { id: true },
        where: {
          tenantId,
          pacienteId: dados.pacienteId,
          canalId: dados.canalId,
          status: In(['pendente', 'processando', 'enviado']),
          payload: JsonContains({ evento: EVENTO_TEMPLATE_AUTOMACAO }),
          criadoEm: MoreThanOrEqual(criadoDepoisDe)
        }
      });
      if (recente) return { status: 'ignorada', motivo: 'limite_frequencia' };

      const mensagem = await this.persistirMensagem(
        gerenciador,
        tenantId,
        dados.pacienteId,
        canal,
        template,
        { destino, evento: EVENTO_TEMPLATE_AUTOMACAO,
          ...(dados.origemAcompanhamento ? { origemAcompanhamento: dados.origemAcompanhamento } : {}) },
        dados.chaveIdempotencia,
        'administrativo'
      );
      return { status: 'enfileirada', mensagemId: mensagem.id };
    });
  }

  /**
   * `chaveIdempotencia` e opcional: chamadores que nao a informam mantem o
   * comportamento antigo (sempre cria). Quando informada, um retry de HTTP ou
   * duplo clique na mesma chave retorna a mensagem ja criada em vez de
   * disparar um segundo envio. O indice unico parcial
   * `uq_mensagens_notificacao_tenant_chave_idempotencia` e quem garante isso
   * sob concorrencia -- a checagem previa aqui e so o caminho feliz sem round
   * trip extra ao banco.
   */
  private async dispararMensagemNoEscopo(
    tenantId: string,
    dados: DispararMensagemDto,
    usuario?: UsuarioAutenticado,
    opcoes: OpcoesEscopoFicha = {}
  ): Promise<MensagemNotificacaoOrm> {
    const chaveIdempotencia = dados.chaveIdempotencia?.trim() || undefined;

    // R4-788-09: na transação de quem chama, só uma mensagem nova é devolvida. Quem chama já procurou a chave; achar aqui a
    // de outra operação e devolvê-la a faria passar por nova, sem conferência. O índice único acusa a corrida.
    if (chaveIdempotencia && !opcoes.transacao) {
      const existente = await this.buscarMensagemPorChaveIdempotencia(tenantId, chaveIdempotencia);
      if (existente) return this.repeticaoNoEscopo(tenantId, existente, dados, usuario, opcoes);
    }

    try {
      return await this.criarMensagemNoEscopo(tenantId, dados, chaveIdempotencia, usuario, opcoes);
    } catch (erro) {
      // Dentro da transação de quem chama, o conflito já a interrompeu: não dá para reler aqui.
      if (opcoes.transacao || !chaveIdempotencia || !ehConflitoIdempotenciaMensagem(erro)) throw erro;
      const existente = await this.buscarMensagemPorChaveIdempotencia(tenantId, chaveIdempotencia);
      if (!existente) throw erro;
      return this.repeticaoNoEscopo(tenantId, existente, dados, usuario, opcoes);
    }
  }

  /**
   * R4-711-02: no disparo manual, a chave repetida so devolve a mensagem se ela for da mesma ficha, a ficha nao
   * estiver DELETED e estiver na carteira de quem chama. E leitura: DELETION_PENDING devolve a existente.
   */
  private async repeticaoNoEscopo(
    tenantId: string,
    existente: MensagemNotificacaoOrm,
    dados: DispararMensagemDto,
    usuario: UsuarioAutenticado | undefined,
    opcoes: OpcoesEscopoFicha
  ): Promise<MensagemNotificacaoOrm> {
    if (!opcoes.repeticaoNoEscopo) return existente;
    if (!usuario) throw new NotFoundException('Paciente não encontrado.');
    return this.executorTenant.executar(tenantId, async (gerenciador) =>
      (await this.lerMensagemDaFicha(gerenciador, tenantId, existente.id, dados.pacienteId, usuario)).mensagem);
  }

  private async buscarMensagemPorChaveIdempotencia(
    tenantId: string,
    chaveIdempotencia: string
  ): Promise<MensagemNotificacaoOrm | null> {
    return this.executorTenant.executar(tenantId, (gerenciador) =>
      gerenciador.getRepository(MensagemNotificacaoOrm).findOne({ where: { tenantId, chaveIdempotencia } })
    );
  }

  private async criarMensagemNoEscopo(
    tenantId: string,
    dados: DispararMensagemDto,
    chaveIdempotencia: string | undefined,
    usuario?: UsuarioAutenticado,
    opcoes: OpcoesEscopoFicha = {}
  ): Promise<MensagemNotificacaoOrm> {
    return this.noTenant(tenantId, opcoes.transacao, async (gerenciador) => {
      if (dados.payload.evento === 'agenda.consulta.lembrete' && chaveIdempotencia?.startsWith('agenda-followup:')) {
        await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`followup-padrao:${tenantId}`]);
        const novoMotor = await gerenciador.query('select 1 from politicas_followup_agenda where tenant_id = $1 and consulta_id is null limit 1', [tenantId]);
        if (novoMotor.length) throw new ConflictException('Calendário configurável já assumiu os lembretes desta clínica.');
      }
      const canal = await gerenciador.getRepository(CanalNotificacaoOrm).findOne({
        where: { id: dados.canalId, tenantId, ativo: true }
      });
      if (!canal) throw new NotFoundException('Canal de notificação não encontrado ou inativo.');

      const template = await gerenciador.getRepository(TemplateMensagemOrm).findOne({
        where: { id: dados.templateId, tenantId }
      });
      if (!template) throw new NotFoundException('Template de mensagem não encontrado.');
      if (template.canal !== canal.tipo) throw new BadRequestException('Template incompatível com o canal.');
      if (canal.tipo === 'whatsapp' && !template.aprovado) {
        throw new BadRequestException('Templates WhatsApp devem estar aprovados antes do disparo.');
      }

      const { paciente } = await this.obterPacienteNoEscopo(
        gerenciador,
        tenantId,
        dados.pacienteId,
        usuario,
        { ...opcoes, criarMensagem: true }
      );

      // A decisao humana autoriza apenas o fluxo; preferencias e janela podem mudar
      // entre a aprovacao e a gravacao atomica da mensagem/outbox.
      let payload = dados.payload;
      const origemDoDestino = await opcoes.conferirDestino?.(gerenciador);
      if (origemDoDestino === 'perdido' || origemDoDestino === 'recusado' || origemDoDestino === 'invalido') throw new ContatoNaoConfirmado(origemDoDestino);
      if (origemDoDestino === 'da_ficha') payload = { ...payload, destinoDaFicha: true };
      if (dados.payload.evento === EVENTO_RETORNO) {
        await gerenciador.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`retorno:${tenantId}:${dados.pacienteId}`]);
        const impedimento = await impedimentoRetorno(gerenciador, tenantId, dados.pacienteId);
        if (impedimento) throw new ConflictException(impedimento);
        if ((canal.tipo !== 'email' && canal.tipo !== 'whatsapp') ||
            template.conteudo?.evento !== EVENTO_RETORNO || paciente.arquivadoEm ||
            ['inativo', 'pausado', 'encerrado', 'fechado'].includes(paciente.statusAdesao)) {
          throw new ConflictException('Contato de retorno indisponível.');
        }
        const preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
        const destino = preferencias.contatos[canal.tipo];
        if (!canalAutorizado(preferencias, canal.tipo) || !destino ||
            !dentroHorarioPermitido(new Date(), preferencias.horarioPermitido)) {
          throw new ConflictException('Contato de retorno fora das preferencias do paciente.');
        }
        payload = { ...dados.payload, destino };
      }
      if (dados.payload.evento === 'agenda.consulta.reagendamento_proativo') {
        const consultaId = dados.payload.consultaId;
        const consulta = typeof consultaId === 'string'
          ? await gerenciador.getRepository(AgendaConsultaOrm).findOne({
              where: { id: consultaId, tenantId, pacienteId: dados.pacienteId, status: 'falta' }
            }) : null;
        const decisao = lerReagendamentoAposFalta(consulta?.payload);
        if (!consulta || decisao?.estado !== 'aprovado' || prazoReagendamentoVencido(consulta.fimEm, new Date()) || consulta.fimEm > new Date()) {
          throw new ConflictException('Contato para reagendamento sem aprovação válida.');
        }
        const retorno = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
          where: { tenantId, pacienteId: dados.pacienteId, status: In(['agendada', 'reagendada']), inicioEm: MoreThanOrEqual(new Date()) }
        });
        if (retorno) throw new ConflictException('Paciente já possui consulta futura.');
        if ((canal.tipo !== 'email' && canal.tipo !== 'whatsapp') ||
            template.conteudo?.evento !== dados.payload.evento ||
            paciente.arquivadoEm ||
            ['inativo', 'pausado', 'encerrado', 'fechado'].includes(paciente.statusAdesao)) {
          throw new ConflictException('Contato para reagendamento indisponível.');
        }
        const preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
        const destino = preferencias.contatos[canal.tipo];
        if (!canalAutorizado(preferencias, canal.tipo) || !destino ||
            !dentroHorarioPermitido(new Date(), preferencias.horarioPermitido)) {
          throw new ConflictException('Contato para reagendamento fora das preferencias do paciente.');
        }
        payload = { ...dados.payload, destino };
      }

      // Opt-out so e checado no disparo manual (`usuario` presente): chamadas de
      // sistema (`dispararMensagemSistema`, lembretes/recall) ja consultam a
      // preferencia do paciente antes de chegar aqui, com sua propria logica de
      // "ignorado" -- checar de novo aqui duplicaria a regra com semantica
      // diferente (uma decide nao enviar, a outra bloquearia com erro).
      if (usuario && !dados.ignorarOptOut && (canal.tipo === 'email' || canal.tipo === 'whatsapp')) {
        const preferencias = paciente.contatoCriptografado
          ? interpretarPreferenciasComunicacao(this.criptografia.descriptografar(paciente.contatoCriptografado))
          : preferenciasComunicacaoPadrao();
        if (!canalAutorizado(preferencias, canal.tipo)) {
          throw new ConflictException(
            'O paciente optou por não receber mensagens neste canal. Confirme para enviar mesmo assim.'
          );
        }
      }

      return this.persistirMensagem(
        gerenciador,
        tenantId,
        dados.pacienteId,
        canal,
        template,
        payload,
        chaveIdempotencia,
        dados.categoria ?? 'administrativo',
        opcoes.reenvioExplicito === true
      );
    });
  }

  private async persistirMensagem(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    canal: CanalNotificacaoOrm,
    template: TemplateMensagemOrm,
    payload: Record<string, unknown>,
    chaveIdempotencia: string | undefined,
    categoria: MensagemNotificacaoOrm['categoria'],
    reenvioExplicito = false
  ): Promise<MensagemNotificacaoOrm> {
    const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
    // R4-691-39/48: identidade indexada do aviso de consulta; a versão (hash de PII) só entra pela chave cega.
    const marcaAviso = lerAvisoConsulta(payload);
    const novaMensagem = repositorioMensagens.create({
      tenantId,
      pacienteId,
      canalId: canal.id,
      templateId: template.id,
      status: 'pendente',
      categoria,
      chaveIdempotencia,
      avisoConsultaId: marcaAviso?.consultaId ?? null,
      chaveAvisoLogico: marcaAviso ? this.criptografia.gerarChaveAvisoConsulta(tenantId, marcaAviso) : null,
      reenvioExplicito
    });
    // R4-703-14: rastro do provedor só nasce do envio; na entrada, essas chaves (até em JSON null) bloqueariam a retomada.
    aplicarConteudoMensagem(novaMensagem, semRastroDeProvedor(payload), this.criptografia);
    const mensagemCriada = await repositorioMensagens.save(novaMensagem);

    const repositorioOutbox = gerenciador.getRepository(OutboxEventoOrm);
    await repositorioOutbox.save(
      repositorioOutbox.create({
        tenantId,
        tipo: 'notificacao.enviar',
        status: 'pendente',
        payload: { mensagemId: mensagemCriada.id }
      })
    );
    return mensagemCriada;
  }

  private async obterPacienteNoEscopo(
    gerenciador: EntityManager,
    tenantId: string,
    pacienteId: string,
    usuario?: UsuarioAutenticado,
    opcoes: OpcoesEscopoFicha = {}
  ): Promise<{ paciente: PacienteOrm; profissionalId?: string }> {
    const profissionalId = usuario
      ? await resolverProfissionalIdDoUsuario(gerenciador, tenantId, usuario)
      : undefined;
    const paciente = await gerenciador.getRepository(PacienteOrm).findOne({
      where: {
        id: pacienteId,
        tenantId,
        ...(opcoes.exigirFichaAceitaEscrita || opcoes.criarMensagem ? { statusCicloVida: Not('DELETED') } : {}),
        ...(profissionalId ? { profissionalResponsavelId: profissionalId } : {})
      },
      ...(opcoes.exigirFichaAceitaEscrita || opcoes.criarMensagem
        ? { lock: { mode: opcoes.travarParaAtualizar ? 'pessimistic_write' as const : 'pessimistic_read' as const } }
        : {})
    });
    if (opcoes.fichaBloqueadaSemErro && (!paciente || !fichaAceitaEscrita(paciente.statusCicloVida))) {
      throw new FichaIndisponivelParaAviso();
    }
    if (!paciente) throw new NotFoundException('Paciente não encontrado.');
    if (opcoes.exigirFichaAceitaEscrita) exigirFichaAceitaEscrita(paciente.statusCicloVida);
    return { paciente, profissionalId };
  }

  /**
   * R4-691-18/21/22: antes de republicar uma mensagem que falhou, quem a criou confere se o conteúdo persistido
   * ainda corresponde ao aviso atual. O worker envia o payload gravado, não o do chamador. O resultado depende de
   * quem venceu a transição da linha:
   * - conteúdo igual: `republicar` (a reivindicação do worker continua protegendo contra envio duplo);
   * - mensagem ausente, ilegível ou divergente ainda `pendente`/`falhou`: é cancelada (`conteudo_obsoleto`) e o
   *   chamador cria o substituto;
   * - divergente já `cancelado` (outra conferência ou o worker venceu) ou `enviado` (o worker entregou o
   *   conteúdo que valia no momento do envio): `substituir`. O substituto usa chave de idempotência derivada da
   *   mensagem original e da versão atual, então operações concorrentes produzem uma única mensagem nova;
   * - divergente em `processando`: `em_envio`, sem cancelar nem criar outra. O chamador reavalia depois.
   */
  /**
   * R4-691-18/21/24: decide o que fazer com um aviso que a agenda quer reenviar, seguindo a cadeia de
   * substitutos (cada mensagem tem no máximo um, com a chave `chaveMensagemSubstituta(id)`):
   * - conteúdo igual ao atual: `republicar` se ainda pode ser reivindicado (pendente/falhou), `em_envio` se o
   *   worker está com ele, `enviada` se já saiu; cancelado (inclusive pelo worker, A → B → A) segue para o
   *   substituto ou pede um novo;
   * - conteúdo diferente: cancela de forma condicional (só pendente/falhou) e pede substituto; se o worker
   *   reivindicou antes, `em_envio`; se já estava encerrado, segue a cadeia.
   * O `mensagemId` devolvido é o elo a republicar ou a substituir.
   *
   * R4-691-29: antes de mexer na cadeia, o esperado do chamador precisa ser o aviso vigente. A consulta (e o
   * template, quando informado) é lida sob lock compartilhado, como no worker; remarcação e edição de template
   * esperam o fim desta transação. Esperado superado devolve `obsoleto` sem cancelar nem criar nada: o aviso
   * corrente, possivelmente de uma operação mais recente, é preservado.
   */
  async conferirMensagemParaRepublicar(
    tenantId: string,
    mensagemId: string,
    esperado: Record<string, string>,
    templateId?: string,
    /**
     * `pacienteId`: a ficha da consulta. Mensagem não enviada que passou para outra ficha é substituída (R4-788-18).
     * `contato`: o de agora na consulta. Mensagem não enviada para outro contato também é (R4-788-21), mesmo gravada antes de a
     * consulta saber que o contato é da ficha (R4-788-25).
     */
    opcoes: { preservarFalha?: boolean; pacienteId?: string; contato?: { tipo: 'email' | 'whatsapp'; destino?: string } } = {}
  ): Promise<DecisaoConferenciaMensagem> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      if (!(await this.esperadoAindaVigente(gerenciador, tenantId, esperado, templateId))) {
        return { decisao: 'obsoleto', mensagemId };
      }
      const repositorio = gerenciador.getRepository(MensagemNotificacaoOrm);
      const { contato } = opcoes;
      const destinoConfere = (payload: Record<string, unknown>) => !contato ||
        normalizarDestino(contato.tipo, payload.destino) === normalizarDestino(contato.tipo, contato.destino);
      let atualId = mensagemId;
      // R4-691-39: no caminho automático, um elo já entregue do mesmo aviso lógico (antecessor de onde a
      // conferência começou ou elo visto ao seguir a cadeia) encerra a decisão como `enviada`: um sucessor
      // explícito suprimido antes de sair não autoriza outro id sem nova ação explícita.
      // R4-691-39 (rodada 20): busca que esgota o limite sem achar o início da cadeia é inconclusiva; o automático
      // não cria outro id (`falha_preservada`), e só a ação explícita substitui.
      // R4-691-46: a entrega anterior volta como `entrega_anterior` com o elo atual em `mensagemId`, para que a
      // agenda mantenha no resumo o id que a ação explícita vai conferir.
      const antecessores = opcoes.preservarFalha
        ? await this.antecessorEntregue(repositorio, tenantId, mensagemId)
        : { inconclusivo: false };
      let entregueId = antecessores.entregueId;
      // R4-691-39 (rodada 22): uma lacuna adiante na cadeia esconde os descendentes. Antes de autorizar outro id,
      // o automático procura a entrega do mesmo aviso lógico (canal, consulta, tipo e versão do aviso), que não
      // depende da chave de substituto. Lida só quando a decisão iria criar ou cancelar algo.
      let avisoLogico: Promise<{ id: string; entregue: boolean } | undefined> | undefined;
      const saidaDoAvisoLogico = (): Promise<{ id: string; entregue: boolean } | undefined> => {
        avisoLogico ??= this.saidaDoAvisoLogico(repositorio, tenantId, mensagemId, esperado);
        return avisoLogico;
      };
      const entregaDoAvisoLogico = async (): Promise<string | undefined> => {
        const saida = await saidaDoAvisoLogico();
        return saida?.entregue ? saida.id : undefined;
      };
      // R4-691-39 (rodada 23): a última saída do aviso lógico por outro id ainda sem confirmação (tentativa externa
      // ambígua) também impede outro id no automático, como faz o worker: fica `falha_preservada`.
      const tentativaDoAvisoLogico = async (id: string): Promise<boolean> => {
        const saida = await saidaDoAvisoLogico();
        return Boolean(saida && !saida.entregue && saida.id !== id);
      };
      const substituirOuEntregue = async (id: string): Promise<DecisaoConferenciaMensagem> => {
        const entregue = entregueId ?? (opcoes.preservarFalha ? await entregaDoAvisoLogico() : undefined);
        if (entregue && entregue !== id) return { decisao: 'entrega_anterior', mensagemId: id, entregueId: entregue };
        if (entregue) return { decisao: 'enviada', mensagemId: id };
        if (antecessores.inconclusivo) return { decisao: 'falha_preservada', mensagemId: id };
        if (opcoes.preservarFalha && await tentativaDoAvisoLogico(id)) return { decisao: 'falha_preservada', mensagemId: id };
        return { decisao: 'substituir', mensagemId: id };
      };
      for (let elo = 0; elo < LIMITE_CADEIA_SUBSTITUTOS; elo += 1) {
        const mensagem = await repositorio.findOne({ where: { id: atualId, tenantId } });
        if (!mensagem) {
          // R4-691-27: original ausente pode já ter um substituto gravado.
          const sucessor = await this.substitutoDe(repositorio, tenantId, atualId);
          if (!sucessor) return await substituirOuEntregue(atualId);
          atualId = sucessor;
          continue;
        }
        if (opcoes.preservarFalha && !entregueId && mensagem.status === 'enviado') entregueId = atualId;
        const payload = lerPayloadMensagem(mensagem, this.criptografia);
        const confere = !payload.conteudoIlegivel &&
          (mensagem.status === 'enviado' ||
            ((!opcoes.pacienteId || mensagem.pacienteId === opcoes.pacienteId) && destinoConfere(payload))) &&
          Object.entries(esperado).every(([campo, valor]) => payload[campo] === valor);
        let status = mensagem.status;
        let tentouSair = Boolean(mensagem.tentativaExternaEm);
        if (confere) {
          if (status === 'pendente' || status === 'falhou') {
            // R4-691-39 (rodada 23): uma entrega explícita do mesmo aviso pode ter terminado depois da busca negativa
            // que criou este elo. No automático, a última saída do aviso lógico por outro id encerra a decisão.
            if (opcoes.preservarFalha) {
              const entregueLogico = await entregaDoAvisoLogico();
              if (entregueLogico && entregueLogico !== atualId) {
                return { decisao: 'entrega_anterior', mensagemId: atualId, entregueId: entregueLogico };
              }
              if (await tentativaDoAvisoLogico(atualId)) return { decisao: 'falha_preservada', mensagemId: atualId };
            }
            return { decisao: 'republicar', mensagemId: atualId, situacao: status };
          }
        } else {
          // R4-691-47: o próprio elo já entregue prevalece; segue para `enviada` (ou para o sucessor) abaixo.
          if (opcoes.preservarFalha && entregueId && entregueId !== atualId && mensagem.status !== 'enviado') {
            return { decisao: 'entrega_anterior', mensagemId: atualId, entregueId };
          }
          // R4-691-47 (rodada 22): o elo enviado divergente também prevalece sobre a busca inconclusiva.
          if (opcoes.preservarFalha && antecessores.inconclusivo && mensagem.status !== 'enviado') {
            return { decisao: 'falha_preservada', mensagemId: atualId };
          }
          if (opcoes.preservarFalha && mensagem.status === 'pendente') {
            const entregueLogico = await entregaDoAvisoLogico();
            if (entregueLogico && entregueLogico !== atualId) {
              return { decisao: 'entrega_anterior', mensagemId: atualId, entregueId: entregueLogico };
            }
          }
          // R4-691-36/38: no caminho automático, mensagem que já tentou sair não é cancelada nem substituída
          // (a falha pode ter sido ambígua no provedor); só o reprocessamento explícito cria outro aviso. A marca
          // de tentativa externa sobrevive à supressão do worker, então vale também para o elo já cancelado.
          const transicao = await repositorio.update(
            opcoes.preservarFalha
              ? { id: atualId, tenantId, status: In(['pendente']), tentativaExternaEm: IsNull() }
              : { id: atualId, tenantId, status: In(['pendente', 'falhou']) },
            { status: 'cancelado', erro: 'conteudo_obsoleto' }
          );
          if (transicao.affected) return { decisao: 'substituir', mensagemId: atualId };
          const situacao = await repositorio.findOne({
            select: { id: true, status: true, tentativaExternaEm: true },
            where: { id: atualId, tenantId }
          });
          status = situacao?.status ?? 'cancelado';
          tentouSair = tentouSair || Boolean(situacao?.tentativaExternaEm);
          if (opcoes.preservarFalha && (status === 'falhou' || (tentouSair && status === 'pendente'))) {
            return { decisao: 'falha_preservada', mensagemId: atualId };
          }
        }
        if (status === 'processando') return { decisao: 'em_envio', mensagemId: atualId };
        if (confere && status === 'enviado') return { decisao: 'enviada', mensagemId: atualId };
        const substituto = await this.substitutoDe(repositorio, tenantId, atualId);
        if (!substituto) {
          if (opcoes.preservarFalha && tentouSair && status === 'cancelado') {
            return { decisao: 'falha_preservada', mensagemId: atualId };
          }
          // R4-691-39: no caminho automático, o último elo já enviado (mesmo com template divergente) é o aviso
          // lógico entregue; outro id seria um segundo aviso ao paciente. Só a ação explícita substitui.
          if (opcoes.preservarFalha && status === 'enviado') return { decisao: 'enviada', mensagemId: atualId };
          return opcoes.preservarFalha ? await substituirOuEntregue(atualId) : { decisao: 'substituir', mensagemId: atualId };
        }
        atualId = substituto;
      }
      // Cadeia longa demais: não cria mais um elo; o resultado fica como falha para nova conferência.
      return { decisao: 'em_envio', mensagemId: atualId };
    });
  }

  private async esperadoAindaVigente(
    gerenciador: EntityManager,
    tenantId: string,
    esperado: Record<string, string>,
    templateId?: string
  ): Promise<boolean> {
    const marca = lerAvisoConsulta(esperado);
    if (marca) {
      const consulta = await gerenciador.getRepository(AgendaConsultaOrm).findOne({
        where: { id: marca.consultaId, tenantId },
        lock: { mode: 'pessimistic_read' }
      });
      if (!avisoConsultaVigente(consulta, consulta?.pacienteId, marca.tipo, marca.versao)) return false;
    }
    if (templateId) {
      const template = await gerenciador.getRepository(TemplateMensagemOrm).findOne({
        where: { id: templateId, tenantId },
        lock: { mode: 'pessimistic_read' }
      });
      if (!template || revisaoTemplateMensagem(template) !== esperado.revisaoTemplate) return false;
    }
    return true;
  }

  /**
   * R4-703-04: âncora da ocorrência do primeiro aviso de uma consulta num canal: id da última saída (entrega ou
   * tentativa externa) de outro aviso lógico. A agenda a usa na chave de idempotência do primeiro aviso, para que
   * a volta a um conteúdo já enviado (A → B → A) ganhe uma mensagem nova, e operações concorrentes da mesma volta
   * peçam a mesma. Devolve só o id; nada do conteúdo.
   */
  async ancoraOcorrenciaAvisoConsulta(
    tenantId: string,
    aviso: { consultaId: string; canalId: string; tipo: TipoAvisoConsulta; versao: string },
    transacao?: EntityManager
  ): Promise<string | undefined> {
    return this.noTenant(tenantId, transacao, (gerenciador) => ultimaSaidaDeOutroAvisoConsulta(
      gerenciador.getRepository(MensagemNotificacaoOrm),
      {
        tenantId,
        consultaId: aviso.consultaId,
        canalId: aviso.canalId,
        chaveAvisoLogico: this.criptografia.gerarChaveAvisoConsulta(tenantId, {
          consultaId: aviso.consultaId, tipo: aviso.tipo, versao: aviso.versao
        })
      }
    ));
  }

  /**
   * R4-691-39 (rodadas 22-23) / R4-691-48: saída do mesmo aviso lógico, sem depender da cadeia de substitutos.
   * Lê a última mensagem da consulta no canal da mensagem de referência que saiu (enviada) ou pode ter saído
   * (tentativa externa) pelas colunas indexadas e compara a chave cega (consulta, tipo e versão), com o mesmo
   * critério do worker. Só a última conta: no A → B → A, o A volta a sair.
   */
  private async saidaDoAvisoLogico(
    repositorio: Repository<MensagemNotificacaoOrm>,
    tenantId: string,
    mensagemId: string,
    esperado: Record<string, string>
  ): Promise<{ id: string; entregue: boolean } | undefined> {
    const marca = lerAvisoConsulta(esperado);
    if (!marca) return undefined;
    const referencia = await repositorio.findOne({ select: { id: true, canalId: true }, where: { id: mensagemId, tenantId } });
    if (!referencia?.canalId) return undefined;
    const ultima = await ultimaSaidaAvisoConsulta(repositorio, {
      tenantId, consultaId: marca.consultaId, canalId: referencia.canalId, incluirTentativas: true
    });
    if (!ultima || ultima.chaveAvisoLogico !== this.criptografia.gerarChaveAvisoConsulta(tenantId, marca)) return undefined;
    return { id: ultima.id, entregue: ultima.status === 'enviado' };
  }

  /**
   * Segue os antecessores (`chaveMensagemSubstituta`) do elo inicial e devolve o primeiro já entregue.
   * `inconclusivo` indica que o limite acabou antes do início da cadeia: ausência de entrega não foi provada.
   */
  private async antecessorEntregue(
    repositorio: Repository<MensagemNotificacaoOrm>,
    tenantId: string,
    mensagemId: string
  ): Promise<{ entregueId?: string; inconclusivo: boolean }> {
    const prefixo = chaveMensagemSubstituta('');
    let atual = await repositorio.findOne({
      select: { id: true, chaveIdempotencia: true },
      where: { id: mensagemId, tenantId }
    });
    // R4-691-39 (rodada 21): o elo gravado no resumo ausente do histórico não prova que nada saiu antes dele.
    if (!atual) return { inconclusivo: true };
    for (let elo = 0; atual && elo < LIMITE_CADEIA_SUBSTITUTOS; elo += 1) {
      if (!atual.chaveIdempotencia?.startsWith(prefixo)) return { inconclusivo: false };
      const anteriorId = atual.chaveIdempotencia.slice(prefixo.length);
      const anterior = await repositorio.findOne({
        select: { id: true, status: true, chaveIdempotencia: true },
        where: { id: anteriorId, tenantId }
      });
      // Antecessor que não pode ser lido também não prova ausência de entrega.
      if (!anterior) return { inconclusivo: true };
      if (anterior.status === 'enviado') return { entregueId: anterior.id, inconclusivo: false };
      atual = anterior;
    }
    // O limite acabou com um elo que ainda aponta para um antecessor: o início da cadeia não foi lido.
    return { inconclusivo: Boolean(atual?.chaveIdempotencia?.startsWith(prefixo)) };
  }

  private async substitutoDe(
    repositorio: Repository<MensagemNotificacaoOrm>,
    tenantId: string,
    mensagemId: string
  ): Promise<string | undefined> {
    const substituto = await repositorio.findOne({
      select: { id: true },
      where: { tenantId, chaveIdempotencia: chaveMensagemSubstituta(mensagemId) }
    });
    return substituto?.id;
  }

  /**
   * Publicação automática (outbox, criação de aviso, automações, lembretes, documentos). O jobId é estável por
   * mensagem e a publicação é idempotente: job existente em qualquer estado conhecido, inclusive retido em
   * `failed`/`completed`, não é duplicado nem reiniciado (R4-691-33). Job removido pela retenção (estado
   * `unknown`) conta como ausente e recebe `add` pelo mesmo id (R4-691-34).
   */
  async publicarEventoNotificacao(tenantId: string, mensagemId: string): Promise<void> {
    await this.enfileirarNotificacao(tenantId, mensagemId, false);
  }

  /**
   * Reprocessamento explícito (agenda e central). R4-691-32: além do que a publicação faz, um job retido em
   * `failed`/`completed` volta para a fila com as tentativas zeradas. Só fluxos que decidiram reenviar chamam
   * este método; o worker só reivindica mensagem `pendente`/`falhou`.
   */
  async retomarEventoNotificacao(
    tenantId: string, mensagemId: string, gerenciador?: EntityManager
  ): Promise<ResultadoRetomadaNotificacao> {
    // R4-691-49: retomar é sempre um pedido explícito (reprocessamento da agenda ou da central). Reutilizar um id
    // existente, inclusive o devolvido pela idempotência ao criar um substituto, também grava a autorização
    // explícita antes de enfileirar; senão o worker trataria o envio como automático e o cancelaria. Só vale
    // para mensagens que ainda podem sair (`pendente` ou `falhou`). Quem chama já dentro de uma transação que
    // alterou a mensagem (central de operações) passa o gerenciador: uma transação nova esperaria o lock da linha
    // que a própria chamada segura.
    // Rodada 25: a conferência pode ter lido o id antes de o worker reivindicá-lo; o UPDATE espera o commit do
    // worker e não pega nada. Nesse caso o job não é retomado e quem chama recebe o que aconteceu: `em_envio`
    // (o worker está com a mensagem) ou `indisponivel` (ela saiu ou foi suprimida; a agenda confere de novo).
    const marcar = async (g: EntityManager): Promise<ResultadoRetomadaNotificacao | undefined> => {
      const repositorio = g.getRepository(MensagemNotificacaoOrm);
      const marcada = await repositorio.update(
        { id: mensagemId, tenantId, status: In(['pendente', 'falhou']) },
        { reenvioExplicito: true }
      );
      if (marcada.affected) return undefined;
      const atual = await repositorio.findOne({ select: { id: true, status: true }, where: { id: mensagemId, tenantId } });
      return atual?.status === 'processando' ? 'em_envio' : 'indisponivel';
    };
    const recusa = gerenciador ? await marcar(gerenciador) : await this.executorTenant.executar(tenantId, marcar);
    if (recusa) return recusa;
    await this.enfileirarNotificacao(tenantId, mensagemId, true);
    return 'retomada';
  }

  /**
   * R4-703-05: recupera o job de uma mensagem ainda `pendente` pelo mesmo id (a outbox pode ter esgotado as
   * tentativas sem enfileirar), sem autorizar reenvio: `reenvioExplicito` não muda, e o worker continua aplicando a
   * deduplicação lógica do aviso automático (outro id do mesmo aviso já entregue suprime esta mensagem). O estado é
   * lido com a linha travada e o job é retomado dentro da mesma transação: o worker não reivindica a mensagem no
   * meio, então só um job de mensagem que continua `pendente` volta à fila (nunca uma falha, que exigiria reenvio
   * explícito). `em_envio`: o worker está com ela; `indisponivel`: ela saiu, falhou ou foi suprimida.
   */
  /** R4-703-10: só a prova com Redis real encurta o prazo; em produção vale `PRAZO_RECUPERACAO_FILA_MS`. */
  protected prazoRecuperacaoFilaMs?: number;

  async recuperarEventoNotificacao(tenantId: string, mensagemId: string): Promise<ResultadoRetomadaNotificacao> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const atual = await gerenciador.getRepository(MensagemNotificacaoOrm).findOne({
        select: { id: true, status: true },
        where: { id: mensagemId, tenantId },
        lock: { mode: 'pessimistic_write' }
      });
      if (atual?.status === 'processando') return 'em_envio';
      if (atual?.status !== 'pendente') return 'indisponivel';
      // R4-703-08: a espera pelo Redis acontece com a linha travada; um Redis que não responde não pode segurar o
      // lock e a conexão. No prazo, a transação termina em erro fixo (rollback libera o lock) e a agenda grava a
      // falha reprocessável. R4-703-10: depois do prazo, nenhuma leitura tardia do Redis leva a `add` ou `retry`;
      // um comando já em voo só retoma o job, e o worker não reivindica `falhou` sem autorização na primeira
      // execução (o UPDATE condicional decide no banco).
      await comPrazo(
        (conferirPrazo) => this.enfileirarNotificacao(tenantId, mensagemId, true, conferirPrazo),
        this.prazoRecuperacaoFilaMs ?? PRAZO_RECUPERACAO_FILA_MS,
        MENSAGEM_FILA_SEM_RESPOSTA
      );
      return 'retomada';
    });
  }

  private async lerJobNotificacao(jobId: string, conferirPrazo: () => void) {
    const job = await this.filaNotificacoes.getJob(jobId);
    conferirPrazo();
    const estado = job ? await job.getState() : 'unknown';
    conferirPrazo();
    return { job, estado };
  }

  /**
   * R4-691-34: só retorna quando um estado conhecido prova que o job está na fila (ou foi retomado por outra
   * chamada). A ausência no meio da operação volta ao `add`; se a corrida persistir, lança erro em vez de
   * sucesso falso, e a mensagem continua reprocessável.
   */
  private async enfileirarNotificacao(
    tenantId: string, mensagemId: string, retomarEncerrado: boolean, conferirPrazo: () => void = () => undefined
  ) {
    if (!redisConfigurado()) return;

    const jobId = `mensagem-${mensagemId}`;
    let adicionado = false;
    let ultimoErro: unknown;
    for (let volta = 0; volta <= LIMITE_VOLTAS_PUBLICACAO; volta++) {
      const { job, estado } = await this.lerJobNotificacao(jobId, conferirPrazo);

      if (estado === 'unknown') {
        if (volta === LIMITE_VOLTAS_PUBLICACAO) break;
        await this.filaNotificacoes.add(
          'enviar',
          { tenantId, mensagemId },
          {
            jobId,
            attempts: 3,
            backoff: { type: 'exponential', delay: 5000 },
            removeOnComplete: 1000,
            removeOnFail: 5000
          }
        );
        adicionado = true;
        continue;
      }
      // Estado conhecido depois do add: o job está na fila (ou já foi processado por ela).
      if (adicionado || !job) return;
      if (estado !== 'failed' && estado !== 'completed') return;
      if (!retomarEncerrado) return;

      try {
        conferirPrazo();
        await job.retry(estado, { resetAttemptsMade: true, resetAttemptsStarted: true });
        return;
      } catch (erro) {
        // Ainda no mesmo estado final: a falha é real. Outro estado é reconferido na próxima volta.
        const estadoAtual = await job.getState();
        conferirPrazo();
        if (estadoAtual === estado) throw erro;
        ultimoErro = erro;
      }
    }
    throw ultimoErro instanceof Error ? ultimoErro : new Error('Notificação não confirmada na fila.');
  }

  private mensagemPertenceAoContatoWhatsapp(mensagem: MensagemNotificacaoOrm, contatoNormalizado: string) {
    if (mensagem.payload.origem !== 'whatsapp' && !mensagem.canalId) return false;

    const candidatos = [
      mensagem.payload.remetente,
      mensagem.payload.contato,
      mensagem.payload.destino,
      this.obterRecipientIdUltimoStatusMeta(mensagem.payload)
    ];

    return candidatos.some((valor) => typeof valor === 'string' && this.normalizarTelefone(valor) === contatoNormalizado);
  }

  private obterRecipientIdUltimoStatusMeta(payload: Record<string, unknown>) {
    const ultimoStatusMeta = payload.ultimoStatusMeta;
    if (!ultimoStatusMeta || typeof ultimoStatusMeta !== 'object' || Array.isArray(ultimoStatusMeta)) {
      return undefined;
    }
    if (!Object.prototype.hasOwnProperty.call(ultimoStatusMeta, 'recipientId')) return undefined;
    return (ultimoStatusMeta as Record<string, unknown>).recipientId;
  }

  private normalizarTelefone(valor: string) {
    return valor.replace(/\D/g, '');
  }
}
