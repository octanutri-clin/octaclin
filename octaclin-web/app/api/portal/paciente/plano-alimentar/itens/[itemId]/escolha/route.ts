import { NextRequest, NextResponse } from 'next/server';
import { ErroSessaoAusente, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { CABECALHOS_PORTAL_PLANOS, MENSAGENS_ERRO_TROCA_PORTAL, respostaErroPortalPlanos } from '@/lib/server/erros-portal-planos';
import { ErroCorpoAcimaDoLimite, lerCorpoLimitado } from '../../../../../../pacientes/[id]/planos-alimentares/_proxy';

/** O corpo é `{ substituicaoId? }`; 2 KiB sobram. */
const LIMITE_CORPO_ESCOLHA = 2 * 1024;

export async function POST(request: NextRequest, { params }: { params: Promise<{ itemId: string }> }) {
  const { itemId } = await params;
  try {
    let body: string;
    try { body = await lerCorpoLimitado(request, LIMITE_CORPO_ESCOLHA); }
    catch (erro) { return respostaErroPortalPlanos(erro instanceof ErroCorpoAcimaDoLimite ? 413 : 400, MENSAGENS_ERRO_TROCA_PORTAL); }
    const resposta = await requisitarBackendAutenticado(
      `/portal/paciente/plano-alimentar/itens/${encodeURIComponent(itemId)}/escolha`,
      { method: 'POST', body }
    );
    // O corpo de erro do backend nunca chega ao paciente; a tela mostra a mensagem daqui.
    if (resposta.status >= 400) return respostaErroPortalPlanos(resposta.status, MENSAGENS_ERRO_TROCA_PORTAL, resposta);
    return new NextResponse(await resposta.text(), {
      status: resposta.status,
      headers: { ...CABECALHOS_PORTAL_PLANOS, 'Content-Type': resposta.headers.get('Content-Type') ?? CABECALHOS_PORTAL_PLANOS['Content-Type'] }
    });
  } catch (erro) {
    if (erro instanceof ErroSessaoAusente) return respostaErroPortalPlanos(401, MENSAGENS_ERRO_TROCA_PORTAL);
    throw erro;
  }
}
