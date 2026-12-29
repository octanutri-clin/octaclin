import { NextResponse } from 'next/server';
import { ErroPermissaoAusente, ErroSessaoAusente, exigirPermissaoBff, requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

const PRIVADOS = { 'Cache-Control': 'private, no-store', Vary: 'Cookie' };

/** Cifrada pelo backend: a posição passa pela URL e não pode dizer nada da consulta (R4-780-07). */
const POSICAO = /^[A-Za-z0-9_-]{40,400}$/;

export async function GET(request: Request) {
  try {
    await exigirPermissaoBff('operacoes.auditoria.ler');
    const depoisDe = new URL(request.url).searchParams.get('depoisDe');
    if (depoisDe !== null && !POSICAO.test(depoisDe)) return NextResponse.json({ mensagem: 'Posição da lista inválida.' }, { status: 400, headers: PRIVADOS });
    const resposta = await requisitarBackendAutenticado(`/operacoes/lgpd/eventos-google${depoisDe ? `?depoisDe=${depoisDe}` : ''}`);
    return new NextResponse(await resposta.text(), { status: resposta.status, headers: { ...PRIVADOS, 'Content-Type': 'application/json' } });
  } catch (erro) {
    if (erro instanceof ErroSessaoAusente) return NextResponse.json({ mensagem: erro.message }, { status: 401, headers: PRIVADOS });
    if (erro instanceof ErroPermissaoAusente) return NextResponse.json({ mensagem: erro.message }, { status: 403, headers: PRIVADOS });
    throw erro;
  }
}
