import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DataSource, type EntityManager } from 'typeorm';
import { ServicoArmazenamentoObjetos } from '../../../infraestrutura/armazenamento/servico-armazenamento-objetos';
import { comConexaoCancelavel, ExecutorTenant } from '../../../infraestrutura/banco-dados/executor-tenant';
import { obterDataUltimoRegistroProntuario, PRAZO_RETENCAO_PRONTUARIO_MS } from '../../pacientes/aplicacao/ultimo-registro-prontuario';
import { TenantOrm } from '../../tenancy/infraestrutura/tenant.orm';
import { EVENTO_COPIA_FICHA_ELIMINADA, exclusaoAnexosHabilitada, HORIZONTE_ESCRITA_TARDIA_MS, TIPOS_COPIA_ANEXO } from './processador-copias-anexo';

const HORA_MS = 60 * 60_000;
/** Bem acima da validade da URL de envio (5 min): quem já a tinha quando a ficha foi eliminada ainda pode enviar. */
const ESPERA_ENVIO_TARDIO_MS = HORA_MS;
const ATRASO_ALERTA_MS = 24 * HORA_MS;
const LIMITE_CHAMADA_MS = 30_000;
/** Cada passo no banco de uma clínica. Depois disso a conexão é descartada e a rodada segue (R4-781-04). */
const LIMITE_BANCO_MS = 60_000;
/** Falhas seguidas que encerram o bucket naquela etapa da clínica, nesta rodada: o problema não é de um arquivo (R4-781-04 e 07). */
const MAXIMO_FALHAS_SEGUIDAS = 5;
/** Vale para tudo que a rodada começa, até cada chamada: ela não passa por cima da próxima, em uma hora (R4-781-04). */
const LIMITE_RODADA_MS = 50 * 60_000;
const LOTE = 50;

/**
 * Anexos (`a`) de ficha eliminada (`p`) sem a ausência confirmada pelo storage. `excluido` não basta: a reserva vencida e o
 * envio recusado ganham esse estado antes de uma exclusão que pode falhar (R4-781-02).
 */
const POR_APAGAR = `from arquivos_midia a join pacientes p on p.tenant_id = a.tenant_id and p.id = a.paciente_id
  where a.tenant_id = $1 and p.status_ciclo_vida = 'DELETED' and not (a.status = 'excluido' and a.metadados ? 'ausenciaConfirmadaEm')`;
/**
 * Anexo clínico que chegou a ser publicado. O estado não basta: antes da conferência por HEAD, `excluido` podia ser gravado
 * com o arquivo ainda no storage (R4-781-01). Envio que nunca foi publicado não é registro do prontuário.
 */
const CLINICO = `(a.categoria in ('exame', 'documento', 'foto', 'diario')
  and (a.status = 'confirmado' or a.confirmado_em is not null or a.chave_objeto like 'confirmados/%'))`;
/**
 * Ficha eliminada, há mais tempo que `$2`, com arquivos que ainda não foram comparados com o catálogo. Vale também para a que não
 * tem nenhum anexo: excluir uma série de fotos tira a última linha, sem saber de outra cópia (R4-781-07).
 */
const SEM_CONFERENCIA = `from pacientes p where p.tenant_id = $1 and p.status_ciclo_vida = 'DELETED'
  and coalesce(p.deleted_at, '-infinity') <= $2 and p.anexos_conferidos_em is null`;
/** Anexo clínico de uma das fichas ainda na guarda (`$2`). */
const EM_GUARDA = `(${CLINICO} and a.paciente_id = any($2::uuid[]))`;

/**
 * Fichas eliminadas com anexo clínico ainda na guarda de 20 anos, contada do último registro do prontuário, como na
 * eliminação (R4-781-01). Hoje uma ficha assim não chega a DELETED; só existe a eliminada antes dessa regra (#744). Sem
 * nenhum registro com data, o prazo não pode ser demonstrado e ela também fica. Apagar não tem volta e a guarda é obrigação legal.
 */
async function fichasNaGuarda(g: EntityManager, tenantId: string, agora: Date): Promise<string[]> {
  const fichas = await g.query<Array<{ id: string; anexo: Date }>>(
    `select a.paciente_id as id, max(coalesce(a.confirmado_em, a.criado_em)) as anexo ${POR_APAGAR} and ${CLINICO} group by a.paciente_id`, [tenantId]);
  const limite = agora.getTime() - PRAZO_RETENCAO_PRONTUARIO_MS;
  const naGuarda: string[] = [];
  for (const { id, anexo } of fichas) {
    const ultimo = await obterDataUltimoRegistroProntuario(g, tenantId, id);
    if (!ultimo || Math.max(ultimo.getTime(), anexo.getTime()) > limite) naGuarda.push(id);
  }
  return naGuarda;
}

/** Só contadores: nada identifica clínica, ficha ou arquivo. */
export interface ResultadoAnexosFichaEliminada {
  clinicas: number;
  apagados: number;
  falhas: number;
  /** Anexos na guarda de 20 anos em ficha já eliminada: esperam decisão, ninguém apaga. */
  retidos: number;
  /** Cópias sem dono encontradas em `confirmados/` e entregues ao `ProcessadorCopiasAnexo`. */
  copias: number;
  completa: boolean;
}

/** O tempo e os contadores de uma rodada. */
class Rodada {
  readonly total: ResultadoAnexosFichaEliminada = { clinicas: 0, apagados: 0, falhas: 0, retidos: 0, copias: 0, completa: false };
  private readonly fim = performance.now() + LIMITE_RODADA_MS;

  constructor(readonly agora: Date) {}

  get esgotada(): boolean { return performance.now() >= this.fim; }

  /** O que a operação pode durar: o próprio limite ou o que resta da rodada. */
  sinal(limiteMs: number): AbortSignal {
    return AbortSignal.timeout(Math.max(0, Math.ceil(Math.min(limiteMs, this.fim - performance.now()))));
  }
}

/** Falhas seguidas de cada bucket numa etapa de uma clínica. Um bucket fora do ar não segura o que está nos outros (R4-781-07). */
class FalhasPorBucket {
  private readonly seguidas = new Map<string, number>();

  falhou(bucket: string): void { this.seguidas.set(bucket, (this.seguidas.get(bucket) ?? 0) + 1); }
  respondeu(bucket: string): void { this.seguidas.delete(bucket); }
  desistiu(bucket: string): boolean { return (this.seguidas.get(bucket) ?? 0) >= MAXIMO_FALHAS_SEGUIDAS; }
  get desistidos(): string[] { return [...this.seguidas.keys()].filter((bucket) => this.desistiu(bucket)); }
}

/**
 * CV-04 D10 (decisão do proprietário): os anexos da ficha eliminada saem do storage depois do DELETED.
 *
 * O próprio registro do anexo é a fila: enquanto o storage não confirmar a ausência, a exclusão está pendente e a próxima
 * rodada tenta de novo. Não há tarefa a gravar na eliminação, e as fichas eliminadas antes desta rotina também entram.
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
    if (!exclusaoAnexosHabilitada()) return;
    await this.apagar(new Date());
  }

  async apagar(agora: Date): Promise<ResultadoAnexosFichaEliminada> {
    const rodada = new Rodada(agora);
    const r = rodada.total;
    try {
      // Toda clínica entra, inclusive suspensa. Ordem aleatória: se o tempo acabar no meio, a próxima rodada não para nas mesmas.
      const tenants = await comConexaoCancelavel(this.fonteDados, rodada.sinal(LIMITE_BANCO_MS), (g) =>
        g.getRepository(TenantOrm).createQueryBuilder('t').select('t.id', 'id').orderBy('random()').getRawMany<{ id: string }>());
      let cortada = false;
      for (const { id } of tenants) {
        if (rodada.esgotada) break;
        r.clinicas += 1;
        // R4-781-07: uma etapa não impede a outra. Um bucket que recusa exclusões ainda pode responder à listagem.
        for (const etapa of [this.apagarDaClinica, this.conferirCopiasDaClinica]) {
          try {
            if (!(await etapa.call(this, id, rodada, new FalhasPorBucket()))) cortada = true;
          } catch {
            // Banco: só esta etapa desta clínica fica para a próxima rodada (R4-781-04).
            r.falhas += 1;
          }
        }
      }
      r.completa = r.falhas === 0 && !cortada && r.clinicas === tenants.length;
    } catch {
      // Nem a lista de clínicas saiu: o que falta continua marcado e volta na próxima rodada.
      r.falhas += 1;
    }
    const resumo = `clinicas: ${r.clinicas}, apagados: ${r.apagados}, falhas: ${r.falhas}, na guarda de 20 anos: ${r.retidos}, copias sem dono: ${r.copias}`;
    if (!r.completa) this.logger.error(`Anexos de fichas eliminadas: rodada incompleta (${resumo}).`);
    else if (r.apagados || r.retidos || r.copias) this.logger.log(`Anexos de fichas eliminadas (${resumo}).`);
    return r;
  }

  private ler<T>(tenantId: string, rodada: Rodada, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
    return this.executorTenant.executar(tenantId, operacao, undefined, rodada.sinal(LIMITE_BANCO_MS));
  }

  /** Grava o que o storage acabou de responder. Não perde a resposta porque a rodada acabou durante ela: tem o limite inteiro. */
  private gravar<T>(tenantId: string, operacao: (g: EntityManager) => Promise<T>): Promise<T> {
    return this.executorTenant.executar(tenantId, operacao, undefined, AbortSignal.timeout(LIMITE_BANCO_MS));
  }

  /** Falso: o tempo da rodada acabou antes de terminar a clínica. */
  private async apagarDaClinica(tenantId: string, rodada: Rodada, falhas: FalhasPorBucket): Promise<boolean> {
    const { agora, total: r } = rodada;
    const naGuarda = await this.ler(tenantId, rodada, async (g) => {
      const fichas = await fichasNaGuarda(g, tenantId, agora);
      const [{ total }] = await g.query<Array<{ total: number }>>(`select count(*)::int as total ${POR_APAGAR} and ${EM_GUARDA}`, [tenantId, fichas]);
      r.retidos += total;
      return fichas;
    });
    const tentados: string[] = [];
    while (!rodada.esgotada) {
      const anexos = await this.ler(tenantId, rodada, (g) => g.query<Array<{ id: string; pacienteId: string; bucket: string; chave: string }>>(
        // Ordem aleatória: arquivos que sempre falham não ficam para sempre na frente dos outros.
        `select a.id, a.paciente_id as "pacienteId", a.bucket, a.chave_objeto as chave ${POR_APAGAR} and not ${EM_GUARDA}
           and coalesce(p.deleted_at, '-infinity') <= $3 and a.id <> all($4::uuid[]) and a.bucket <> all($5::text[]) order by random() limit ${LOTE}`,
        [tenantId, naGuarda, new Date(agora.getTime() - ESPERA_ENVIO_TARDIO_MS), tentados, falhas.desistidos]));
      if (!anexos.length) return true;
      for (const anexo of anexos) {
        if (rodada.esgotada) return false;
        if (falhas.desistiu(anexo.bucket)) continue;
        tentados.push(anexo.id);
        // Só a chave desta clínica e desta ficha: um registro errado não apaga o arquivo de outra.
        const daFicha = ['pendentes', 'confirmados'].some((prefixo) => anexo.chave.startsWith(`${prefixo}/${tenantId}/${anexo.pacienteId}/`));
        if (!daFicha) {
          r.falhas += 1;
          continue;
        }
        try {
          await this.armazenamento.excluirObjetoVerificado(anexo.bucket, anexo.chave, rodada.sinal(LIMITE_CHAMADA_MS));
          falhas.respondeu(anexo.bucket);
        } catch {
          // A mensagem do storage traz a chave, que contém os identificadores da ficha.
          r.falhas += 1;
          falhas.falhou(anexo.bucket);
          continue;
        }
        const [, gravados] = await this.gravar(tenantId, (g) => g.query<[unknown[], number]>(
          `update arquivos_midia a set status = 'excluido', excluido_em = case when status = 'excluido' then coalesce(excluido_em, $4::timestamptz) else $4::timestamptz end,
             nome_original_criptografado = null, hash_conteudo = null, metadados = jsonb_build_object('ausenciaConfirmadaEm', $5::text)
           where tenant_id = $1 and id = $2 and chave_objeto = $3 and not (status = 'excluido' and metadados ? 'ausenciaConfirmadaEm')`,
          [tenantId, anexo.id, anexo.chave, agora, agora.toISOString()]));
        r.apagados += gravados;
      }
    }
    return false;
  }

  /**
   * R4-781-07: antes de a tentativa ser registrada (R4-742-02), uma confirmação interrompida deixava em `confirmados/` uma
   * cópia que nenhuma tabela conhece. Uma vez por ficha eliminada, compara o que existe no storage com o catálogo e a outbox.
   * A cópia sem dono vira uma tentativa a conferir: quem apaga, tenta de novo e aparece na central é o `ProcessadorCopiasAnexo`,
   * que confere outra vez se a chave não foi publicada.
   *
   * O que um bucket mostrou é registrado mesmo que outro não responda. A ficha só fica conferida quando todos responderam.
   * Falso: o tempo da rodada acabou antes de terminar a clínica.
   */
  private async conferirCopiasDaClinica(tenantId: string, rodada: Rodada, falhas: FalhasPorBucket): Promise<boolean> {
    const { agora, total: r } = rodada;
    if (rodada.esgotada) return false;
    // Eliminação e cópia têm de ser mais velhas que isto: uma escrita atrasada ainda pode aparecer.
    const parada = new Date(agora.getTime() - HORIZONTE_ESCRITA_TARDIA_MS);
    const fichas = await this.ler(tenantId, rodada, (g) => g.query<Array<{ id: string }>>(`select p.id ${SEM_CONFERENCIA} order by random() limit ${LOTE}`, [tenantId, parada]));
    if (!fichas.length) return true;
    // O bucket de hoje e os outros em que a clínica já teve arquivo ou tentativa: a linha da própria ficha pode não existir mais.
    const conhecidos = await this.ler(tenantId, rodada, (g) => g.query<Array<{ bucket: string }>>(
      `select bucket from arquivos_midia where tenant_id = $1
       union select payload ->> 'bucket' from outbox_eventos where tenant_id = $1 and tipo = any($2) and payload ->> 'bucket' <> ''`, [tenantId, TIPOS_COPIA_ANEXO]));
    const buckets = [...new Set([this.armazenamento.bucket, ...conhecidos.map(({ bucket }) => bucket)])];
    for (const { id } of fichas) {
      const antigas: Array<{ bucket: string; chave: string }> = [];
      let terminou = true;
      for (const bucket of buckets) {
        if (rodada.esgotada || falhas.desistiu(bucket)) {
          terminou = false;
          continue;
        }
        try {
          for (const objeto of await this.armazenamento.listarObjetos(bucket, `confirmados/${tenantId}/${id}/`, rodada.sinal(LIMITE_CHAMADA_MS))) {
            if (objeto.modificadoEm > parada) terminou = false;
            else antigas.push({ bucket, chave: objeto.chave });
          }
          falhas.respondeu(bucket);
        } catch {
          r.falhas += 1;
          falhas.falhou(bucket);
          terminou = false;
        }
      }
      if (antigas.length || terminou) r.copias += await this.gravar(tenantId, (g) => this.registrarCopias(g, tenantId, id, antigas, terminou ? agora : undefined));
      if (rodada.esgotada) return false;
    }
    return true;
  }

  /**
   * R4-781-10: a ficha fica travada até o fim, então dois processos não registram a mesma cópia. Quem chega depois relê a ficha e,
   * no comando seguinte, o que o primeiro gravou.
   */
  private async registrarCopias(g: EntityManager, tenantId: string, pacienteId: string, copias: Array<{ bucket: string; chave: string }>, conferidaEm?: Date): Promise<number> {
    const [porConferir] = await g.query<unknown[]>(
      `select 1 from pacientes where tenant_id = $1 and id = $2 and status_ciclo_vida = 'DELETED' and anexos_conferidos_em is null for no key update`, [tenantId, pacienteId]);
    if (!porConferir) return 0;
    const novas = await g.query<unknown[]>(
      `insert into outbox_eventos(tenant_id, tipo, status, payload)
       select $1::uuid, $2::text, 'pendente', jsonb_build_object('bucket', o.bucket, 'chaveObjeto', o.chave)
         from jsonb_to_recordset($3::jsonb) as o(bucket text, chave text)
        where not exists (select 1 from arquivos_midia a where a.tenant_id = $1 and a.bucket = o.bucket and a.chave_objeto = o.chave)
          and not exists (select 1 from outbox_eventos e where e.tenant_id = $1 and e.tipo = any($4) and e.status <> 'processado'
            and e.payload ->> 'bucket' = o.bucket and e.payload ->> 'chaveObjeto' = o.chave)
       returning id`, [tenantId, EVENTO_COPIA_FICHA_ELIMINADA, JSON.stringify(copias), TIPOS_COPIA_ANEXO]);
    if (conferidaEm) await g.query('update pacientes set anexos_conferidos_em = $3 where tenant_id = $1 and id = $2', [tenantId, pacienteId, conferidaEm]);
    return novas.length;
  }
}

/** Para a central operacional: o arquivo que já devia ter saído e a ficha que já devia ter sido conferida há um dia. O que está na guarda não conta. */
export async function contarAnexosAtrasados(g: EntityManager, tenantId: string, agora: Date): Promise<number> {
  const [{ total }] = await g.query<Array<{ total: string }>>(
    `select count(*) as total ${POR_APAGAR} and not ${EM_GUARDA} and coalesce(p.deleted_at, '-infinity') <= $3`,
    [tenantId, await fichasNaGuarda(g, tenantId, agora), new Date(agora.getTime() - ATRASO_ALERTA_MS)]);
  const [{ fichas }] = await g.query<Array<{ fichas: string }>>(`select count(*) as fichas ${SEM_CONFERENCIA}`,
    [tenantId, new Date(agora.getTime() - HORIZONTE_ESCRITA_TARDIA_MS - ATRASO_ALERTA_MS)]);
  return Number(total) + Number(fichas);
}
