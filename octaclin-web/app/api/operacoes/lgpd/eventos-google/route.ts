import { NextResponse } from 'next/server';
import { ErroPermissaoAusente, ErroSessaoAusente, exigirPermissaoBff, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

const PRIVADOS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

export async function GET(request: Request) {
  try {
    await exigirPermissaoBff('operacoes.auditoria.ler');
    const pagina = new URL(request.url).searchParams.get('pagina') ?? '1';
    if (!/^[1-9]\d{0,5}$/.test(pagina)) return NextResponse.json({ mensagem: 'Página inválida.' }, { status: 400, headers: PRIVADOS });
    const resposta = await requisitarBackendAutenticado(`/operacoes/lgpd/eventos-google?pagina=${pagina}`);
    return new NextResponse(await resposta.text(), { status: resposta.status, headers: { ...PRIVADOS, 'Content-Type': 'application/json' } });
  } catch (erro) {
    if (erro instanceof ErroSessaoAusente) return NextResponse.json({ mensagem: erro.message }, { status: 401, headers: PRIVADOS });
    if (erro instanceof ErroPermissaoAusente) return NextResponse.json({ mensagem: erro.message }, { status: 403, headers: PRIVADOS });
    throw erro;
  }
}
