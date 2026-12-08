import { isUUID, IsInt, IsString, IsUUID, Matches, Max, Min, Validate, ValidateIf, ValidatorConstraint, ValidatorConstraintInterface, type ValidationArguments } from 'class-validator';
import { validarConfirmacoesContexto, type ConfirmacoesContextoRegistro } from './contexto-confirmado-registro';
import { validarOperacaoPrevia, type OperacaoPreviaMicronutrientes } from './dtos-previa-micronutrientes';

/**
 * FOOD06 M12-1/M12-3: pedido de comparação de cenários do rascunho. Cada alternativa é uma lista de 1 a 4 operações M04,
 * aplicadas em ordem sobre a mesma cópia do rascunho (alternativa composta, M12-3). Duas operações não podem alterar o mesmo
 * item nem repetir a mesma inserção de receita. Nomes de cenário ficam no navegador: o servidor não recebe nem devolve rótulo livre.
 */
export const LIMITE_ALTERNATIVAS_RASCUNHO = 3;
export const LIMITE_OPERACOES_CENARIO = 4;
export interface EntradaCenariosRascunho {
  rascunhoIdEsperado: string; rascunhoRevisaoEsperada: number; ativacaoRevisaoEsperada: number;
  alternativas: Array<{ operacoes: OperacaoPreviaMicronutrientes[] }>;
  /**
   * FOOD06 L5: só presente com `incluirReferencias: true`. As mesmas 7 confirmações da análise ao vivo (T3a); nascimento,
   * data, idade e elegibilidade nunca vêm do navegador.
   */
  confirmacoes?: ConfirmacoesContextoRegistro;
}
export interface EntradaAplicacaoCenario {
  rascunhoIdEsperado: string; rascunhoRevisaoEsperada: number; ativacaoRevisaoEsperada: number;
  operacoes: OperacaoPreviaMicronutrientes[]; fingerprintEsperado: string;
}
function falhar(): never { throw new Error('Cenários inválidos.'); }
function objeto(v: unknown, campos: string[], protos: unknown[] = [Object.prototype, null]): Record<string, unknown> {
  if (!v || typeof v !== 'object' || Array.isArray(v) || !protos.includes(Object.getPrototypeOf(v)) || Object.getOwnPropertySymbols(v).length) return falhar();
  if (Object.entries(Object.getOwnPropertyDescriptors(v)).some(([k, d]) => !campos.includes(k) || !d.enumerable || !Object.hasOwn(d, 'value'))) return falhar();
  return v as Record<string, unknown>;
}
const revisao = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0 && (v as number) <= 2147483646;
function lista(v: unknown, min: number, max: number): unknown[] {
  if (!Array.isArray(v) || Object.getPrototypeOf(v) !== Array.prototype || v.length < min || v.length > max || Object.keys(v).length !== v.length) return falhar();
  return v;
}
/** 1 a 4 operações, sem alvo repetido: o mesmo item só muda uma vez e a mesma inserção de receita não se repete. */
export function validarOperacoesCenario(v: unknown): OperacaoPreviaMicronutrientes[] {
  const operacoes = lista(v, 1, LIMITE_OPERACOES_CENARIO).map(validarOperacaoPrevia);
  const alvos = operacoes.map(o => o.tipo === 'inserir_receita' ? JSON.stringify(['receita', o.refeicaoChave, o.receitaId, o.receitaVersaoEsperada, o.porcoesDesejadas]) : JSON.stringify(['item', o.refeicaoChave, o.itemChave]));
  if (new Set(alvos).size !== alvos.length) return falhar();
  return operacoes;
}
export function validarAlternativasCenarios(v: unknown): EntradaCenariosRascunho['alternativas'] {
  return lista(v, 1, LIMITE_ALTERNATIVAS_RASCUNHO).map(a => ({ operacoes: validarOperacoesCenario(objeto(a, ['operacoes']).operacoes) }));
}
export function validarAplicacaoCenario(valor: unknown): EntradaAplicacaoCenario {
  const v = objeto(valor, ['rascunhoIdEsperado', 'rascunhoRevisaoEsperada', 'ativacaoRevisaoEsperada', 'operacoes', 'fingerprintEsperado'], [Object.prototype, null, AplicarCenarioRascunhoDto.prototype]);
  if (!isUUID(v.rascunhoIdEsperado as string) || !revisao(v.rascunhoRevisaoEsperada) || !revisao(v.ativacaoRevisaoEsperada)) return falhar();
  if (typeof v.fingerprintEsperado !== 'string' || !/^[a-f0-9]{64}$/.test(v.fingerprintEsperado)) return falhar();
  return { rascunhoIdEsperado: v.rascunhoIdEsperado as string, rascunhoRevisaoEsperada: v.rascunhoRevisaoEsperada,
    ativacaoRevisaoEsperada: v.ativacaoRevisaoEsperada, operacoes: validarOperacoesCenario(v.operacoes), fingerprintEsperado: v.fingerprintEsperado };
}
/**
 * Opt-in de referências (L5), como na análise ao vivo: sem `incluirReferencias: true` não pode haver confirmações (nunca são
 * ignoradas em silêncio); com ele, as 7 confirmações são obrigatórias. `undefined` equivale a ausente.
 */
function validarOptInReferencias(v: Record<string, unknown>): ConfirmacoesContextoRegistro | undefined {
  const temConfirmacoes = v.confirmacoes !== undefined;
  if (v.incluirReferencias !== undefined && typeof v.incluirReferencias !== 'boolean') return falhar();
  if (v.incluirReferencias !== true) return temConfirmacoes ? falhar() : undefined;
  if (!temConfirmacoes) return falhar();
  try { return validarConfirmacoesContexto(v.confirmacoes); } catch { return falhar(); }
}
export function validarCenariosRascunho(valor: unknown): EntradaCenariosRascunho {
  const v = objeto(valor, ['rascunhoIdEsperado', 'rascunhoRevisaoEsperada', 'ativacaoRevisaoEsperada', 'alternativas', 'incluirReferencias', 'confirmacoes'],
    [Object.prototype, null, CenariosRascunhoDto.prototype]);
  if (!isUUID(v.rascunhoIdEsperado as string) || !revisao(v.rascunhoRevisaoEsperada) || !revisao(v.ativacaoRevisaoEsperada)) return falhar();
  const confirmacoes = validarOptInReferencias(v);
  return { rascunhoIdEsperado: v.rascunhoIdEsperado as string, rascunhoRevisaoEsperada: v.rascunhoRevisaoEsperada,
    ativacaoRevisaoEsperada: v.ativacaoRevisaoEsperada, alternativas: validarAlternativasCenarios(v.alternativas), ...(confirmacoes ? { confirmacoes } : {}) };
}
@ValidatorConstraint({ name: 'alternativasCenariosRascunho', async: false })
export class ValidadorAlternativasCenarios implements ValidatorConstraintInterface {
  validate(v: unknown) { try { validarAlternativasCenarios(v); return true; } catch { return false; } }
}
@ValidatorConstraint({ name: 'optInReferenciasCenarios', async: false })
export class ValidadorOptInReferenciasCenarios implements ValidatorConstraintInterface {
  validate(_v: unknown, args: ValidationArguments) {
    const d = args.object as Record<string, unknown>;
    try { validarOptInReferencias({ incluirReferencias: d.incluirReferencias, confirmacoes: d.confirmacoes }); return true; } catch { return false; }
  }
}
export class CenariosRascunhoDto {
  @IsUUID() rascunhoIdEsperado: string;
  @IsInt() @Min(0) @Max(2147483646) rascunhoRevisaoEsperada: number;
  @IsInt() @Min(0) @Max(2147483646) ativacaoRevisaoEsperada: number;
  @Validate(ValidadorAlternativasCenarios) alternativas: EntradaCenariosRascunho['alternativas'];
  /** FOOD06 L5: opt-in aditivo; clientes anteriores não o enviam e recebem a resposta de sempre. */
  @ValidateIf((o: Record<string, unknown>) => o.incluirReferencias !== undefined || o.confirmacoes !== undefined)
  @Validate(ValidadorOptInReferenciasCenarios) incluirReferencias?: boolean;
  @ValidateIf((o: Record<string, unknown>) => o.incluirReferencias !== undefined || o.confirmacoes !== undefined)
  @Validate(ValidadorOptInReferenciasCenarios) confirmacoes?: ConfirmacoesContextoRegistro;
}
@ValidatorConstraint({ name: 'operacoesCenarioRascunho', async: false })
export class ValidadorOperacoesCenario implements ValidatorConstraintInterface {
  validate(v: unknown) { try { validarOperacoesCenario(v); return true; } catch { return false; } }
}
export class AplicarCenarioRascunhoDto {
  @IsUUID() rascunhoIdEsperado: string;
  @IsInt() @Min(0) @Max(2147483646) rascunhoRevisaoEsperada: number;
  @IsInt() @Min(0) @Max(2147483646) ativacaoRevisaoEsperada: number;
  @Validate(ValidadorOperacoesCenario) operacoes: OperacaoPreviaMicronutrientes[];
  @IsString() @Matches(/^[a-f0-9]{64}$/) fingerprintEsperado: string;
}
