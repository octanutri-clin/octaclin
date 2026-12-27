import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';

const HORA_MS = 60 * 60_000;
/** Bem acima da validade da URL de envio (5 min): quem já a tinha quando a ficha foi eliminada ainda pode enviar. */
const ESPERA_ENVIO_TARDIO_MS = HORA_MS;
const ATRASO_ALERTA_MS = 24 * HORA_MS;
const LIMITE_CHAMADA_MS = 30_000;
/** Falhas seguidas que indicam storage fora do ar, e não um arquivo com problema. */
const MAXIMO_FALHAS_SEGUIDAS = 5;
const LOTE = 50;

/** Anexos (`a`) de ficha eliminada (`p`) que ainda não saíram do storage. */
const POR_APAGAR = `from arquivos_midia a join pacientes p on p.tenant_id = a.tenant_id and p.id = a.paciente_id
  where a.tenant_id = $1 and p.status_ciclo_vida = 'DELETED' and a.status <> 'excluido'`;
/**
 * Ainda na guarda de 20 anos do prontuário. Hoje um anexo destes impede a ficha de chegar a DELETED; só existe em ficha
 * eliminada antes dessa regra (#744). Não sai por rotina: apagar não tem volta e a guarda é obrigação legal.
 */
const EM_GUARDA = `(a.status = 'confirmado' and a.categoria in ('exame', 'documento', 'foto', 'diario')
  and coalesce(a.confirmado_em, a.criado_em) > $2::timestamptz - interval '20 years')`;

/** Só contadores: nada identifica clínica, ficha ou arquivo. */
export interface ResultadoAnexosFichaEliminada {
  clinicas: number;
  apagados: number;
  falhas: number;
  /** Anexos na guarda de 20 anos em ficha já eliminada: esperam decisão, ninguém apaga. */
  retidos: number;
  completa: boolean;
}

/**
 * CV-04 D10 (decisão do proprietário): os anexos da ficha eliminada saem do storage depois do DELETED.
 *
 * O próprio registro do anexo é a fila: enquanto não estiver `excluido`, a exclusão está pendente e a próxima rodada
 * tenta de novo. Não há tarefa a gravar na eliminação, e as fichas eliminadas antes desta rotina também entram.
 *
 * O storage é chamado sem transação aberta. Repetir é seguro, então dois processos juntos não precisam de reserva.
 */
@Injectable()
export class ProcessadorAnexosFichaEliminada {
  private readonly logger = new Logger(ProcessadorAnexosFichaEliminada.name);

  constructor(
    private readonly fonteDados: DataSource,
    private readonly executorTenant: ExecutorTenant,
    private readonly armazenamento: ServicoArmazenamentoObjetos
  ) {}

  @Cron('0 53 * * * *')
  async executarRodada(): Promise<void> {
    await this.apagar(new Date());
  }

  async apagar(agora: Date): Promise<ResultadoAnexosFichaEliminada> {
    const r: ResultadoAnexosFichaEliminada = { clinicas: 0, apagados: 0, falhas: 0, retidos: 0, completa: false };
    try {
      // Toda clínica entra, inclusive suspensa.
      const tenants = await this.fonteDados.getRepository(TenantOrm).find({ select: { id: true }, order: { id: 'ASC' } });
      const seguidas = { falhas: 0 };
      for (const { id } of tenants) {
        if (seguidas.falhas >= MAXIMO_FALHAS_SEGUIDAS) break;
        r.clinicas += 1;
        await this.apagarDaClinica(id, agora, r, seguidas);
      }
      r.completa = r.falhas === 0;
    } catch {
      // Banco indisponível: o que falta continua marcado e volta na próxima rodada.
    }
    const resumo = `clinicas: ${r.clinicas}, apagados: ${r.apagados}, falhas: ${r.falhas}, na guarda de 20 anos: ${r.retidos}`;
    if (!r.completa) this.logger.error(`Anexos de fichas eliminadas: rodada incompleta (${resumo}).`);
    else if (r.apagados || r.retidos) this.logger.log(`Anexos de fichas eliminadas (${resumo}).`);
    return r;
  }

  private async apagarDaClinica(tenantId: string, agora: Date, r: ResultadoAnexosFichaEliminada, seguidas: { falhas: number }): Promise<void> {
    await this.executorTenant.executar(tenantId, async (g) => {
      const [{ total }] = await g.query<Array<{ total: number }>>(`select count(*)::int as total ${POR_APAGAR} and ${EM_GUARDA}`, [tenantId, agora]);
      r.retidos += total;
      // O arquivo já saiu em outro fluxo; o nome dele e o resto do registro saem com a ficha.
      await g.query(`update arquivos_midia a set nome_original_criptografado = null, hash_conteudo = null, metadados = '{}'::jsonb
        from pacientes p where a.tenant_id = $1 and p.tenant_id = a.tenant_id and p.id = a.paciente_id and p.status_ciclo_vida = 'DELETED'
          and a.status = 'excluido' and (a.nome_original_criptografado is not null or a.hash_conteudo is not null or a.metadados <> '{}'::jsonb)`, [tenantId]);
    });
    const tentados: string[] = [];
    while (seguidas.falhas < MAXIMO_FALHAS_SEGUIDAS) {
      const anexos = await this.executorTenant.executar(tenantId, (g) => g.query<Array<{ id: string; pacienteId: string; bucket: string; chave: string }>>(
        // Ordem aleatória: arquivos que sempre falham não ficam para sempre na frente dos outros.
        `select a.id, a.paciente_id as "pacienteId", a.bucket, a.chave_objeto as chave ${POR_APAGAR} and not ${EM_GUARDA}
           and coalesce(p.deleted_at, '-infinity') <= $3 and a.id <> all($4::uuid[]) order by random() limit ${LOTE}`,
        [tenantId, agora, new Date(agora.getTime() - ESPERA_ENVIO_TARDIO_MS), tentados]));
      if (!anexos.length) return;
      for (const anexo of anexos) {
        if (seguidas.falhas >= MAXIMO_FALHAS_SEGUIDAS) return;
        tentados.push(anexo.id);
        // Só a chave desta clínica e desta ficha: um registro errado não apaga o arquivo de outra.
        const daFicha = ['pendentes', 'confirmados'].some((prefixo) => anexo.chave.startsWith(`${prefixo}/${tenantId}/${anexo.pacienteId}/`));
        if (!daFicha) {
          r.falhas += 1;
          continue;
        }
        try {
          await this.armazenamento.excluirObjetoVerificado(anexo.bucket, anexo.chave, AbortSignal.timeout(LIMITE_CHAMADA_MS));
          seguidas.falhas = 0;
        } catch {
          // A mensagem do storage traz a chave, que contém os identificadores da ficha.
          r.falhas += 1;
          seguidas.falhas += 1;
          continue;
        }
        const [, gravados] = await this.executorTenant.executar(tenantId, (g) => g.query<[unknown[], number]>(
          `update arquivos_midia set status = 'excluido', excluido_em = $4, nome_original_criptografado = null, hash_conteudo = null, metadados = '{}'::jsonb
           where tenant_id = $1 and id = $2 and chave_objeto = $3 and status <> 'excluido'`, [tenantId, anexo.id, anexo.chave, agora]));
        r.apagados += gravados;
      }
    }
  }
}

/** Para a central operacional: o que já devia ter saído há um dia. O que está na guarda não conta. */
export async function contarAnexosAtrasados(g: EntityManager, tenantId: string, agora: Date): Promise<number> {
  const [{ total }] = await g.query<Array<{ total: string }>>(
    `select count(*) as total ${POR_APAGAR} and not ${EM_GUARDA} and coalesce(p.deleted_at, '-infinity') <= $3`,
    [tenantId, agora, new Date(agora.getTime() - ATRASO_ALERTA_MS)]);
  return Number(total);
}
