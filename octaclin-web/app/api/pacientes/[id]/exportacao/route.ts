import { NextResponse } from 'next/server';
import { ErroPermissaoAusente, ErroSessaoAusente, exigirPermissaoBff, requisitarBackendReautenticado } from '@/lib/server/sessao-bff';
import { origemMutacaoPermitida } from '@/lib/server/seguranca-bff';

const PRIVADOS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GERAL = 'Não foi possível exportar a ficha. Nada foi baixado. Tente novamente.';
// O texto do backend não é repassado. O 503 vem de vaga ocupada, sistema iniciando ou falha do banco, e o BFF não os separa.
const MENSAGENS: Record<number, string> = {
  400: GERAL,
  401: 'Sua sessão terminou. Entre novamente para exportar a ficha.',
  403: 'Seu acesso não permite exportar esta ficha, ou a confirmação de senha expirou.',
  404: 'Esta ficha não foi encontrada na sua lista de pacientes.',
  413: 'Os anexos desta ficha passam do limite de uma exportação. Fale com o suporte.',
  429: 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.',
  503: 'A exportação está indisponível no momento. Tente de novo em alguns minutos.'
};
const falhar = (status: number) => NextResponse.json({ mensagem: MENSAGENS[status] ?? GERAL }, { status: MENSAGENS[status] ? status : 502, headers: PRIVADOS });

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await exigirPermissaoBff('pacientes.gerenciar');
    if (!origemMutacaoPermitida(request)) return falhar(403);
    const { id } = await props.params;
    if (!UUID.test(id)) return falhar(400);
    const resposta = await requisitarBackendReautenticado(`/pacientes/${id.toLowerCase()}/exportacao`, { method: 'POST', signal: request.signal });
    if (!resposta.ok) return falhar(resposta.status);
    if (!resposta.headers.get('Content-Type')?.toLowerCase().startsWith('application/zip')) return falhar(502);
    // Em fluxo: a ficha com anexos não cabe na memória do servidor web.
    return new NextResponse(resposta.body, {
      headers: { ...PRIVADOS, 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="ficha-paciente.zip"', 'X-Content-Type-Options': 'nosniff' }
    });
  } catch (erro) {
    return falhar(erro instanceof ErroSessaoAusente ? 401 : erro instanceof ErroPermissaoAusente ? 403 : 502);
  }
}
