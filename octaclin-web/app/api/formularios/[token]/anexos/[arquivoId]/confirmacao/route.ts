import { NextResponse } from 'next/server';
import { criarHeadersProxyPublico } from '@/lib/server/agendamento-publico-bff';
import { obterApiUrlBff } from '@/lib/server/configuracao-acesso-bff';
import { chamarBackendBff } from '@/lib/server/chamada-backend-bff';

export async function POST(request: Request, context: { params: Promise<{ token: string; arquivoId: string }> }) {
  const { token, arquivoId } = await context.params;
  const apiUrl = obterApiUrlBff();
  const resposta = await chamarBackendBff(`${apiUrl}/formularios/${encodeURIComponent(token)}/anexos/${encodeURIComponent(arquivoId)}/confirmacao`, {
    method: 'POST',
    headers: await criarHeadersProxyPublico(request),
    body: await request.text(),
    cache: 'no-store'
  });
  return new NextResponse(await resposta.text(), {
    status: resposta.status,
    headers: { 'Content-Type': resposta.headers.get('Content-Type') ?? 'application/json' }
  });
}
