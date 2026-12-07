import { NextRequest } from 'next/server';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { encaminharPortalPlanos, MENSAGEM_TROCA_RESULTADO_INCERTO, MENSAGENS_ERRO_TROCA_PORTAL, respostaErroPortalPlanos } from '@/lib/server/erros-portal-planos';
import { ErroCorpoAcimaDoLimite, lerCorpoLimitado } from '../../../../../../pacientes/[id]/planos-alimentares/_proxy';

/** O corpo é `{ substituicaoId? }`; 2 KiB sobram. */
const LIMITE_CORPO_ESCOLHA = 2 * 1024;

export async function POST(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  let body: string;
  try { body = await lerCorpoLimitado(request, LIMITE_CORPO_ESCOLHA); }
  catch (erro) { return respostaErroPortalPlanos(erro instanceof ErroCorpoAcimaDoLimite ? 413 : 400, MENSAGENS_ERRO_TROCA_PORTAL); }
  // A tela mostra a mensagem daqui; o corpo de erro do backend nunca chega ao paciente.
  // Recusa (4xx) diz que nada foi registrado; falha do servidor ou da conexão diz que o resultado é incerto.
  return encaminharPortalPlanos(
    () => requisitarBackendAutenticado(`/portal/paciente/plano-alimentar/itens/${encodeURIComponent(itemId)}/escolha`, { method: 'POST', body }),
    MENSAGENS_ERRO_TROCA_PORTAL,
    { mensagemFalhaServidor: MENSAGEM_TROCA_RESULTADO_INCERTO }
  );
}
