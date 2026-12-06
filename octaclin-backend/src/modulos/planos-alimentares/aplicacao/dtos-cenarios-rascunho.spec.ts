import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CenariosRascunhoDto, LIMITE_ALTERNATIVAS_RASCUNHO, validarCenariosRascunho } from './dtos-cenarios-rascunho';
const uuid='10000000-0000-4000-8000-000000000001';
const operacao=()=>({tipo:'definir_porcao_manual',refeicaoChave:'refeicao',itemChave:'item',quantidade:1.5,unidade:'porção',porcaoGramas:150});
const comando=(n=1)=>({rascunhoIdEsperado:uuid,rascunhoRevisaoEsperada:1,ativacaoRevisaoEsperada:0,alternativas:Array.from({length:n},()=>({operacoes:[operacao()]}))});
const pipe=(v:unknown)=>validateSync(plainToInstance(CenariosRascunhoDto,v),{whitelist:true,forbidNonWhitelisted:true});
describe('FOOD06 M12-1 contrato estrito dos cenários do rascunho',()=>{
 it('aceita de 1 a 3 alternativas com exatamente uma operação M04',()=>{
  expect(LIMITE_ALTERNATIVAS_RASCUNHO).toBe(3);
  for(const n of [1,2,3]){expect(validarCenariosRascunho(comando(n))).toEqual(comando(n));expect(pipe(comando(n))).toHaveLength(0);}
  const receita={...comando(),alternativas:[{operacoes:[{tipo:'inserir_receita',refeicaoChave:'refeicao',receitaId:uuid,receitaVersaoEsperada:2,porcoesDesejadas:1}]}]};
  expect(validarCenariosRascunho(receita)).toEqual(receita);
 });
 it.each([null,[],{},42,'cenarios'])('recusa envelope %j',v=>expect(()=>validarCenariosRascunho(v)).toThrow('Cenários inválidos.'));
 it.each([0,4])('recusa %i alternativas',n=>{expect(()=>validarCenariosRascunho(comando(n))).toThrow();expect(pipe(comando(n)).length).toBeGreaterThan(0);});
 it.each([[],[operacao(),operacao()],{}])('recusa operacoes %j',operacoes=>{
  const c={...comando(),alternativas:[{operacoes}]};expect(()=>validarCenariosRascunho(c)).toThrow();expect(pipe(c).length).toBeGreaterThan(0);
 });
 it.each([{tenantId:uuid},{pacienteId:uuid},{operacao:operacao()},{fingerprintEsperado:'a'.repeat(64)},{rotulos:['x']}])('recusa campo adicional no envelope %#',extra=>{
  expect(()=>validarCenariosRascunho({...comando(),...extra})).toThrow();expect(pipe({...comando(),...extra}).length).toBeGreaterThan(0);
 });
 it.each([{rotulo:'Peixe'},{id:'a'},{fingerprint:'a'.repeat(64)}])('recusa campo adicional na alternativa %#',extra=>{
  const c={...comando(),alternativas:[{operacoes:[operacao()],...extra}]};expect(()=>validarCenariosRascunho(c)).toThrow();expect(pipe(c).length).toBeGreaterThan(0);
 });
 it.each([{micronutrientesPor100g:{ferroMg:9}},{alimentoComposicaoId:uuid},{tipo:'receita'}])('recusa operação manipulada %#',extra=>{
  const c={...comando(),alternativas:[{operacoes:[{...operacao(),...extra}]}]};expect(()=>validarCenariosRascunho(c)).toThrow();expect(pipe(c).length).toBeGreaterThan(0);
 });
 it.each([null,-1,1.5,'1',2147483647])('recusa revisão %p',valor=>{
  for(const campo of ['rascunhoRevisaoEsperada','ativacaoRevisaoEsperada'])expect(()=>validarCenariosRascunho({...comando(),[campo]:valor})).toThrow();
 });
 it('não executa getters nem aceita __proto__ do JSON',()=>{
  const getter=jest.fn(()=>[]),c=comando();Object.defineProperty(c,'alternativas',{get:getter,enumerable:true});
  expect(()=>validarCenariosRascunho(c)).toThrow();expect(getter).not.toHaveBeenCalled();
  const json=JSON.stringify(comando());
  expect(()=>validarCenariosRascunho(JSON.parse(json.slice(0,-1)+',"__proto__":{}}'))).toThrow();
  const alt=JSON.parse(json);alt.alternativas[0]=JSON.parse('{"operacoes":[],"__proto__":{"x":1}}');alt.alternativas[0].operacoes=[operacao()];
  expect(()=>validarCenariosRascunho(alt)).toThrow();expect(({} as Record<string,unknown>).x).toBeUndefined();
 });
 it('erro não ecoa a entrada',()=>{
  try{validarCenariosRascunho({...comando(),tenantId:'CANARIO_PRIVADO'});}catch(e){expect(String((e as Error).message)).not.toContain('CANARIO');}
 });
});
