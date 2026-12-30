import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export const CABECALHO_MANUTENCAO = 'x-octaclin-manutencao';
const ABERTAS = new Set(['/health', '/health/pronto', '/health/detalhado']);
const resumo = (valor: string) => createHash('sha256').update(valor).digest();

/**
 * Com a chave definida, o sistema fica fechado: só o próprio web, com a mesma chave, passa. Existe porque o plano do Render em
 * uso não tem manutenção nem filtro por IP. Chave curta derruba o boot, para um erro de digitação não abrir nada.
 */
export function chaveManutencao(valor = process.env.OCTACLIN_MANUTENCAO_CHAVE): string | undefined {
  const chave = valor?.trim();
  if (!chave) return undefined;
  if (chave.length < 32) throw new Error('OCTACLIN_MANUTENCAO_CHAVE precisa ter pelo menos 32 caracteres.');
  return chave;
}

export function criarMiddlewareManutencao(chave: string) {
  const esperado = resumo(chave);
  return function middlewareManutencao(requisicao: Request, resposta: Response, proximo: NextFunction): void {
    const recebida = requisicao.headers[CABECALHO_MANUTENCAO];
    if (ABERTAS.has(requisicao.path) || (typeof recebida === 'string' && timingSafeEqual(resumo(recebida), esperado))) {
      return proximo();
    }
    // O 503 faz quem integra (webhooks) tentar de novo depois.
    resposta.status(503).set({ 'Cache-Control': 'no-store', 'Retry-After': '1800' }).json({ message: 'Sistema em manutencao.' });
  };
}
