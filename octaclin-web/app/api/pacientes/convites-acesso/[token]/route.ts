import { NextResponse } from 'next/server';
import { obterApiUrlBff } from '@/lib/server/configuracao-acesso-bff';
import { cabecalhosCorrelacaoBff } from '@/lib/server/correlacao-requisicao-bff';
import { chamarBackendBff } from '@/lib/server/chamada-backend-bff';

export async function GET(_: Request, props: { params: Promise<{ token: string }> }) {
  const params = await props.params;
  const resposta = await chamarBackendBff(`${obterApiUrlBff()}/pacientes/convites-acesso/${encodeURIComponent(params.token)}`, {
    headers: { Accept: 'application/json', ...(await cabecalhosCorrelacaoBff()) },
    cache: 'no-store'
  });

  return new NextResponse(await resposta.text(), {
    status: resposta.status,
    headers: { 'Content-Type': resposta.headers.get('Content-Type') ?? 'application/json' }
  });
}
