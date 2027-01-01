import test from 'node:test';
import assert from 'node:assert/strict';
import { CAMPOS_MICRONUTRIENTES_PLANO } from '../lib/micronutrientes-plano';
import { textoPercentualCenario, textoUlCenario } from '../lib/textos-referencias-dieteticas';
import { novoCenario, cenariosParaGuardar, LIMITE_CENARIOS_RASCUNHO, LIMITE_OPERACOES_CENARIO, lerCenariosRascunho, compararCenariosRascunhoPlano, aplicarCenarioRascunhoPlano, motivoRecusaOperacaoCenario, type BaseCenarios, type OperacaoCenario } from '../lib/cenarios-rascunho';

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

/* FOOD06 L5b: referências DRI opt-in nos cenários. Valores sintéticos: o leitor só confere coerência, não a tabela DRI. */
const VERSAO_REF='dri-sintetica-v1';
function nutrientesRef(ferro:number,posicao:'abaixo'|'igual'|'acima'){
 return CAMPOS_MICRONUTRIENTES_PLANO.map(c=>c.codigo==='ferroMg'
  ?{codigo:c.codigo,referencia:{estado:'comparavel',tipo:'RDA',quantidadePlanejada:ferro,unidadePlanejada:'mg',valorReferencia:8,unidadeReferencia:'mg',percentual:ferro/8*100,referenciaVersao:VERSAO_REF},
   ul:{estado:'comparavel',tipo:'UL',quantidadePlanejada:ferro,unidadePlanejada:'mg',valorReferencia:2.5,unidadeReferencia:'mg',percentual:ferro/2.5*100,posicao,referenciaVersao:VERSAO_REF}}
  :{codigo:c.codigo,referencia:{estado:'indisponivel',motivo:'dados_incompletos'},ul:{estado:'indisponivel',motivo:'dados_incompletos'}});
}
export function respostaCenariosComReferencias(totais:number[]=[150,200]){
 const r=respostaCenarios(totais) as Record<string,unknown>;
 r.referencias={estado:'calculado',fonteReferencias:{autoridade:'Fonte sintética',modificadaEm:'2026-01-01',licenca:'Uso sintético'},versaoReferencias:VERSAO_REF,contextoElegivel:true,motivosContexto:[],
  original:{nutrientes:nutrientesRef(2,'abaixo')},alternativas:totais.map((t,indice)=>({indice,nutrientes:nutrientesRef(t/50,t/50>2.5?'acima':'abaixo')}))};
 return r;
}
const confirmacoes={populacaoReferencia:'feminina' as const,populacaoConfirmada:true,gestacao:'nao' as const,lactacao:'nao' as const,aplicabilidade:'confirmada' as const,mesmoDiaPlanejado:true,tabagismo:'nao_informado' as const};

test('L5b sem pedir referências, resposta calculada é recusada; pedindo, indisponível é recusada', ()=>{
 assert.throws(()=>lerCenariosRascunho(respostaCenariosComReferencias(),base,2));
 assert.throws(()=>lerCenariosRascunho(respostaCenarios(),base,2,true));
});

test('L5b projeta as referências do original e de cada alternativa com os próprios totais', ()=>{
 const r=respostaCenariosComReferencias([150,200]);Reflect.set(r.referencias as object,'nascimento','CANARIO_PRIVADO');
 const c=lerCenariosRascunho(r,base,2,true);
 const orig=c.alternativas[0].referenciasOriginal!.nutrientes.ferroMg,a0=c.alternativas[0].referencias!.nutrientes.ferroMg,a1=c.alternativas[1].referencias!.nutrientes.ferroMg;
 assert.equal(orig.referencia.estado==='comparavel'&&orig.referencia.quantidadePlanejada,2);
 assert.equal(orig.ul.estado==='comparavel'&&orig.ul.posicao,'abaixo');
 assert.equal(a0.ul.estado==='comparavel'&&a0.ul.posicao,'acima');
 assert.equal(a1.referencia.estado==='comparavel'&&a1.referencia.quantidadePlanejada,4);
 assert.equal(c.alternativas[1].referenciasOriginal!.versao,VERSAO_REF);
 assert.ok(!JSON.stringify(c).includes('CANARIO'));
});

test('L5b recusa referências incoerentes com os totais, índice trocado ou quantidade diferente', ()=>{
 const troca=respostaCenariosComReferencias();const ref=troca.referencias as {alternativas:{indice:number;nutrientes:unknown}[];original:{nutrientes:unknown}};
 ref.alternativas[0].nutrientes=ref.original.nutrientes;assert.throws(()=>lerCenariosRascunho(troca,base,2,true),'total do original numa alternativa');
 const ind=respostaCenariosComReferencias();(ind.referencias as typeof ref).alternativas[1].indice=0;assert.throws(()=>lerCenariosRascunho(ind,base,2,true));
 const qtd=respostaCenariosComReferencias();(qtd.referencias as typeof ref).alternativas.pop();assert.throws(()=>lerCenariosRascunho(qtd,base,2,true));
 const pos=respostaCenariosComReferencias();Reflect.set(((pos.referencias as typeof ref).original.nutrientes as {codigo:string;ul:Record<string,unknown>}[]).find(n=>n.codigo==='ferroMg')!.ul,'posicao','acima');
 assert.throws(()=>lerCenariosRascunho(pos,base,2,true),'posição do UL contradiz os números');
});

test('L5b cliente envia o opt-in só com as sete confirmações e lê as referências', async()=>{
 const original=global.fetch;let init:RequestInit|undefined;
 let chamadas=0;global.fetch=(async(_u:RequestInfo|URL,i?:RequestInit)=>{chamadas++;init=i;return Response.json(respostaCenariosComReferencias([150]));}) as typeof global.fetch;
 try{
  await assert.rejects(compararCenariosRascunhoPlano('p','a',base,[[porcao(150)]],new AbortController().signal,{...confirmacoes,dataNascimento:'CANARIO_PRIVADO'} as typeof confirmacoes));
  assert.equal(chamadas,0,'chave fora da allowlist não sai do navegador');
  const r=await compararCenariosRascunhoPlano('p','a',base,[[porcao(150)]],new AbortController().signal,confirmacoes);
  const corpo=JSON.parse(String(init?.body));
  assert.equal(corpo.incluirReferencias,true);
  assert.deepEqual(Object.keys(corpo.confirmacoes).sort(),Object.keys(confirmacoes).sort());
  assert.ok(!String(init?.body).includes('CANARIO'));
  assert.ok(r.alternativas[0].referencias);
 }finally{global.fetch=original;}
});

test('L5b texto do UL na coluna do cenário: mostra o rascunho salvo só quando a posição muda', ()=>{
 assert.equal(textoUlCenario('acima','abaixo'),'UL: acima (no rascunho salvo: abaixo)');
 assert.equal(textoUlCenario('abaixo','abaixo'),'UL: abaixo');
 assert.equal(textoUlCenario('igual',undefined),'UL: igual');
 assert.equal(textoPercentualCenario({tipo:'RDA',percentual:62.5}),'63% da RDA');
 assert.equal(textoPercentualCenario({tipo:'AI',percentual:0.4}),'menos de 1% da AI');
});

test('CEN-D cenário novo usa o menor número livre, copia a lista de alterações e para no limite', ()=>{
 const alteracoes=[{literal:'x',operacao:porcao(150)}];
 const novo=novoCenario([{rotulo:'Cenário 1'},{rotulo:'Cenário 3'}],alteracoes)!;
 assert.equal(novo.rotulo,'Cenário 2');
 assert.deepEqual(Object.keys(novo).sort(),['alteracoes','chave','rotulo']);
 assert.deepEqual(novo.alteracoes,alteracoes);assert.notEqual(novo.alteracoes,alteracoes);
 assert.equal(novoCenario([{rotulo:'Cenário 1'},{rotulo:'Cenário 2'},{rotulo:'Cenário 3'}],alteracoes),null);
});

test('L5b R4 P2: o que o prontuário guarda dos cenários não leva resultado, referências nem respostas', ()=>{
 const resultado={base:'b',chaveReferencias:JSON.stringify({tabagismo:'sim',gestacao:'nao'}),alternativa:{fingerprint:'0'.repeat(64),linhas:[],incompatibilidades:[],referencias:{}}};
 const lista=[{chave:'c1',rotulo:'Cenário 1',alteracoes:[{literal:'x',operacao:porcao(150)}],resultado,conflito:true}];
 const guardado=cenariosParaGuardar(lista);
 assert.deepEqual(guardado,[{chave:'c1',rotulo:'Cenário 1',alteracoes:lista[0].alteracoes}]);
 assert.ok(!JSON.stringify(guardado).match(/tabagismo|chaveReferencias|resultado|referencias/));
 assert.deepEqual(cenariosParaGuardar([{...lista[0],nome:'Mais proteína'}]),[{chave:'c1',rotulo:'Cenário 1',nome:'Mais proteína',alteracoes:lista[0].alteracoes}]);
});
