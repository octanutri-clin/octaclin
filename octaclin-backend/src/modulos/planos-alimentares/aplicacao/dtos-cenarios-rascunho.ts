import { isUUID, IsInt, IsUUID, Max, Min, Validate, ValidatorConstraint, ValidatorConstraintInterface } from 'class-validator';
import { validarOperacaoPrevia, type OperacaoPreviaMicronutrientes } from './dtos-previa-micronutrientes';

/**
 * FOOD06 M12-1: pedido de comparação de cenários do rascunho. Cada alternativa é uma lista de operações M04 com
 * **exatamente uma** operação nesta fatia (a lista mantém o contrato aberto para a alternativa composta, M12-3). Nomes de
 * cenário ficam no navegador: o servidor não recebe nem devolve rótulo livre.
 */
export const LIMITE_ALTERNATIVAS_RASCUNHO = 3;
export interface EntradaCenariosRascunho {
  rascunhoIdEsperado: string; rascunhoRevisaoEsperada: number; ativacaoRevisaoEsperada: number;
  alternativas: Array<{ operacoes: [OperacaoPreviaMicronutrientes] }>;
}
function falhar(): never { throw new Error('Cenários inválidos.'); }
function objeto(v: unknown, campos: string[], protos: unknown[] = [Object.prototype, null]): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !protos.includes(Object.getPrototypeOf(v)) || Object.getOwnPropertySymbols(v).length) return falhar();
  if (Object.entries(Object.getOwnPropertyDescriptors(v)).some(([k, d]) => !campos.includes(k) || !d.enumerable || !Object.hasOwn(d, 'value'))) return falhar();
  return v as Record<string, unknown>;
}
const revisao = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 2147483646;
function lista(v: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(v) || Object.getPrototypeOf(v) !== Array.prototype || v.length < min || v.length > max) return falhar();
  return v;
}
export function validarAlternativasCenarios(v: unknown): EntradaCenariosRascunho['alternativas'] {
  return lista(v, 1, LIMITE_ALTERNATIVAS_RASCUNHO).map(a => {
    const alt = objeto(a, ['operacoes']);
    const [operacao] = lista(alt.operacoes, 1, 1);
    return { operacoes: [validarOperacaoPrevia(operacao)] as [OperacaoPreviaMicronutrientes] };
  });
}
export function validarCenariosRascunho(valor: unknown): EntradaCenariosRascunho {
  const v = objeto(valor, ['rascunhoIdEsperado', 'rascunhoRevisaoEsperada', 'ativacaoRevisaoEsperada', 'alternativas'], [Object.prototype, null, CenariosRascunhoDto.prototype]);
  if (!isUUID(v.rascunhoIdEsperado as string) || !revisao(v.rascunhoRevisaoEsperada) || !revisao(v.ativacaoRevisaoEsperada)) return falhar();
  return { rascunhoIdEsperado: v.rascunhoIdEsperado as string, rascunhoRevisaoEsperada: v.rascunhoRevisaoEsperada,
    ativacaoRevisaoEsperada: v.ativacaoRevisaoEsperada, alternativas: validarAlternativasCenarios(v.alternativas) };
}
@ValidatorConstraint({ name: 'alternativasCenariosRascunho', async: false })
export class ValidadorAlternativasCenarios implements ValidatorConstraintInterface {
  validate(v: unknown) { try { validarAlternativasCenarios(v); return true; } catch { return false; } }
}
export class CenariosRascunhoDto {
  @IsUUID() rascunhoIdEsperado: string;
  @IsInt() @Min(0) @Max(2147483646) rascunhoRevisaoEsperada: number;
  @IsInt() @Min(0) @Max(2147483646) ativacaoRevisaoEsperada: number;
  @Validate(ValidadorAlternativasCenarios) alternativas: EntradaCenariosRascunho['alternativas'];
}
