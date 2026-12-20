import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, In, Repository } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { AgendaConsultaOrm } from '../../agenda/infraestrutura/agenda-consulta.orm';
import { registrarNotificacao } from '../../notificacoes/aplicacao/registrar-notificacao';
import { PacienteOrm } from '../../pacientes/infraestrutura/paciente.orm';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { CanalNotificacaoOrm } from '../infraestrutura/canal-notificacao.orm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';
import { aplicarConteudoMensagem } from './cripto-conteudo-mensagem';
import { fichaAceitaEscrita } from '../../pacientes/aplicacao/ciclo-vida-escrita-clinica';

export interface StatusWebhookWhatsapp {
  id?: string;
  status?: string;
  timestamp?: string;
  recipient_id?: string;
  errors?: unknown[];
}

export interface MensagemRecebidaWebhookWhatsapp {
  phoneNumberId?: string;
  mensagem: {
    id?: string;
    from?: string;
    timestamp?: string;
    type?: string;
    text?: {
      body?: string;
    };
  };
}

interface ResultadoProcessamentoStatus {
  atualizados: number;
  ignorados: number;
}

interface ResultadoProcessamentoMensagens {
  criadas: number;
  ignoradas: number;
}

@Injectable()
export class ServicoWebhookWhatsapp {
  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  async registrarStatus(statuses: StatusWebhookWhatsapp[]): Promise<ResultadoProcessamentoStatus> {
    const statusesComId = statuses.filter((status) => status.id);
    if (!statusesComId.length) return { atualizados: 0, ignorados: statuses.length };

    const tenants = await this.fonteDados.getRepository(TenantOrm).find({
      select: { id: true },
      where: { status: 'ativo' }
    });

    let atualizados = 0;
    let ignorados = statuses.length - statusesComId.length;

    for (const status of statusesComId) {
      const atualizado = await this.registrarStatusEmAlgumTenant(tenants, status);
      if (atualizado) {
        atualizados += 1;
      } else {
        ignorados += 1;
      }
    }

    return { atualizados, ignorados };
  }

  async registrarMensagensRecebidas(mensagens: MensagemRecebidaWebhookWhatsapp[]): Promise<ResultadoProcessamentoMensagens> {
    const mensagensComId = mensagens.filter((entrada) => entrada.mensagem.id && entrada.mensagem.from);
    if (!mensagensComId.length) return { criadas: 0, ignoradas: mensagens.length };

    const tenants = await this.fonteDados.getRepository(TenantOrm).find({
      select: { id: true },
      where: { status: 'ativo' }
    });

    let criadas = 0;
    let ignoradas = mensagens.length - mensagensComId.length;

    for (const entrada of mensagensComId) {
      const criada = await this.registrarMensagemEmAlgumTenant(tenants, entrada);
      if (criada) {
        criadas += 1;
      } else {
        ignoradas += 1;
      }
    }

    return { criadas, ignoradas };
  }

  private async registrarStatusEmAlgumTenant(
    tenants: Array<Pick<TenantOrm, 'id'>>,
    status: StatusWebhookWhatsapp
  ): Promise<boolean> {
    for (const tenant of tenants) {
      const atualizado = await this.executorTenant.executar(tenant.id, (gerenciador) =>
        this.registrarStatusNoTenant(gerenciador.getRepository(MensagemNotificacaoOrm), status)
      );
      if (atualizado) return true;
    }

    return false;
  }

  private async registrarStatusNoTenant(
    repositorioMensagens: Repository<MensagemNotificacaoOrm>,
    status: StatusWebhookWhatsapp
  ): Promise<boolean> {
    const mensagem = await repositorioMensagens
      .createQueryBuilder('mensagem')
      .where("mensagem.payload #>> '{resultadoEnvio,idExterno}' = :idExterno", { idExterno: status.id })
      .getOne();
    if (!mensagem) return false;

    mensagem.payload = {
      ...mensagem.payload,
      ultimoStatusMeta: this.limparObjeto({
        status: status.status,
        timestamp: status.timestamp,
        recipientId: status.recipient_id,
        errors: status.errors
      })
    };
    mensagem.statusEntregaWhatsapp = status.status;
    mensagem.statusEntregaAtualizadoEm = this.converterTimestampMeta(status.timestamp) ?? new Date();

    // Os metadados de entrega são gravados sem tocar em status/erro, para não devolver ao banco o
    // status lido antes de um cancelamento concorrente do worker.
    const metadadosEntrega = {
      payload: mensagem.payload,
      statusEntregaWhatsapp: mensagem.statusEntregaWhatsapp,
      statusEntregaAtualizadoEm: mensagem.statusEntregaAtualizadoEm
    } as Parameters<Repository<MensagemNotificacaoOrm>['update']>[1];
    await repositorioMensagens.update({ id: mensagem.id }, metadadosEntrega);

    // CV-02a (R4-684-13): um failed tardio de uma tentativa anterior não desfaz o cancelamento por
    // ficha em eliminação; se desfizesse, a mensagem voltaria à fila de reenvio manual. A troca para
    // 'falhou' é condicional ao status lido, então também perde para um cancelamento feito pelo
    // worker entre a leitura e esta gravação.
    const canceladaPelaFicha = mensagem.status === 'cancelado' && mensagem.erro === 'ficha_indisponivel';
    if (status.status === 'failed' && !canceladaPelaFicha) {
      const erro = this.resumirErro(status.errors);
      const resultado = await repositorioMensagens.update({ id: mensagem.id, status: mensagem.status }, { status: 'falhou', erro });
      if (resultado.affected) {
        mensagem.status = 'falhou';
        mensagem.erro = erro;
      }
    }
    return true;
  }

  private async registrarMensagemEmAlgumTenant(
    tenants: Array<Pick<TenantOrm, 'id'>>,
    entrada: MensagemRecebidaWebhookWhatsapp
  ): Promise<boolean> {
    for (const tenant of tenants) {
      const criada = await this.executorTenant.executar(tenant.id, async (gerenciador) => {
        const canal = await this.obterCanalWhatsapp(gerenciador.getRepository(CanalNotificacaoOrm), tenant.id, entrada.phoneNumberId);
        if (!canal) return false;

        return this.registrarMensagemNoTenant(gerenciador, tenant.id, canal, entrada);
      });
      if (criada) return true;
    }

    return false;
  }

  private async obterCanalWhatsapp(
    repositorioCanais: Repository<CanalNotificacaoOrm>,
    tenantId: string,
    phoneNumberId?: string
  ): Promise<CanalNotificacaoOrm | null> {
    const canais = await repositorioCanais.find({
      where: { tenantId, tipo: 'whatsapp', ativo: true },
      order: { nome: 'ASC' }
    });

    if (!phoneNumberId) return canais[0] ?? null;

    return (
      canais.find((canal) => String(canal.configuracao.phoneNumberId ?? process.env.META_WHATSAPP_PHONE_NUMBER_ID ?? '') === phoneNumberId) ??
      null
    );
  }

  private async registrarMensagemNoTenant(
    gerenciador: EntityManager,
    tenantId: string,
    canal: CanalNotificacaoOrm,
    entrada: MensagemRecebidaWebhookWhatsapp
  ): Promise<boolean> {
    const repositorioMensagens = gerenciador.getRepository(MensagemNotificacaoOrm);
    const repositorioPacientes = gerenciador.getRepository(PacienteOrm);
    const repositorioConsultas = gerenciador.getRepository(AgendaConsultaOrm);
    const idExterno = entrada.mensagem.id;
    if (!idExterno || !entrada.mensagem.from) return false;

    const existente = await repositorioMensagens
      .createQueryBuilder('mensagem')
      .where("mensagem.payload #>> '{idExterno}' = :idExterno", { idExterno })
      .getOne();
    if (existente) return false;

    const remetente = this.normalizarTelefone(entrada.mensagem.from);
    const envioAnterior = await this.encontrarEnvioAnteriorWhatsapp(repositorioMensagens, tenantId, canal.id, remetente);
    const { pacienteId, envioAnteriorAceito } = await this.resolverFichasDaMensagem(
      repositorioPacientes, tenantId, remetente, envioAnterior
    );
    const criadaEm = this.converterTimestampMeta(entrada.mensagem.timestamp) ?? new Date();

    const recebida = repositorioMensagens.create({
      tenantId,
      pacienteId,
      canalId: canal.id,
      status: 'recebido',
      criadoEm: criadaEm
    });
    // Texto escrito pelo proprio paciente: nao fica em claro no payload.
    aplicarConteudoMensagem(
      recebida,
      this.limparObjeto({
        direcao: 'recebida',
        origem: 'whatsapp',
        idExterno,
        remetente: entrada.mensagem.from,
        phoneNumberId: entrada.phoneNumberId,
        tipo: entrada.mensagem.type,
        texto: entrada.mensagem.text?.body,
        timestamp: entrada.mensagem.timestamp
      }),
      this.criptografia
    );
    await repositorioMensagens.save(recebida);
    await registrarNotificacao(gerenciador, tenantId, {
      tipo: 'mensagem_recebida',
      recursoTipo: 'mensagem_notificacao',
      recursoId: recebida.id,
      pacienteId
    });
    await this.registrarConfirmacaoConsulta(repositorioConsultas, tenantId, entrada, envioAnteriorAceito, criadaEm);

    return true;
  }

  private async resolverFichasDaMensagem(
    repositorioPacientes: Repository<PacienteOrm>,
    tenantId: string,
    remetente: string,
    envioAnterior?: MensagemNotificacaoOrm
  ): Promise<{ pacienteId?: string; envioAnteriorAceito?: MensagemNotificacaoOrm }> {
    if (!remetente) return {};
    const fichas = await repositorioPacientes.find({
      select: { id: true, statusCicloVida: true, contatoCriptografado: true }, where: { tenantId }
    });
    const candidatas = fichas
      .filter((ficha) => fichaAceitaEscrita(ficha.statusCicloVida) && this.contatoCorresponde(ficha, remetente))
      .map(({ id }) => id);
    const ids = new Set(candidatas);
    if (envioAnterior?.pacienteId) ids.add(envioAnterior.pacienteId);
    if (!ids.size) return {};

    // A ordem das travas acompanha a associação manual. Só a releitura prova o estado e o telefone atuais.
    const fichasTravadas = await repositorioPacientes.find({
      select: { id: true, statusCicloVida: true, contatoCriptografado: true },
      where: { id: In([...ids]), tenantId },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_read' }
    });
    const aptas = new Map(fichasTravadas
      .filter((ficha) => fichaAceitaEscrita(ficha.statusCicloVida))
      .map((ficha) => [ficha.id, ficha]));
    const pacientePorContato = candidatas.find((id) => this.contatoCorresponde(aptas.get(id), remetente));
    const envioAnteriorAceito = envioAnterior?.pacienteId && aptas.has(envioAnterior.pacienteId) ? envioAnterior : undefined;
    return { pacienteId: pacientePorContato ?? envioAnteriorAceito?.pacienteId, envioAnteriorAceito };
  }

  private contatoCorresponde(ficha: PacienteOrm | undefined, remetente: string): boolean {
    if (!ficha?.contatoCriptografado) return false;
    try {
      return this.normalizarTelefone(this.criptografia.descriptografar(ficha.contatoCriptografado)) === remetente;
    } catch {
      return false;
    }
  }

  private async encontrarEnvioAnteriorWhatsapp(
    repositorioMensagens: Repository<MensagemNotificacaoOrm>,
    tenantId: string,
    canalId: string,
    remetente: string
  ): Promise<MensagemNotificacaoOrm | undefined> {
    if (!remetente) return undefined;

    const mensagensRecentes = await repositorioMensagens.find({
      where: { tenantId, canalId, status: 'enviado' },
      order: { criadoEm: 'DESC' },
      take: 200
    });

    const mensagemAnterior = mensagensRecentes.find((mensagem) => {
      if (!mensagem.pacienteId) return false;
      if (mensagem.payload.direcao === 'recebida') return false;

      return this.normalizarTelefone(String(mensagem.payload.destino ?? '')) === remetente;
    });

    return mensagemAnterior;
  }

  private async registrarConfirmacaoConsulta(
    repositorioConsultas: Repository<AgendaConsultaOrm>,
    tenantId: string,
    entrada: MensagemRecebidaWebhookWhatsapp,
    envioAnterior: MensagemNotificacaoOrm | undefined,
    confirmadaEm: Date
  ) {
    const texto = entrada.mensagem.text?.body?.trim();
    if (!envioAnterior?.pacienteId || !texto || !this.textoConfirmaConsulta(texto)) return;

    const consultaId = envioAnterior.payload.consultaId;
    if (typeof consultaId !== 'string' || !consultaId) return;

    const escopo = { id: consultaId, tenantId, pacienteId: envioAnterior.pacienteId };
    const consulta = await repositorioConsultas.findOne({
      where: escopo, lock: { mode: 'for_no_key_update' }
    });
    if (!consulta) return;
    if (!['agendada', 'reagendada'].includes(consulta.status) || consulta.inicioEm <= confirmadaEm) return;
    if (typeof envioAnterior.payload.consultaInicioEm === 'string' && consulta.inicioEm.toISOString() !== envioAnterior.payload.consultaInicioEm) return;

    const notificacoes = {
      ...(consulta.notificacoes ?? {}),
      confirmacaoPaciente: {
        status: 'confirmada',
        origem: 'whatsapp',
        texto,
        remetente: entrada.mensagem.from,
        confirmadaEm: confirmadaEm.toISOString()
      }
    };
    const payload = {
      ...(consulta.payload ?? {}),
      automacoes: [
        ...(Array.isArray(consulta.payload?.automacoes) ? consulta.payload.automacoes : []),
        {
          tipo: 'agenda.consulta.confirmacao',
          status: 'confirmada',
          origem: 'whatsapp',
          processadoEm: confirmadaEm.toISOString()
        }
      ]
    };
    await repositorioConsultas.update(escopo, { notificacoes, payload } as Parameters<Repository<AgendaConsultaOrm>['update']>[1]);
  }

  private limparObjeto(objeto: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(objeto).filter(([, valor]) => valor !== undefined));
  }

  private resumirErro(errors?: unknown[]): string {
    if (!errors?.length) return 'Falha reportada pela Meta Cloud API.';

    const primeiroErro = errors[0] as { title?: unknown; message?: unknown; code?: unknown };
    return String(primeiroErro.title ?? primeiroErro.message ?? primeiroErro.code ?? 'Falha reportada pela Meta Cloud API.');
  }

  private converterTimestampMeta(timestamp?: string): Date | undefined {
    if (!timestamp) return undefined;
    const segundos = Number(timestamp);
    if (!Number.isFinite(segundos)) return undefined;
    return new Date(segundos * 1000);
  }

  private normalizarTelefone(valor?: string): string {
    return String(valor ?? '').replace(/\D/g, '');
  }

  private textoConfirmaConsulta(texto: string): boolean {
    const normalizado = texto
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .trim()
      .toLowerCase();
    return /^(confirmo|confirmado|confirmada|sim|ok|pode confirmar)(\b|$)/.test(normalizado);
  }
}
