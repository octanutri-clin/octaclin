import { IsNull, Not, Repository } from 'typeorm';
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
  const [ultima] = await repositorio.find({
    select: { id: true, chaveAvisoLogico: true, status: true },
    where: filtro.incluirTentativas
      ? [{ ...base, status: 'enviado' }, { ...base, tentativaExternaEm: Not(IsNull()) }]
      : { ...base, status: 'enviado' },
    order: { criadoEm: 'DESC', id: 'DESC' },
    take: 1
  });
  return ultima;
}
