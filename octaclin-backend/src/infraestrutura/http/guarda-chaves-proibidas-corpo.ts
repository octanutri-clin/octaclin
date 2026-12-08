import { BadRequestException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';

/**
 * FOOD06 R4-01 / R4-F06-02 (auditoria Codex de 2026-12-08; decisão A do proprietário): o `ValidationPipe` global
 * (`stripProtoKeys`) apaga `__proto__`, `prototype` e `constructor` antes de validar, e por isso os validadores estritos
 * recebiam o corpo já limpo e o aceitavam. Esta guarda olha o corpo ORIGINAL (saída do body-parser, antes de qualquer pipe)
 * e recusa com 400 quando essas chaves aparecem em qualquer nível. A proteção do framework continua ligada.
 *
 * Entra por último na lista de guardas: autenticação, papel, permissão e flag continuam decidindo antes (401/403 primeiro).
 * A resposta é fixa, sem eco. Corpo fora do contrato (profundidade ou volume anormais) também é recusado: falha fechado
 * sem recursão, então não há estouro de pilha.
 */
const CHAVES_PROIBIDAS = new Set(['__proto__', 'prototype', 'constructor']);
const PROFUNDIDADE_MAXIMA = 64;
const NOS_MAXIMOS = 20_000;

export function temChaveProibida(corpo: unknown): boolean {
  if (corpo === null || typeof corpo !== 'object') return false;
  const pilha: Array<{ valor: object; profundidade: number }> = [{ valor: corpo, profundidade: 0 }];
  let nos = 0;
  while (pilha.length > 0) {
    const { valor, profundidade } = pilha.pop()!;
    if (profundidade > PROFUNDIDADE_MAXIMA || ++nos > NOS_MAXIMOS) return true;
    // `Object.keys` lista só propriedades próprias: é o `__proto__` que o JSON.parse cria como chave comum.
    for (const chave of Object.keys(valor)) {
      if (CHAVES_PROIBIDAS.has(chave)) return true;
      const filho = (valor as Record<string, unknown>)[chave];
      if (filho !== null && typeof filho === 'object') pilha.push({ valor: filho, profundidade: profundidade + 1 });
    }
  }
  return false;
}

@Injectable()
export class GuardaChavesProibidasCorpo implements CanActivate {
  canActivate(contexto: ExecutionContext): boolean {
    const corpo: unknown = contexto.switchToHttp().getRequest<{ body?: unknown }>().body;
    if (temChaveProibida(corpo)) throw new BadRequestException('Solicitação inválida.');
    return true;
  }
}
