import { NextResponse } from 'next/server';
import { ErroSessaoAusente, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { CABECALHOS_PORTAL_PLANOS, MENSAGENS_ERRO_PORTAL_PLANOS, respostaErroPortalPlanos } from '@/lib/server/erros-portal-planos';

interface Params { params: Promise<{ planoId: string }> }

export async function GET(_request: Request, props: Params) {
  const { planoId } = await props.params;
  try {
    const resposta = await requisitarBackendAutenticado(`/portal/paciente/planos-alimentares/${encodeURIComponent(planoId)}`);
    // O corpo de erro do backend nunca chega ao paciente.
    if (resposta.status >= 400) return respostaErroPortalPlanos(resposta.status, MENSAGENS_ERRO_PORTAL_PLANOS, resposta);
    return new NextResponse(await resposta.text(), {
      status: resposta.status,
      headers: { ...CABECALHOS_PORTAL_PLANOS, 'Content-Type': resposta.headers.get('Content-Type') ?? CABECALHOS_PORTAL_PLANOS['Content-Type'] }
    });
  } catch (erro) {
    if (erro instanceof ErroSessaoAusente) return respostaErroPortalPlanos(401, MENSAGENS_ERRO_PORTAL_PLANOS);
    throw erro;
  }
}
