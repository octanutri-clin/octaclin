import { In, IsNull, Not, Repository } from 'typeorm';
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
  const [ultima] = await repositorio.find({
    select: { id: true, chaveAvisoLogico: true, status: true },
    where: filtro.incluirTentativas
      ? [{ ...base, status: 'enviado' }, { ...base, tentativaExternaEm: Not(IsNull()) }]
      : { ...base, status: 'enviado' },
    order: {
      tentativaExternaEm: { direction: 'DESC', nulls: 'LAST' },
      enviadoEm: { direction: 'DESC', nulls: 'LAST' },
      criadoEm: 'DESC',
      id: 'DESC'
    },
    take: 1
  });
  return ultima;
}

/**
 * R4-691-39 (rodada 24): solicitação explícita do mesmo aviso lógico (mesma chave cega) ainda na fila, por outro
 * id. O automático que pega o lock antes dela cede a vez: a explícita vai sair de qualquer forma. Só `pendente` e
 * `processando` contam; uma explícita `falhou` sem tentativa externa não garante saída e não cala o automático.
 */
export async function explicitoPendenteDoAviso(
  repositorio: Repository<MensagemNotificacaoOrm>,
  filtro: { tenantId: string; consultaId: string; canalId: string; excluirId: string; chaveAvisoLogico: string }
): Promise<boolean> {
  const encontradas = await repositorio.find({
    select: { id: true },
    where: {
      tenantId: filtro.tenantId,
      avisoConsultaId: filtro.consultaId,
      canalId: filtro.canalId,
      id: Not(filtro.excluirId),
      reenvioExplicito: true,
      chaveAvisoLogico: filtro.chaveAvisoLogico,
      status: In(['pendente', 'processando'])
    },
    take: 1
  });
  return encontradas.length > 0;
}
