import { BadRequestException, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';

/**
 * FOOD06 R4-01 / R4-F06-02 (auditoria Codex de 2026-12-08; decisão A do proprietário): o `ValidationPipe` global
 * (`stripProtoKeys`) apaga `__proto__`, `prototype` e `constructor` antes de validar, e por isso os validadores estritos
 * recebiam o corpo já limpo e o aceitavam. Esta guarda olha o corpo ORIGINAL (saída do body-parser, antes de qualquer pipe)
 * e recusa com 400 quando essas chaves aparecem em qualquer nível. A proteção do framework continua ligada.
 *
 * Entra por último na lista de guardas: autenticação, papel, permissão e flag continuam decidindo antes (401/403 primeiro).
 * Corpo declarado em mídia que não seja `application/json` também dá 400 (o contrato destas rotas é só JSON).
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

type Cabecalhos = Record<string, string | string[] | undefined>;

/**
 * Há corpo declarado? Política própria sobre o enquadramento HTTP/1.1 entregue ao backend, não cópia de `type-is`:
 * `Transfer-Encoding` presente (mesmo chunked vazio) ou `Content-Length` maior que zero. `Content-Length: 0` sem mídia
 * passa. Se a aplicação passar a aceitar HTTP/2 nativo (DATA sem Content-Length), revalidar esta regra nesse transporte.
 */
function declaraCorpo(cabecalhos: Cabecalhos | undefined): boolean {
  if (!cabecalhos) return false;
  if (cabecalhos['transfer-encoding'] !== undefined) return true;
  const tamanho = Number(cabecalhos['content-length']);
  return Number.isFinite(tamanho) && tamanho > 0;
}

/** Só `application/json` (com parâmetros, ex. charset) é contrato destas rotas. */
export function midiaJson(tipo: string | string[] | undefined): boolean {
  return typeof tipo === 'string' && tipo.split(';')[0].trim().toLowerCase() === 'application/json';
}

@Injectable()
export class GuardaChavesProibidasCorpo implements CanActivate {
  canActivate(contexto: ExecutionContext): boolean {
    const requisicao = contexto.switchToHttp().getRequest<{ body?: unknown; headers?: Cabecalhos }>();
    // Revisão Codex 2026-12-08 (achado 2): outros parsers (o urlencoded usa `qs`) apagam `__proto__` ao montar o objeto,
    // antes desta guarda. Por isso um corpo em mídia que não seja JSON é recusado sem olhar a forma já parseada.
    if (declaraCorpo(requisicao.headers) && !midiaJson(requisicao.headers?.['content-type'])) {
      throw new BadRequestException('Solicitação inválida.');
    }
    if (temChaveProibida(requisicao.body)) throw new BadRequestException('Solicitação inválida.');
    return true;
  }
}
