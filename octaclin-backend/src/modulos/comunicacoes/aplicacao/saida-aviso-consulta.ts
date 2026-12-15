import { And, In, IsNull, MoreThan, Not, Repository } from 'typeorm';
import { MensagemNotificacaoOrm } from '../infraestrutura/mensagem-notificacao.orm';

export interface FiltroSaidaAvisoConsulta {
  tenantId: string;
  consultaId: string;
  canalId: string;
  /** Mensagem que está sendo decidida; não conta como saída anterior. */
  excluirId?: string;
  /** Conta também a tentativa externa sem confirmação (falha ambígua no provedor). */
  incluirTentativas: boolean;
}

/**
 * R4-691-39/48: última mensagem do aviso de uma consulta que saiu (ou pode ter saído) por um canal, pelas colunas
 * indexadas `aviso_consulta_id`/`canal_id` (índice `ix_mensagens_notificacao_aviso_consulta`), sem varrer o JSONB.
 * A identidade do aviso lógico é comparada pela chave cega. Usar só a última saída mantém o A → B → A: quando a
 * consulta volta a um conteúdo já enviado depois de outro aviso, o paciente recebeu por último o aviso B, e o A
 * precisa sair de novo.
 *
 * R4-691-50: "última" é a da ocorrência que qualifica a linha como saída (tentativa externa e, sem ela, a
 * confirmação de envio), não a da criação: um substituto criado depois pode ter saído antes. O desempate final
 * é pela criação e pelo id, para a ordem ser determinística.
 */
export async function ultimaSaidaAvisoConsulta(
  repositorio: Repository<MensagemNotificacaoOrm>,
  filtro: FiltroSaidaAvisoConsulta
): Promise<Pick<MensagemNotificacaoOrm, 'id' | 'chaveAvisoLogico' | 'status'> | undefined> {
  const base = {
    tenantId: filtro.tenantId,
    avisoConsultaId: filtro.consultaId,
    canalId: filtro.canalId,
    ...(filtro.excluirId ? { id: Not(filtro.excluirId) } : {})
  };
  // R4-691-50 (rodada 25): a data da saída é a tentativa externa ou, sem ela (linha sem a marca), a confirmação de
  // envio. Uma ordenação coluna a coluna preferiria qualquer tentativa a uma entrega mais recente sem marca. As
  // saídas de uma consulta num canal são poucas (cada uma nasce de uma ação sobre a consulta); o lote é limitado e
  // ordenado aqui pela data efetiva.
  const [ultima] = await saidasOrdenadas(repositorio, base, filtro.incluirTentativas);
  return ultima;
}

/**
 * R4-703-04: id da última saída (entrega ou tentativa externa), no canal, de um aviso lógico da consulta diferente
 * de `chaveAvisoLogico`. É a âncora da ocorrência do primeiro aviso: no A → B → A, a volta a A ancora em B e ganha
 * outra mensagem; operações concorrentes da mesma volta leem a mesma âncora e pedem a mesma mensagem; e o A que
 * sai depois não muda a âncora da própria ocorrência.
 */
/**
 * R4-703-06/09: uma consulta só, no PostgreSQL. O aviso atual é excluído antes do limite (`is distinct from`: a linha
 * legada sem chave conta como outro aviso), e a ordem usa a data efetiva da saída (tentativa externa ou, sem ela, a
 * entrega, R4-691-50) na precisão do banco (microssegundos), com desempate pela criação e pelo id. Roda no
 * gerenciador da transação do tenant (RLS) e ainda filtra o tenant explicitamente; usa o índice parcial
 * `ix_mensagens_notificacao_aviso_consulta`.
 */
export const SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO = `select id from mensagens_notificacao
  where tenant_id = $1 and aviso_consulta_id = $2 and canal_id = $3
    and chave_aviso_logico is distinct from $4
    and (status = 'enviado' or tentativa_externa_em is not null)
  order by coalesce(tentativa_externa_em, enviado_em) desc nulls last, criado_em desc, id desc
  limit 1`;

export async function ultimaSaidaDeOutroAvisoConsulta(
  repositorio: Repository<MensagemNotificacaoOrm>,
  filtro: { tenantId: string; consultaId: string; canalId: string; chaveAvisoLogico: string }
): Promise<string | undefined> {
  const linhas = (await repositorio.query(SQL_ULTIMA_SAIDA_DE_OUTRO_AVISO, [
    filtro.tenantId, filtro.consultaId, filtro.canalId, filtro.chaveAvisoLogico
  ])) as Array<{ id: string }>;
  return linhas[0]?.id;
}

/** Saídas do canal, da mais recente para a mais antiga pela data efetiva da saída (R4-691-50). */
async function saidasOrdenadas(
  repositorio: Repository<MensagemNotificacaoOrm>,
  base: Record<string, unknown>,
  incluirTentativas: boolean
): Promise<Array<Pick<MensagemNotificacaoOrm, 'id' | 'chaveAvisoLogico' | 'status'>>> {
  const candidatas = await repositorio.find({
    select: { id: true, chaveAvisoLogico: true, status: true, tentativaExternaEm: true, enviadoEm: true, criadoEm: true },
    where: incluirTentativas
      ? [{ ...base, status: 'enviado' }, { ...base, tentativaExternaEm: Not(IsNull()) }]
      : { ...base, status: 'enviado' },
    order: { criadoEm: 'DESC', id: 'DESC' },
    take: LIMITE_SAIDAS_AVISO
  });
  return ordenarPorSaidaEfetiva(candidatas);
}

/** R4-691-50: da saída efetiva mais recente para a mais antiga; desempate pela criação e pelo id. */
function ordenarPorSaidaEfetiva(linhas: MensagemNotificacaoOrm[]): MensagemNotificacaoOrm[] {
  const instante = (data?: Date | null) => (data ? new Date(data).getTime() : Number.NEGATIVE_INFINITY);
  const efetiva = (linha: MensagemNotificacaoOrm) => instante(linha.tentativaExternaEm ?? linha.enviadoEm);
  return [...linhas].sort((a, b) =>
    efetiva(b) - efetiva(a) ||
    instante(b.criadoEm) - instante(a.criadoEm) ||
    (a.id < b.id ? 1 : a.id > b.id ? -1 : 0));
}

/** Teto do lote de saídas de um aviso por consulta e canal (as mais recentemente criadas). */
export const LIMITE_SAIDAS_AVISO = 200;

/** Rodada 26 (R4-691-54): tamanho da página de explícitas pendentes; o worker percorre todas as páginas. */
export const TAMANHO_PAGINA_EXPLICITOS = 20;

/**
 * R4-691-39 (rodada 24) / R4-691-51/54: uma página das solicitações explícitas do mesmo aviso lógico (mesma chave
 * cega) ainda na fila, por outro id. O automático só cede a uma que ainda sairia (o worker confere o template de
 * cada uma). Só `pendente` e `processando` contam; uma explícita `falhou` sem tentativa externa não garante saída e
 * não cala o automático.
 *
 * Rodada 27 (R4-691-54): paginação por cursor de id (`id > depoisDe`, ordem por id), não por OFFSET. A ordem entre
 * candidatas é irrelevante (basta uma elegível); o id é único e exato, ao contrário de `criado_em` com precisão de
 * microssegundos que um `Date` do JS truncaria. Uma linha já lida que sai da fila não desloca as seguintes.
 */
export async function explicitosPendentesDoAviso(
  repositorio: Repository<MensagemNotificacaoOrm>,
  filtro: { tenantId: string; consultaId: string; canalId: string; excluirId: string; chaveAvisoLogico: string },
  depoisDe?: string
): Promise<Pick<MensagemNotificacaoOrm, 'id' | 'templateId' | 'payload' | 'conteudoCriptografado'>[]> {
  return repositorio.find({
    select: { id: true, templateId: true, payload: true, conteudoCriptografado: true },
    where: {
      tenantId: filtro.tenantId,
      avisoConsultaId: filtro.consultaId,
      canalId: filtro.canalId,
      id: depoisDe === undefined ? Not(filtro.excluirId) : And(Not(filtro.excluirId), MoreThan(depoisDe)),
      reenvioExplicito: true,
      chaveAvisoLogico: filtro.chaveAvisoLogico,
      status: In(['pendente', 'processando'])
    },
    order: { id: 'ASC' },
    take: TAMANHO_PAGINA_EXPLICITOS
  });
}
