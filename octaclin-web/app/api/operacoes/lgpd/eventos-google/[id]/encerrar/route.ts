import { NextResponse } from 'next/server';
import { origemMutacaoPermitida } from '@/lib/server/seguranca-bff';
import { ErroPermissaoAusente, ErroSessaoAusente, exigirPermissaoBff, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

const PRIVADOS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const falhar = (status: number, mensagem: string) => NextResponse.json({ mensagem }, { status, headers: PRIVADOS });

export async function POST(request: Request, props: { params: Promise<{ id: string }> }) {
  try {
    await exigirPermissaoBff('operacoes.outbox.reprocessar');
    if (!origemMutacaoPermitida(request)) return falhar(403, 'Origem não permitida.');
    const { id } = await props.params;
    if (!UUID.test(id)) return falhar(400, 'Evento inválido.');
    const corpo = (await request.json().catch(() => null)) as { versao?: unknown } | null;
    const versao = corpo?.versao;
    if (typeof versao !== 'string' || !/^\d{1,20}$/.test(versao)) return falhar(400, 'Atualize a lista e confira o evento de novo.');
    const resposta = await requisitarBackendAutenticado(`/operacoes/lgpd/eventos-google/${id.toLowerCase()}/encerrar`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ versao })
    });
    return new NextResponse(await resposta.text(), { status: resposta.status, headers: { ...PRIVADOS, 'Content-Type': 'application/json' } });
  } catch (erro) {
    if (erro instanceof ErroSessaoAusente) return falhar(401, erro.message);
    if (erro instanceof ErroPermissaoAusente) return falhar(403, erro.message);
    throw erro;
  }
}
