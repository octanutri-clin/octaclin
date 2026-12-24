import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { createHmac } from 'crypto';
import * as https from 'https';
import { isIP } from 'net';
import { DataSource, LessThanOrEqual } from 'typeorm';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { executarPorTenantAtivo } from '../../../infraestrutura/processamento/rodada-por-tenant';
import { CriptografiaDadosSensiveis } from '../../../infraestrutura/seguranca/criptografia-dados-sensiveis';
import { validarDestinoWebhook } from './seguranca-destino-webhook';
import { WebhookAssinaturaOrm } from '../infraestrutura/webhook-assinatura.orm';
import { WebhookEntregaOrm } from '../infraestrutura/webhook-entrega.orm';
import { decidirEntregaWebhook, MOTIVO_DESCARTE_FICHA_INDISPONIVEL, payloadSemDadosDaFicha } from './escopo-webhook-profissional';

const MAXIMO_TENTATIVAS = 6;
const ATRASOS_MS = [60_000, 5 * 60_000, 30 * 60_000, 2 * 3_600_000, 8 * 3_600_000, 24 * 3_600_000];
const LEASE_PROCESSAMENTO_MS = 10 * 60_000;

interface EntregaReivindicada {
  entrega: WebhookEntregaOrm;
  tentativas: number;
  reivindicadaEm: Date;
  url: string;
  segredo: string;
}

@Injectable()
export class ProcessadorWebhooks {
  private readonly logger = new Logger(ProcessadorWebhooks.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly criptografia: CriptografiaDadosSensiveis
  ) {}

  @Cron('*/30 * * * * *')
  async processarPendentes(): Promise<void> {
    await executarPorTenantAtivo(
      this.fonteDados,
      this.logger,
      'Webhooks de integracao',
      async (tenantId) => {
        const ids = await this.executorTenant.executar(tenantId, async (gerenciador) => {
          const repositorio = gerenciador.getRepository(WebhookEntregaOrm);
          await repositorio.update(
            {
              tenantId,
              status: 'processando',
              atualizadoEm: LessThanOrEqual(new Date(Date.now() - LEASE_PROCESSAMENTO_MS))
            },
            {
              status: 'pendente',
              proximaTentativaEm: new Date(),
              ultimoErro: 'Entrega recuperada apos interrupcao do processador.'
            }
          );
          const itens = await repositorio.find({
            where: { tenantId, status: 'pendente', proximaTentativaEm: LessThanOrEqual(new Date()) },
            order: { criadoEm: 'ASC' },
            take: 50,
            select: { id: true }
          });
          return itens.map((item) => item.id);
        });
        for (const id of ids) await this.processarUma(tenantId, id);
      },
      { timeoutMs: 25_000 }
    );
  }

  async processarUma(tenantId: string, entregaId: string): Promise<void> {
    const reivindicada = await this.reivindicar(tenantId, entregaId);
    if (!reivindicada) return;

    try {
      const corpo = JSON.stringify({ id: reivindicada.entrega.id, ...reivindicada.entrega.payload });
      const timestamp = String(Math.floor(Date.now() / 1000));
      const assinatura = createHmac('sha256', reivindicada.segredo).update(`${timestamp}.${corpo}`).digest('hex');
      const statusHttp = await this.enviar(reivindicada.url, corpo, {
        'X-OctaClin-Event': reivindicada.entrega.evento,
        'X-OctaClin-Delivery': reivindicada.entrega.id,
        'X-OctaClin-Timestamp': timestamp,
        'X-OctaClin-Signature': `v1=${assinatura}`
      });
      if (statusHttp < 200 || statusHttp >= 300) throw Object.assign(new Error(`HTTP ${statusHttp}`), { statusHttp });
      await this.finalizar(tenantId, reivindicada, { entregue: true, statusHttp });
    } catch (erro) {
      const statusHttp = this.statusHttpDoErro(erro);
      await this.finalizar(tenantId, reivindicada, {
        entregue: false,
        statusHttp,
        erro: this.mensagemSegura(erro)
      });
      this.logger.warn(`Falha na entrega de webhook ${reivindicada.entrega.id}.`);
    }
  }

  private async reivindicar(tenantId: string, entregaId: string): Promise<EntregaReivindicada | null> {
    return this.executorTenant.executar(tenantId, async (gerenciador) => {
      const repositorio = gerenciador.getRepository(WebhookEntregaOrm);
      const pendente = { id: entregaId, tenantId, status: 'pendente' as const };
      const entrega = await repositorio.findOne({ where: pendente, lock: { mode: 'for_no_key_update' } });
      const reivindicadaEm = new Date();
      if (!entrega || entrega.proximaTentativaEm > reivindicadaEm) return null;
      const tentativas = entrega.tentativas + 1;
      const assinatura = await gerenciador.getRepository(WebhookAssinaturaOrm).findOne({
        where: { id: entrega.assinaturaId, tenantId, ativo: true }
      });
      const decisao = entrega.payload['descartada'] === true ? 'ficha_indisponivel'
        : assinatura ? await decidirEntregaWebhook(gerenciador, tenantId, assinatura, entrega.evento, entrega.payload['dados'])
        : 'negada';
      if (decisao === 'ficha_indisponivel') {
        // A expressão usa a linha atual e preserva a unicidade ao remover a referência direta.
        await repositorio.update(pendente, {
          status: 'falhou',
          tentativas,
          ultimoErro: MOTIVO_DESCARTE_FICHA_INDISPONIVEL,
          recursoId: null,
          chaveDedupDescarte: () => 'coalesce(chave_dedup_descarte, sha256(uuid_send(recurso_id)))',
          payload: payloadSemDadosDaFicha(entrega.payload)
        });
        return null;
      }
      if (!assinatura || decisao !== 'permitida') {
        await repositorio.update(pendente, {
          status: 'falhou', tentativas,
          ultimoErro: assinatura ? 'A entrega perdeu autorização ou o paciente saiu da carteira.' : 'Assinatura de webhook desativada.'
        });
        return null;
      }

      // Persiste a mesma precisão que o finalizador usará para reconhecer esta reivindicação.
      const resultado = await repositorio.update(pendente, { status: 'processando', tentativas, atualizadoEm: reivindicadaEm });
      if (resultado.affected !== 1) return null;
      return {
        entrega,
        tentativas,
        reivindicadaEm,
        url: assinatura.url,
        segredo: this.criptografia.descriptografar(assinatura.segredoCriptografado)
      };
    });
  }

  private async finalizar(
    tenantId: string,
    reivindicada: EntregaReivindicada,
    resultado: { entregue: boolean; statusHttp?: number; erro?: string }
  ): Promise<void> {
    await this.executorTenant.executar(tenantId, async (gerenciador) => {
      const agora = new Date();
      const tentativas = reivindicada.tentativas;
      const estado = resultado.entregue
        ? { status: 'entregue' as const, entregueEm: agora, ultimoErro: null }
        : {
            status: tentativas >= MAXIMO_TENTATIVAS ? 'falhou' as const : 'pendente' as const,
            ultimoErro: resultado.erro,
            proximaTentativaEm: new Date(agora.getTime() + ATRASOS_MS[Math.min(tentativas - 1, ATRASOS_MS.length - 1)])
          };
      await gerenciador.getRepository(WebhookEntregaOrm).update(
        { id: reivindicada.entrega.id, tenantId, status: 'processando', atualizadoEm: reivindicada.reivindicadaEm },
        { ...estado, ultimoStatusHttp: resultado.statusHttp ?? null }
      );
    });
  }

  private async enviar(urlOriginal: string, corpo: string, cabecalhos: Record<string, string>): Promise<number> {
    const destino = await validarDestinoWebhook(urlOriginal);
    return new Promise<number>((resolver, rejeitar) => {
      const requisicao = https.request(
        {
          protocol: 'https:',
          hostname: destino.hostname,
          port: 443,
          path: `${destino.url.pathname}${destino.url.search}`,
          method: 'POST',
          ...(isIP(destino.hostname) ? {} : { servername: destino.hostname }),
          timeout: 8_000,
          headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(corpo),
            'User-Agent': 'OctaClin-Webhooks/1.0',
            ...cabecalhos
          },
          lookup: (_hostname, _opcoes, callback) => callback(null, destino.endereco, destino.familia)
        },
        (resposta) => {
          let bytes = 0;
          resposta.on('data', (trecho: Buffer) => {
            bytes += trecho.length;
            if (bytes > 64 * 1024) resposta.destroy(new Error('Resposta do webhook excedeu o limite.'));
          });
          resposta.on('end', () => resolver(resposta.statusCode ?? 0));
          resposta.on('error', rejeitar);
        }
      );
      requisicao.on('timeout', () => requisicao.destroy(new Error('Timeout na entrega do webhook.')));
      requisicao.on('error', rejeitar);
      requisicao.end(corpo);
    });
  }

  private statusHttpDoErro(erro: unknown): number | undefined {
    if (!erro || typeof erro !== 'object' || !('statusHttp' in erro)) return undefined;
    const valor = Number((erro as { statusHttp?: unknown }).statusHttp);
    return Number.isInteger(valor) ? valor : undefined;
  }

  private mensagemSegura(erro: unknown): string {
    const mensagem = erro instanceof Error ? erro.message : 'Falha desconhecida.';
    return mensagem.replace(/https?:\/\/[^\s]+/gi, '[url]').slice(0, 500);
  }
}
