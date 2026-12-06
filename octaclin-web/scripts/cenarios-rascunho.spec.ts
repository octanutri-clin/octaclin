import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPOS_MICRONUTRIENTES_PLANO } from '../lib/micronutrientes-plano';
import { LIMITE_CENARIOS_RASCUNHO, LIMITE_OPERACOES_CENARIO, lerCenariosRascunho, compararCenariosRascunhoPlano, aplicarCenarioRascunhoPlano, motivoRecusaOperacaoCenario, type BaseCenarios, type OperacaoCenario } from '../lib/cenarios-rascunho';

const base:BaseCenarios={rascunhoIdEsperado:'draft-1',rascunhoRevisaoEsperada:2,ativacaoRevisaoEsperada:1};
const porcao=(g:number,itemChave='i'):Extract<OperacaoCenario,{itemChave:string}>=>({tipo:'definir_porcao_manual',refeicaoChave:'r',itemChave,quantidade:g/100,unidade:'porção',porcaoGramas:g});
const receita0:OperacaoCenario={tipo:'inserir_receita',refeicaoChave:'r',receitaId:'receita-1',receitaVersaoEsperada:2,porcoesDesejadas:1};
const receita=receita0 as Extract<OperacaoCenario,{receitaId:string}>;
const codigos=['energiaKcal','proteinasG','carboidratosG','gordurasG',...CAMPOS_MICRONUTRIENTES_PLANO.map(c=>c.codigo)];
const unidade=(c:string)=>c==='energiaKcal'?'kcal':c.endsWith('Mcg')?'mcg':c.endsWith('Mg')?'mg':'g';
function estado(total:number){
 return {calculo:{nutrientes:Object.fromEntries(['energiaKcal','proteinasG','carboidratosG','gordurasG'].map(c=>[c,{codigo:c,unidade:unidade(c),estado:'completo',total,itensComValor:1,itensIncluidos:1}]))},
  cobertura:{schemaVersao:1,nutrientes:Object.fromEntries(CAMPOS_MICRONUTRIENTES_PLANO.map(c=>[c.codigo,{codigo:c.codigo,unidade:c.unidade,estado:c.codigo==='ferroMg'?'COMPLETO':'DESCONHECIDO',...(c.codigo==='ferroMg'?{total:total/50}:{}),contagens:{incluidos:1,conhecidos:c.codigo==='ferroMg'?1:0,semComposicao:c.codigo==='ferroMg'?0:1,incompativeis:0,naoResolvidos:0},causas:c.codigo==='ferroMg'?[]:[{codigo:'ausente',quantidade:1}]}]))}};
}
function diferencas(antes:number,depois:number){
 return Object.fromEntries(codigos.map(c=>{
  const completo=c==='ferroMg'||!CAMPOS_MICRONUTRIENTES_PLANO.some(x=>x.codigo===c);
  const a=c==='ferroMg'?antes/50:antes,b=c==='ferroMg'?depois/50:depois;
  return [c,{codigo:c,unidade:unidade(c),delta:completo?{estado:'calculavel',diferenca:b-a,percentual:{estado:'calculavel',valor:(b-a)/a*100,arredondado:false}}:{estado:'indisponivel',motivo:'composicao_incompleta'}}];
 }));
}
export function respostaCenarios(totais:number[]=[150,200]){
 return {schemaVersao:1,motorVersao:'food06-cenarios-api-v1',natureza:'simulacao_nao_gravada',escopo:'rascunho_refeicoes_ativas',rascunhoId:'draft-1',rascunhoRevisao:2,ativacaoRevisao:1,
  original:estado(100),
  alternativas:totais.map((t,indice)=>({indice,fingerprint:String(indice).repeat(64).slice(0,64).replace(/[^0-9]/g,'a'),...estado(t),diferencas:diferencas(100,t),incompatibilidades:[] as string[]})),
  referencias:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},avisos:['fontes_resolvidas_como_no_salvamento']};
}

test('M12-2 limite de três alternativas', ()=>assert.equal(LIMITE_CENARIOS_RASCUNHO,3));

test('M12-2 projeta original e alternativas com as linhas da prévia, sem campos fora da allowlist', ()=>{
 const r=respostaCenarios();Reflect.set(r,'contextoClinico','CANARIO_PRIVADO');Reflect.set(r.alternativas[0],'nome','CANARIO_PRIVADO');
 const c=lerCenariosRascunho(r,base,2);
 assert.equal(c.alternativas.length,2);
 assert.equal(c.alternativas[0].fingerprint,'0'.repeat(64));
 const energia=c.alternativas[1].linhas.find(l=>l.codigo==='energiaKcal')!;
 assert.equal(energia.antes.valor,100);assert.equal(energia.depois.valor,200);assert.equal(energia.delta?.valor,100);
 assert.deepEqual(c.alternativas[0].incompatibilidades,[]);
 assert.ok(!JSON.stringify(c).includes('CANARIO'));
});

test('M12-2 recusa resposta de outro rascunho, revisão, motor ou quantidade diferente', ()=>{
 for(const [campo,valor] of [['rascunhoId','outro'],['rascunhoRevisao',3],['ativacaoRevisao',2],['motorVersao','food06-previa-api-v1'],['natureza','gravado'],['escopo','publicado']] as const){
  const r=respostaCenarios();Reflect.set(r,campo,valor);assert.throws(()=>lerCenariosRascunho(r,base,2),campo);
 }
 assert.throws(()=>lerCenariosRascunho(respostaCenarios(),base,3));
 const r=respostaCenarios();r.referencias.estado='comparavel';assert.throws(()=>lerCenariosRascunho(r,base,2));
 const s=respostaCenarios();s.alternativas[1].indice=0;assert.throws(()=>lerCenariosRascunho(s,base,2));
 const f=respostaCenarios();f.alternativas[0].fingerprint='X'.repeat(64);assert.throws(()=>lerCenariosRascunho(f,base,2));
 const i=respostaCenarios();i.alternativas[0].incompatibilidades=['inventada'];assert.throws(()=>lerCenariosRascunho(i,base,2));
 const d=respostaCenarios();d.alternativas[0].diferencas.energiaKcal.delta={estado:'calculavel',diferenca:999,percentual:{estado:'calculavel',valor:999,arredondado:false}};assert.throws(()=>lerCenariosRascunho(d,base,2));
});

test('M12-2 aceita incompatibilidade conhecida', ()=>{
 const r=respostaCenarios();r.alternativas[0].incompatibilidades=['cobertura_incompleta'];
 assert.deepEqual(lerCenariosRascunho(r,base,2).alternativas[0].incompatibilidades,['cobertura_incompleta']);
});

test('M12-2 cliente chama o BFF sem cache, só com as operações da allowlist', async()=>{
 const original=global.fetch;let url='',init:RequestInit|undefined;
 global.fetch=(async(u:RequestInfo|URL,i?:RequestInit)=>{url=String(u);init=i;return Response.json(respostaCenarios([150,200,250]));}) as typeof global.fetch;
 try{
  const controle=new AbortController();
  const r=await compararCenariosRascunhoPlano('paciente/1','plano/1',base,[[porcao(150)],[porcao(200)],[{...receita,itens:[{privado:true}]} as unknown as OperacaoCenario]],controle.signal);
  assert.equal(r.alternativas.length,3);
  assert.ok(url.endsWith('/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/rascunho/cenarios'));
  assert.equal(init?.method,'POST');assert.equal(init?.cache,'no-store');assert.equal(init?.signal,controle.signal);
  const corpo=JSON.parse(String(init?.body));
  assert.deepEqual(Object.keys(corpo).sort(),['alternativas','ativacaoRevisaoEsperada','rascunhoIdEsperado','rascunhoRevisaoEsperada']);
  assert.deepEqual(corpo.alternativas[2],{operacoes:[receita]});
  assert.ok(!String(init?.body).includes('privado'));
 }finally{global.fetch=original;}
});

test('M12-2 cliente recusa lista vazia ou acima do limite sem chamar o BFF', async()=>{
 const original=global.fetch;let chamou=false;global.fetch=(async()=>{chamou=true;return Response.json({});}) as typeof global.fetch;
 try{
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[],new AbortController().signal));
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[porcao(1)],[porcao(2)],[porcao(3)],[porcao(4)]],new AbortController().signal));
  assert.equal(chamou,false);
 }finally{global.fetch=original;}
});

test('M12-2 erros: 409 vira conflito específico, outros genéricos, resposta incoerente vira 502', async()=>{
 const original=global.fetch;
 try{
  global.fetch=(async()=>new Response('{"message":"CANARIO_PRIVADO"}',{status:409})) as typeof global.fetch;
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[porcao(150)]],new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===409&&!String((e as Error).message).includes('CANARIO'));
  global.fetch=(async()=>new Response('{}',{status:500})) as typeof global.fetch;
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[porcao(150)]],new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===500);
  global.fetch=(async()=>Response.json({schemaVersao:2})) as typeof global.fetch;
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[porcao(150)]],new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===502);
 }finally{global.fetch=original;}
});

const item=(chave:string,g:number):OperacaoCenario=>({tipo:'definir_porcao_manual',refeicaoChave:'r',itemChave:chave,quantidade:g/100,unidade:'porção',porcaoGramas:g});

test('M12-3 limite de quatro operações por alternativa', ()=>assert.equal(LIMITE_OPERACOES_CENARIO,4));

test('M12-3 cliente envia alternativa composta na ordem e recusa 0 ou mais de 4 operações sem chamar o BFF', async()=>{
 const original=global.fetch;let corpo:{alternativas:Array<{operacoes:unknown[]}>}|null=null,chamadas=0;
 global.fetch=(async(_u:RequestInfo|URL,i?:RequestInit)=>{chamadas++;corpo=JSON.parse(String(i?.body));return Response.json(respostaCenarios([150,300]));}) as typeof global.fetch;
 try{
  await compararCenariosRascunhoPlano('p','a',base,[[porcao(150)],[item('a',100),receita]],new AbortController().signal);
  assert.deepEqual(corpo!.alternativas[1],{operacoes:[item('a',100),receita]});
  chamadas=0;
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[]],new AbortController().signal));
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[item('a',1),item('b',2),item('c',3),item('d',4),item('e',5)]],new AbortController().signal));
  assert.equal(chamadas,0);
 }finally{global.fetch=original;}
});

test('M12-3 aplicar cenário chama a rota própria sem cache, com allowlist e fingerprint, e confere o ack', async()=>{
 const original=global.fetch;let url='',init:RequestInit|undefined;
 global.fetch=(async(u:RequestInfo|URL,i?:RequestInit)=>{url=String(u);init=i;return Response.json({id:'draft-1',rascunhoRevisao:3,edicaoEstado:'materializada',documentoEdicao:{privado:'CANARIO_PRIVADO'}});}) as typeof global.fetch;
 try{
  const controle=new AbortController(),fp='a'.repeat(64);
  const ack=await aplicarCenarioRascunhoPlano('paciente/1','plano/1',base,[item('a',100),{...receita,itens:[{privado:true}]} as unknown as OperacaoCenario],fp,controle.signal);
  assert.deepEqual(ack,{id:'draft-1',rascunhoRevisao:3});
  assert.ok(url.endsWith('/api/pacientes/paciente%2F1/planos-alimentares/plano%2F1/rascunho/cenarios/aplicar'));
  assert.equal(init?.method,'POST');assert.equal(init?.cache,'no-store');assert.equal(init?.signal,controle.signal);
  const corpo=JSON.parse(String(init?.body));
  assert.deepEqual(Object.keys(corpo).sort(),['ativacaoRevisaoEsperada','fingerprintEsperado','operacoes','rascunhoIdEsperado','rascunhoRevisaoEsperada']);
  assert.deepEqual(corpo.operacoes,[item('a',100),receita]);assert.equal(corpo.fingerprintEsperado,fp);
  assert.ok(!String(init?.body).includes('privado'));
 }finally{global.fetch=original;}
});

test('M12-3 aplicar cenário: 409 específico sem eco, ack incoerente vira 502, lista inválida não chama o BFF', async()=>{
 const original=global.fetch;let chamadas=0;
 try{
  global.fetch=(async()=>{chamadas++;return new Response('{"message":"CANARIO_PRIVADO"}',{status:409});}) as typeof global.fetch;
  await assert.rejects(aplicarCenarioRascunhoPlano('p','a',base,[item('a',1)],'a'.repeat(64),new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===409&&!String((e as Error).message).includes('CANARIO'));
  for(const ack of [{id:'outro',rascunhoRevisao:3,edicaoEstado:'materializada'},{id:'draft-1',rascunhoRevisao:2,edicaoEstado:'materializada'},{id:'draft-1',rascunhoRevisao:3,edicaoEstado:'pendente'}]){
   global.fetch=(async()=>{chamadas++;return Response.json(ack);}) as typeof global.fetch;
   await assert.rejects(aplicarCenarioRascunhoPlano('p','a',base,[item('a',1)],'a'.repeat(64),new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===502);
  }
  chamadas=0;
  await assert.rejects(aplicarCenarioRascunhoPlano('p','a',base,[],'a'.repeat(64),new AbortController().signal));
  await assert.rejects(aplicarCenarioRascunhoPlano('p','a',base,[item('a',1)],'curto',new AbortController().signal));
  assert.equal(chamadas,0);
 }finally{global.fetch=original;}
});

test('M12-3 adicionar alteração a uma alternativa: limite de quatro e alvo repetido recusados, como no backend',()=>{
 const outroItem=porcao(80,'i2');
 assert.equal(motivoRecusaOperacaoCenario([porcao(150)],outroItem),null);
 assert.equal(motivoRecusaOperacaoCenario([porcao(150)],receita),null);
 assert.match(motivoRecusaOperacaoCenario([porcao(150)],porcao(90))??'',/mesmo alimento/);
 assert.match(motivoRecusaOperacaoCenario([porcao(150)],{...porcao(90),tipo:'substituir_catalogo',alimentoComposicaoId:'a'})??'',/mesmo alimento/);
 assert.match(motivoRecusaOperacaoCenario([receita],{...receita})??'',/mesma receita/);
 assert.equal(motivoRecusaOperacaoCenario([receita],{...receita,porcoesDesejadas:2}),null);
 assert.equal(motivoRecusaOperacaoCenario([porcao(150)],{...porcao(150),refeicaoChave:'r2'}),null);
 const quatro=[1,2,3,4].map(n=>porcao(100,`i${n}`));
 assert.match(motivoRecusaOperacaoCenario(quatro,porcao(100,'i9'))??'',/quatro alterações/);
});

test('M12-3 resposta 200 que não é JSON vira 502 ao comparar e ao aplicar (R4 P3-2)',async()=>{
 const original=global.fetch;global.fetch=(async()=>new Response('x',{status:200})) as typeof global.fetch;
 try{
  await assert.rejects(compararCenariosRascunhoPlano('p','pl',base,[[porcao(150)]],new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===502);
  await assert.rejects(aplicarCenarioRascunhoPlano('p','pl',base,[porcao(150),receita],'a'.repeat(64),new AbortController().signal),(e:unknown)=>Reflect.get(e as object,'status')===502);
 }finally{global.fetch=original;}
});
