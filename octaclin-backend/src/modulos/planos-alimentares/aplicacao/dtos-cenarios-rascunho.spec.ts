import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AplicarCenarioRascunhoDto, CenariosRascunhoDto, LIMITE_ALTERNATIVAS_RASCUNHO, LIMITE_OPERACOES_CENARIO, validarAplicacaoCenario, validarCenariosRascunho } from './dtos-cenarios-rascunho';
import { criarPipeValidacaoHttp } from '../../../infraestrutura/http/pipe-validacao-http';
const uuid='10000000-0000-4000-8000-000000000001';
const operacao=()=>({tipo:'definir_porcao_manual',refeicaoChave:'refeicao',itemChave:'item',quantidade:1.5,unidade:'porção',porcaoGramas:150});
const comando=(n=1)=>({rascunhoIdEsperado:uuid,rascunhoRevisaoEsperada:1,ativacaoRevisaoEsperada:0,alternativas:Array.from({length:n},()=>({operacoes:[operacao()]}))});
const pipe=(v:unknown)=>validateSync(plainToInstance(CenariosRascunhoDto,v),{whitelist:true,forbidNonWhitelisted:true});
describe('FOOD06 M12-1 contrato estrito dos cenários do rascunho',()=>{
 it('aceita de 1 a 3 alternativas com uma operação M04',()=>{
  expect(LIMITE_ALTERNATIVAS_RASCUNHO).toBe(3);
  for(const n of [1,2,3]){expect(validarCenariosRascunho(comando(n))).toEqual(comando(n));expect(pipe(comando(n))).toHaveLength(0);}
  const receita={...comando(),alternativas:[{operacoes:[{tipo:'inserir_receita',refeicaoChave:'refeicao',receitaId:uuid,receitaVersaoEsperada:2,porcoesDesejadas:1}]}]};
  expect(validarCenariosRascunho(receita)).toEqual(receita);
 });
 it.each([null,[],{},42,'cenarios'])('recusa envelope %j',v=>expect(()=>validarCenariosRascunho(v)).toThrow('Cenários inválidos.'));
 it.each([0,4])('recusa %i alternativas',n=>{expect(()=>validarCenariosRascunho(comando(n))).toThrow();expect(pipe(comando(n)).length).toBeGreaterThan(0);});
 const item=(itemChave:string,porcaoGramas=150)=>({...operacao(),itemChave,porcaoGramas,quantidade:porcaoGramas/100});
 const receita=(refeicaoChave='refeicao')=>({tipo:'inserir_receita',refeicaoChave,receitaId:uuid,receitaVersaoEsperada:2,porcoesDesejadas:1});
 it('M12-3 aceita alternativa composta de 2 a 4 operações com alvos distintos, na ordem enviada',()=>{
  expect(LIMITE_OPERACOES_CENARIO).toBe(4);
  for(const operacoes of [[item('a'),item('b')],[item('a'),receita()],[item('a'),item('b'),item('c'),receita('outra')],[receita('r1'),receita('r2')]]){
   const c={...comando(),alternativas:[{operacoes}]};expect(validarCenariosRascunho(c)).toEqual(c);expect(pipe(c)).toHaveLength(0);
  }
 });
 it.each([[],[operacao(),operacao()],{},[item('a',150),item('a',200)],[receita(),receita()],[item('a'),item('b'),item('c'),item('d'),item('e')]])('recusa operacoes %j',operacoes=>{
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

const pipeAplicar=(v:unknown)=>validateSync(plainToInstance(AplicarCenarioRascunhoDto,v),{whitelist:true,forbidNonWhitelisted:true});
describe('FOOD06 M12-3 contrato estrito de aplicar cenário',()=>{
 const aplicar=(operacoes:unknown[]=[operacao()])=>({rascunhoIdEsperado:uuid,rascunhoRevisaoEsperada:1,ativacaoRevisaoEsperada:0,operacoes,fingerprintEsperado:'a'.repeat(64)});
 it('aceita 1 a 4 operações com fingerprint',()=>{
  for(const v of [aplicar(),aplicar([operacao(),{...operacao(),itemChave:'b'}])]){expect(validarAplicacaoCenario(v)).toEqual(v);expect(pipeAplicar(v)).toHaveLength(0);}
 });
 it.each([
  {...aplicar(),fingerprintEsperado:'A'.repeat(64)},{...aplicar(),fingerprintEsperado:'a'.repeat(63)},(()=>{const {fingerprintEsperado,...r}=aplicar();void fingerprintEsperado;return r;})(),
  aplicar([]),aplicar([operacao(),operacao()]),{...aplicar(),incluirReferencias:true},{...aplicar(),confirmacoes:{}},{...aplicar(),tenantId:uuid},{...aplicar(),pacienteId:uuid},{...aplicar(),operacao:operacao()},{...aplicar(),alternativas:[]},
  {...aplicar(),rascunhoIdEsperado:'x'},{...aplicar(),rascunhoRevisaoEsperada:-1}
 ])('recusa %#',v=>{expect(()=>validarAplicacaoCenario(v)).toThrow('Cenários inválidos.');expect(pipeAplicar(v).length).toBeGreaterThan(0);});
 it('recusa array esparso de operações',()=>{
  // eslint-disable-next-line no-sparse-arrays
  const v={...aplicar(),operacoes:[,operacao()]};expect(()=>validarAplicacaoCenario(v)).toThrow();
 });
 it('erro não ecoa a entrada',()=>{
  try{validarAplicacaoCenario({...aplicar(),operacoes:[{...operacao(),itemChave:'CANARIO_PRIVADO'.repeat(20)}]});throw new Error('não falhou');}
  catch(e){expect(String((e as Error).message)).not.toContain('CANARIO');}
 });
});

describe('FOOD06 L5 referências DRI por opt-in na comparação de cenários',()=>{
 const confirmacoes=(extra:Record<string,unknown>={})=>({populacaoReferencia:'feminina',populacaoConfirmada:true,gestacao:'nao',lactacao:'nao',aplicabilidade:'confirmada',mesmoDiaPlanejado:true,tabagismo:'nao',...extra});
 it('sem a flag, ou com a flag false, o contrato é o de antes',()=>{
  expect(validarCenariosRascunho({...comando(),incluirReferencias:false})).toEqual(comando());
  expect(pipe({...comando(),incluirReferencias:false})).toHaveLength(0);
 });
 it('com a flag exige as 7 confirmações explícitas e as devolve validadas',()=>{
  const v={...comando(),incluirReferencias:true,confirmacoes:confirmacoes()};
  expect(validarCenariosRascunho(v)).toEqual({...comando(),confirmacoes:confirmacoes()});
  expect(pipe(v)).toHaveLength(0);
 });
 it.each([
  {incluirReferencias:true},
  {confirmacoes:confirmacoes()},
  {incluirReferencias:false,confirmacoes:confirmacoes()},
  {incluirReferencias:'true',confirmacoes:confirmacoes()},
  {incluirReferencias:1},
  {incluirReferencias:null},
  {incluirReferencias:true,confirmacoes:{}},
  {incluirReferencias:true,confirmacoes:null},
  {incluirReferencias:true,confirmacoes:confirmacoes({nascimento:'1990-01-01'})},
  {incluirReferencias:true,confirmacoes:confirmacoes({dataAnalise:'2026-12-08'})},
  {incluirReferencias:true,confirmacoes:confirmacoes({elegivel:true})},
  {incluirReferencias:true,confirmacoes:confirmacoes({gestacao:false})},
  {incluirReferencias:true,confirmacoes:confirmacoes(),contexto:{elegivel:true}}
 ])('recusa opt-in malformado %#',extra=>{
  const v={...comando(),...extra};
  expect(()=>validarCenariosRascunho(v)).toThrow('Cenários inválidos.');
  expect(pipe(v).length).toBeGreaterThan(0);
 });
 it('erro do opt-in não ecoa nascimento nem data enviados',()=>{
  try{validarCenariosRascunho({...comando(),incluirReferencias:true,confirmacoes:confirmacoes({nascimento:'1990-01-01'})});throw new Error('não falhou');}
  catch(e){expect(String((e as Error).message)).not.toMatch(/1990|nascimento/);}
 });
});

describe('FOOD06 L5 pipe HTTP real com o opt-in',()=>{
 const meta={type:'body' as const,metatype:CenariosRascunhoDto,data:''};
 const confirmacoes={populacaoReferencia:'masculina',populacaoConfirmada:true,gestacao:'nao',lactacao:'nao',aplicabilidade:'confirmada',mesmoDiaPlanejado:true,tabagismo:'nao_informado'};
 it('aceita com e sem opt-in e o serviço revalida o mesmo objeto',async()=>{
  for(const corpo of [comando(),{...comando(),incluirReferencias:false},{...comando(),incluirReferencias:true,confirmacoes}] as Array<Record<string,unknown>>){
   const dto=await criarPipeValidacaoHttp().transform(corpo,meta);
   expect(validarCenariosRascunho(dto)).toEqual({...comando(),...(corpo.incluirReferencias?{confirmacoes}:{})});
  }
 });
 it.each([{incluirReferencias:true},{confirmacoes},{incluirReferencias:true,confirmacoes:{...confirmacoes,nascimento:'1990-01-01'}},{incluirReferencias:'sim',confirmacoes}])('recusa %#',async extra=>{
  await expect(criarPipeValidacaoHttp().transform({...comando(),...extra},meta)).rejects.toBeDefined();
 });
});
