import { Logger } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TenantOrm } from '../../modulos/tenancy/infraestrutura/tenant.orm';

export const TIMEOUT_PADRAO_TENANT_MS = 120_000;
/** Cada passo da trava: abrir a conexão, obter e liberar (R4-781-04). */
const LIMITE_TRAVA_MS = 30_000;

export interface ResultadoRodadaPorTenant {
  tenantsAvaliados: number;
  tenantsComFalha: number;
  tenantsExpirados: number;
  /** Tenants que outra instancia ja estava processando nesta mesma rodada. */
  tenantsIgnoradosPorTrava: number;
}

interface OpcoesRodadaPorTenant {
  /** Tempo maximo por tenant antes de seguir para o proximo. */
  timeoutMs?: number;
  /** Inclui clínica que não está ativa. Só para limpeza sem efeito para o paciente ou a clínica. */
  incluirInativos?: boolean;
  /** R4-781-08: o log leva só contadores e o código do erro, sem clínica nem mensagem, que pode repetir chaves e identificadores. */
  logSemIdentificacao?: boolean;
}

class ErroTimeoutTenant extends Error {}

/**
 * Percorre os tenants ativos aplicando `operacao` em cada um, isolado dos demais.
 *
 * Existe porque o laco "busca tenants ativos e itera" estava repetido em todos os
 * processadores agendados, e nem todos isolavam a falha: uma excecao em um tenant
 * derrubava silenciosamente todos os que viriam depois na mesma rodada.
 *
 * O timeout nao cancela a operacao travada — JavaScript nao permite isso. Ele apenas
 * impede que um tenant lento prenda a fila inteira: a rodada segue para o proximo e
 * registra o estouro, em vez de nenhum tenant seguinte ser processado.
 */
export async function executarPorTenantAtivo(
  fonteDados: DataSource,
  logger: Logger,
  rotulo: string,
  operacao: (tenantId: string) => Promise<void>,
  opcoes: OpcoesRodadaPorTenant = {}
): Promise<ResultadoRodadaPorTenant> {
  const timeoutMs = opcoes.timeoutMs ?? TIMEOUT_PADRAO_TENANT_MS;
  const tenants = await fonteDados.getRepository(TenantOrm).find(opcoes.incluirInativos ? {} : { where: { status: 'ativo' } });
  const resultado: ResultadoRodadaPorTenant = {
    tenantsAvaliados: tenants.length,
    tenantsComFalha: 0,
    tenantsExpirados: 0,
    tenantsIgnoradosPorTrava: 0
  };

  const anonimo = opcoes.logSemIdentificacao;
  let primeiroErro = '';

  for (const tenant of tenants) {
    try {
      // R4-781-04: a falha da trava, ao obter ou ao liberar, tambem fica no tenant dela.
      const trava = await tentarTravar(fonteDados, rotulo, tenant.id);
      if (!trava) {
        resultado.tenantsIgnoradosPorTrava += 1;
        if (!anonimo) logger.log(`${rotulo}: tenant ${tenant.id} ja esta sendo processado por outra instancia.`);
        continue;
      }
      try {
        await comTimeout(operacao(tenant.id), timeoutMs);
      } finally {
        await trava.liberar();
      }
    } catch (erro) {
      if (erro instanceof ErroTimeoutTenant) {
        resultado.tenantsExpirados += 1;
        if (!anonimo) logger.error(`${rotulo}: tenant ${tenant.id} excedeu ${timeoutMs}ms e ficou para a proxima rodada.`);
        continue;
      }
      resultado.tenantsComFalha += 1;
      primeiroErro ||= descreverErroSemConteudo(erro);
      if (!anonimo) logger.warn(
        `${rotulo}: falha no tenant ${tenant.id}: ${erro instanceof Error ? erro.message : 'erro desconhecido'}`
      );
    }
  }

  const { tenantsComFalha, tenantsExpirados, tenantsIgnoradosPorTrava } = resultado;
  if (anonimo && (tenantsComFalha || tenantsExpirados)) {
    logger.warn(`${rotulo}: rodada incompleta (avaliadas: ${tenants.length}, com falha: ${tenantsComFalha}, sem tempo: ${tenantsExpirados}, em outra instancia: ${tenantsIgnoradosPorTrava}${primeiroErro && `; ${primeiroErro}`}).`);
  }

  return resultado;
}

/**
 * R4-741-08: aplica `operacao` a cada item do lote de um tenant, um de cada vez, sem deixar o erro de um item parar os
 * seguintes. Cada operacao abre a propria transacao, entao o rollback fica no item que falhou.
 *
 * O aviso leva so a contagem e o tipo do primeiro erro: a mensagem do banco pode repetir valores da linha.
 */
export async function executarPorItem<T>(
  logger: Logger,
  rotulo: string,
  itens: readonly T[],
  operacao: (item: T) => Promise<void>
): Promise<number> {
  let falhas = 0;
  let primeiroErro = '';
  for (const item of itens) {
    try {
      await operacao(item);
    } catch (erro) {
      falhas += 1;
      primeiroErro ||= descreverErroSemConteudo(erro);
    }
  }
  if (falhas) logger.warn(`${rotulo}: ${falhas} de ${itens.length} itens falharam nesta rodada (${primeiroErro}).`);
  return falhas;
}

/** Classe do erro e, quando for do banco, o SQLSTATE. Nunca a mensagem. */
export function descreverErroSemConteudo(erro: unknown): string {
  const nome = erro instanceof Error ? erro.constructor.name : 'erro desconhecido';
  const codigo = (erro as { code?: unknown } | null)?.code;
  return typeof codigo === 'string' && /^[0-9A-Z]{5}$/.test(codigo) ? `${nome}, SQLSTATE ${codigo}` : nome;
}

/**
 * Trava de rodada, exigida pelo aceite da Fase 201: duas instancias concorrentes
 * produzem no maximo um efeito externo por evento.
 *
 * Os processadores que consomem fila reivindicam item a item antes do efeito
 * externo, e isso basta para eles. Os que rodam por `@Cron` nao tem item para
 * reivindicar: o mesmo horario dispara em toda instancia, e um processador que
 * le candidatos, envia e so depois registra — como o recall de inatividade —
 * mandaria a mesma mensagem duas vezes ao mesmo paciente.
 *
 * Advisory lock em vez de tabela nova: a garantia e de rodada, nao de dado, e
 * nao vale uma migration com DDL em producao. A trava vive na sessao de um
 * QueryRunner dedicado, entao ela cai sozinha se o processo morrer no meio da
 * rodada, sem deixar tenant preso ate alguem limpar registro na mao.
 *
 * A chave e por (rotulo, tenant): rodadas diferentes do mesmo tenant nao se
 * bloqueiam.
 *
 * R4-781-04: cada passo tem limite de tempo. Se obter ou liberar falha, nao se sabe se a trava ficou: a conexao e
 * derrubada, e a trava cai com a sessao.
 */
async function tentarTravar(
  fonteDados: DataSource,
  rotulo: string,
  tenantId: string
): Promise<{ liberar: () => Promise<void> } | null> {
  const chaveRodada = hash32(rotulo);
  const chaveTenant = hash32(tenantId);
  const executor = fonteDados.createQueryRunner();
  const conexao = executor.connect();
  let cliente: unknown;
  try {
    cliente = await comTimeout(conexao, LIMITE_TRAVA_MS, new Error('Conexao da trava sem resposta.'));
  } catch (erro) {
    // Se ela ainda chegar, volta para o conjunto.
    void conexao.then(() => executor.release()).catch(() => undefined);
    throw erro;
  }

  const consultar = async (sql: string) => {
    try {
      return await comTimeout(executor.query(sql, [chaveRodada, chaveTenant]), LIMITE_TRAVA_MS, new Error('Trava da rodada sem resposta.'));
    } catch (erro) {
      // `end` do driver derruba o soquete quando ha consulta em curso, em vez de esperar por ela.
      void (cliente as { end(): Promise<void> }).end().catch(() => undefined);
      await executor.release();
      throw erro;
    }
  };

  const linhas = await consultar('SELECT pg_try_advisory_lock($1, $2) AS obtida');
  if (!linhas?.[0]?.obtida) {
    await executor.release();
    return null;
  }
  return {
    liberar: async () => {
      await consultar('SELECT pg_advisory_unlock($1, $2)');
      await executor.release();
    }
  };
}

/** FNV-1a de 32 bits, com sinal, porque pg_try_advisory_lock recebe int4. */
function hash32(valor: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < valor.length; i += 1) {
    hash ^= valor.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash | 0;
}

function comTimeout<T>(promessa: Promise<T>, timeoutMs: number, erro: Error = new ErroTimeoutTenant()): Promise<T> {
  let temporizador: NodeJS.Timeout;
  const expiracao = new Promise<never>((_, rejeitar) => {
    temporizador = setTimeout(() => rejeitar(erro), timeoutMs);
  });

  return Promise.race([promessa, expiracao]).finally(() => clearTimeout(temporizador)) as Promise<T>;
}
