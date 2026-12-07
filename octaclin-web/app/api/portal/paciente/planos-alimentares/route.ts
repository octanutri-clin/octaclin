import { NextResponse } from 'next/server';
import { ErroSessaoAusente, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { CABECALHOS_PORTAL_PLANOS, MENSAGENS_ERRO_PORTAL_PLANOS, respostaErroPortalPlanos } from '@/lib/server/erros-portal-planos';
import { montarConsultaPermitida } from '../../../pacientes/[id]/planos-alimentares/_proxy';

export async function GET(request: Request) {
  try {
    const consulta = montarConsultaPermitida(request, ['pagina', 'limite']);
    const resposta = await requisitarBackendAutenticado(`/portal/paciente/planos-alimentares${consulta}`);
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
