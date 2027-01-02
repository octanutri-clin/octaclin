import {ajudaSintetica} from '../../scripts/fixtures/ajuda-dietetica.ts';
import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { pacienteId, planoIds, idsRefeicoes, resultado, prepararConsole } from './fixtures/console-pa06.mjs';
function analise(entrada,quantidade) {
  const incluidos=quantidade??entrada.selecoes.reduce((n,s)=>n+s.identidadesRefeicoes.length*2,0);
  const macros=new Set(['energiaKcal','proteinasG','carboidratosG','gordurasG','fibrasG','sodioMg']);
  const nutrientes=Object.fromEntries(Object.entries(resultado(0).nutrientes).filter(([c])=>!macros.has(c)).map(([codigo,n])=>[codigo,{
    codigo,unidade:n.unidade,estado:incluidos?'DESCONHECIDO':'INDISPONIVEL',contagens:{incluidos,conhecidos:0,semComposicao:incluidos,incompativeis:0,naoResolvidos:0},causas:[{codigo:incluidos?'ausente':'sem_componentes',quantidade:incluidos}]
  }]));
  if(incluidos){
    Object.assign(nutrientes.calcioMg,{estado:'COMPLETO',total:0,contagens:{incluidos,conhecidos:incluidos,semComposicao:0,incompativeis:0,naoResolvidos:0},causas:[]});
    Object.assign(nutrientes.ferroMg,{estado:'PARCIAL',quantidadeConhecida:1.2,contagens:{incluidos,conhecidos:1,semComposicao:incluidos-1,incompativeis:0,naoResolvidos:0},causas:[{codigo:'ausente',quantidade:incluidos-1}]});
  }
  return {ajuda:ajudaSintetica(),schemaVersao:1,motorVersao:'food06-factual-v1',calculadoEm:'2026-10-31T12:00:00.000Z',publicacoes:entrada.selecoes.map(s=>({planoId:s.planoId,versaoId:s.versaoIdEsperada,ativacaoRevisao:s.ativacaoRevisaoEsperada})),comparacoes:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},cobertura:{schemaVersao:1,nutrientes}};
}
async function preparar(page,quantidade) {
  await prepararConsole(page);
  await page.route(url=>url.pathname.endsWith('/selecao-calculo'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({planoId:planoIds[0],ativoParaPaciente:true,ativacaoRevisao:1,versao:{id:'versao-a',numero:1,publicadaEm:'2026-10-15T12:00:00.000Z'},refeicoes:[{identidadeId:idsRefeicoes[0],nome:'Refeição A',ordem:0,ativa:true}]})}));
  await page.route(url=>url.pathname.endsWith('/calculo-combinado'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(resultado(quantidade??route.request().postDataJSON().selecoes.reduce((n,s)=>n+s.identidadesRefeicoes.length*2,0)))}));
  await page.goto(`/pacientes/${pacienteId}?aba=plano_alimentar`,{waitUntil:'domcontentloaded'});
  await page.getByLabel('Adicionar plano desta página').selectOption(planoIds[0]);
  await page.getByRole('button',{name:'Adicionar',exact:true}).click();
  await expect(page.getByText(`${new Intl.NumberFormat('pt-BR').format((quantidade??2)*100)} kcal`)).toBeVisible();
}
const regiao=page=>page.getByRole('region',{name:'Micronutrientes da seleção',exact:true});
function registroHistorico(id,criadoEm,estado='COMPLETO',valor=0){
 const codigos=Object.keys(analise({selecoes:[{planoId:planoIds[0],versaoIdEsperada:'versao-a',ativacaoRevisaoEsperada:1,identidadesRefeicoes:[idsRefeicoes[0]]}]},1).cobertura.nutrientes);
 const nutrientes=Object.fromEntries(codigos.map(codigo=>{const unidade=analise({selecoes:[{planoId:planoIds[0],versaoIdEsperada:'versao-a',ativacaoRevisaoEsperada:1,identidadesRefeicoes:[idsRefeicoes[0]]}]},1).cobertura.nutrientes[codigo].unidade;return [codigo,{codigo,unidade,estado:'DESCONHECIDO',contagens:{incluidos:2,conhecidos:0,semComposicao:2,incompativeis:0,naoResolvidos:0},causas:[{codigo:'ausente',quantidade:2}]}];}));
 const n=nutrientes.ferroMg;n.estado=estado;n.contagens={incluidos:2,conhecidos:estado==='COMPLETO'?2:1,semComposicao:estado==='COMPLETO'?0:1,incompativeis:0,naoResolvidos:0};n.causas=estado==='COMPLETO'?[]:[{codigo:'ausente',quantidade:1}];if(estado==='COMPLETO')n.total=valor;else n.quantidadeConhecida=valor;
 const comparacaoAnterior={planejamento:'IGUAL',composicaoFonte:estado==='COMPLETO'?'DIFERENTE':'SEM_REGISTRO_ANTERIOR',referencia:'NAO_COMPARAVEL',contexto:'IGUAL',cobertura:Object.fromEntries(codigos.map(codigo=>[codigo,estado==='COMPLETO'?'DIFERENTE':'SEM_REGISTRO_ANTERIOR']))};
 return {schemaVersao:1,registro:{id,criadoEm},origem:{planoId:planoIds[0],versaoId:'versao-a',numero:1,status:'publicada',registradaEm:'2026-10-15T12:00:00.000Z'},comparacaoAnterior,motorVersao:'food06-v1',nutrientes,referencias:{estado:'indisponivel',motivo:'registro_sem_referencias'},bases:{planejamentoDocumentado:true,composicaoDocumentada:true,contextoDocumentado:true}};
}
test('FOOD06 carrega sob demanda, diferencia zero/parcial/ausente, filtra e atende teclado/axe',async({page},testInfo)=>{
  let pedidos=0;
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>{pedidos++;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))});});
  await preparar(page);expect(pedidos).toBe(0);
  const botao=await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).boundingBox();
  const cartao=await page.getByText('200 kcal',{exact:true}).boundingBox();
  expect(botao.y).toBeLessThan(cartao.y);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).focus();await page.keyboard.press('Enter');
  const r=regiao(page);await expect(r.getByRole('row',{name:/^Cálcio /})).toContainText('0 mg');
  await expect(r.getByRole('row',{name:/^Ferro /})).toContainText('1,2 mg contabilizados');
  await expect(r).toContainText('total real desconhecido');
  await expect(r.getByRole('row',{name:/^Selênio /})).toContainText('Composição desconhecida');
  await r.getByText('Detalhes de Ferro',{exact:true}).click();await expect(r).toContainText('Composição ausente: 1');
  await r.getByRole('button',{name:'Fechar micronutrientes e cobertura',exact:true}).scrollIntoViewIfNeeded();
  await page.screenshot({path:testInfo.outputPath('food06-interface.png'),fullPage:false});
  await r.getByLabel('Grupo de nutrientes').selectOption('vitaminas');await expect(r.getByRole('rowheader',{name:'Cálcio',exact:true})).toHaveCount(0);
  await r.getByRole('button',{name:'Limpar filtros'}).click();
  await r.getByLabel('Cobertura dos dados').selectOption('PARCIAL');await expect(r.getByRole('rowheader')).toHaveText(['Ferro']);
  await r.getByRole('button',{name:'Limpar filtros'}).click();
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  const tabela=r.getByRole('region',{name:'Tabela de micronutrientes, role horizontalmente se necessário'});
  await tabela.focus();await page.keyboard.press('ArrowRight');
  await expect.poll(()=>tabela.evaluate(el=>el.scrollLeft)).toBeGreaterThan(0);
  expect((await new AxeBuilder({page}).include('[aria-label="Micronutrientes da seleção"]').analyze()).violations).toEqual([]);
});
test('FOOD06409 impede resultado antigo e permite tentar novamente sem alterar seleção',async({page})=>{
  let pedidos=0;
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>{pedidos++;return route.fulfill(pedidos===1?{status:409,contentType:'application/json',body:'{"message":"Seleção alterada."}'}:{status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))});});
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await expect(regiao(page).getByRole('alert')).toContainText('Atualize a seleção');expect(pedidos).toBe(1);
  await regiao(page).getByRole('button',{name:'Atualizar seleção',exact:true}).click();await expect(regiao(page).getByRole('rowheader',{name:'Ferro',exact:true})).toBeVisible();
  expect(pedidos).toBe(2);
});
test('FOOD06 resposta atrasada não restaura composição da seleção anterior',async({page})=>{
  let liberar;const barreira=new Promise(resolve=>liberar=resolve);let pedidos=0;
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),async route=>{
    const corpo=analise(route.request().postDataJSON());pedidos++;
    if(pedidos===1)await barreira;
    try{await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(corpo)});}catch{/* Request sintético abortado após mudar seleção. */}
  });
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await expect.poll(()=>pedidos).toBe(1);await page.getByRole('checkbox',{name:'Refeição A'}).uncheck();
  await expect(regiao(page)).toContainText('Nenhum alimento ativo incluído');liberar();
  await expect(regiao(page)).not.toContainText('1,2 mg contabilizados');
});

for(const acao of ['focus','online','recalculo'])test(`FOOD06 invalidação ${acao} retira subtotal quando o acesso é revogado`,async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))}));
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await expect(regiao(page)).toContainText('1,2 mg contabilizados');
  await page.route(url=>url.pathname.endsWith('/selecao-calculo'),route=>route.fulfill({status:403,json:{message:'Acesso indisponível'}}));
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:403,json:{message:'Acesso indisponível'}}));
  await page.route(url=>url.pathname.endsWith('/calculo-combinado'),route=>route.fulfill({status:403,json:{message:'Acesso indisponível'}}));
  if(acao==='recalculo')await page.getByRole('button',{name:'Recalcular agora',exact:true}).click();
  else await page.evaluate(a=>window.dispatchEvent(new Event(a)),acao);
  await expect(regiao(page)).not.toContainText('1,2 mg contabilizados');
  await expect(regiao(page)).toContainText('Resultado oculto');
});


test('FOOD06 resposta inválida não apresenta composição completa nem erro interno',async({page})=>{
  let pedidos=0;
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>{
    pedidos++;const corpo=analise(route.request().postDataJSON());
    if(pedidos===1){corpo.cobertura.nutrientes.calcioMg.total=-1;corpo.interno='canario-interno-sintetico';}
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(corpo)});
  });
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await expect(regiao(page).getByRole('alert')).toContainText('Não foi possível carregar uma análise válida');
  await expect(regiao(page).getByRole('rowheader')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('canario-interno-sintetico');
  await regiao(page).getByRole('button',{name:'Tentar novamente',exact:true}).click();
  await expect(regiao(page).getByRole('rowheader',{name:'Cálcio',exact:true})).toBeVisible();
});

test('FOOD06 contribuições abre sob demanda e permite teclado',async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))}));
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await expect(regiao(page).getByRole('button',{name:'Ver alimentos de Cálcio',exact:true})).toBeVisible();
});

test('FOOD06 contribuições pagina, usa a seleção inteira e oculta tudo após403',async({page},testInfo)=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON(),26))}));
  let pedidos=0;
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes/contribuicoes'),route=>{
    pedidos++;const q=route.request().postDataJSON(),a=analise(q,26),c=a.cobertura.nutrientes[q.codigo];
    const porcao={codigo:q.codigo,unidade:'mg',estado:'COMPLETO',total:0,contagens:{incluidos:1,conhecidos:1,semComposicao:0,incompativeis:0,naoResolvidos:0},causas:[]};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({...a,motorVersao:'food06-contribuicoes-v1',codigo:q.codigo,pagina:q.pagina,limite:q.limite,total:26,cobertura:c,refeicoes:[{planoId:q.selecoes[0].planoId,identidadeRefeicao:q.selecoes[0].identidadesRefeicoes[0],nome:'Almoço sintético',cobertura:c,itens:Array.from({length:q.pagina===1?25:1},(_,i)=>({itemId:`10000000-0000-4000-8000-${String((q.pagina-1)*25+i+1).padStart(12,'0')}`,descricao:`Alimento sintético ${(q.pagina-1)*25+i+1}`,quantidade:'1.5',unidade:'porção',porcaoGramas:'100',cobertura:porcao}))}]})});
  });
  await preparar(page,26);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);await expect(r.getByRole('rowheader',{name:'Cálcio',exact:true})).toBeVisible();expect(pedidos).toBe(0);
  await r.getByRole('button',{name:'Ver alimentos de Cálcio',exact:true}).focus();await page.keyboard.press('Enter');
  await expect(r.getByText('Alimento sintético 1',{exact:true})).toBeVisible();
  await expect(r).toContainText('1,5 porção');await expect(r).toContainText('Página 1 de 2: 26 alimentos');
  expect((await new AxeBuilder({page}).include('[aria-label="Micronutrientes da seleção"]').analyze()).violations).toEqual([]);
  await r.getByRole('button',{name:'Próxima página de Cálcio',exact:true}).click();
  await expect(r.getByText('Alimento sintético 26',{exact:true})).toBeVisible();await expect(r.getByText('Alimento sintético 1',{exact:true})).toHaveCount(0);
  await expect(r.getByRole('button',{name:'Próxima página de Cálcio',exact:true})).toBeDisabled();
  await r.getByRole('region',{name:'Alimentos de Cálcio',exact:true}).scrollIntoViewIfNeeded();
  await r.getByRole('region',{name:'Alimentos de Cálcio',exact:true}).screenshot({path:testInfo.outputPath('food06-contribuicoes.png')});
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes/contribuicoes'),route=>route.fulfill({status:403,contentType:'application/json',body:'{"message":"canario-segredo"}'}));
  await r.getByRole('button',{name:'Página anterior de Cálcio',exact:true}).click();
  await expect(r.getByRole('rowheader',{name:'Cálcio',exact:true})).toHaveCount(0);
  await expect(r).not.toContainText('Alimento sintético');await expect(r).not.toContainText('canario-segredo');
  await expect(page.getByText('2.600 kcal',{exact:true})).toHaveCount(0);
});

test('FOOD06 fonte, ordem global e consulta exata da origem publicada',async({page},testInfo)=>{
  const refeicaoId='10000000-0000-4000-8000-000000000010';
  const ids=['10000000-0000-4000-8000-000000000011','10000000-0000-4000-8000-000000000012'];
  let origemPedidos=0,ultimaOrdem;
  await page.route(u=>u.pathname.endsWith('/analise-micronutrientes'),r=>r.fulfill({status:200,json:analise(r.request().postDataJSON())}));
  await page.route(u=>u.pathname.endsWith('/analise-micronutrientes/contribuicoes'),r=>{
    const q=r.request().postDataJSON(),a=analise(q);ultimaOrdem=q.ordem;
    const c=a.cobertura.nutrientes[q.codigo],porcao={...c,contagens:{incluidos:1,conhecidos:1,semComposicao:0,incompativeis:0,naoResolvidos:0}};
    return r.fulfill({status:200,json:{...a,motorVersao:'food06-contribuicoes-v1',codigo:q.codigo,pagina:q.pagina,limite:q.limite,ordem:q.ordem,total:2,cobertura:c,refeicoes:[{planoId:q.selecoes[0].planoId,identidadeRefeicao:q.selecoes[0].identidadesRefeicoes[0],refeicaoId,versaoNumero:1,nome:'Almoço sintético',cobertura:c,itens:ids.map((id,i)=>({itemId:id,posicaoSelecao:i+1,descricao:`Original ${i+1}`,quantidade:'1.5',unidade:'porção',porcaoGramas:'100',cobertura:porcao,composicao:{origem:'catalogo',preparacao:'Cozido',fonte:{codigo:'TACO',nome:'Fonte sintética',versao:'v1'}}}))}]}});
  });
  await page.route(u=>u.pathname.endsWith('/versoes/1'),r=>{origemPedidos++;return r.fulfill({status:200,json:{id:'versao-a',numero:1,status:'publicada',publicadaEm:'2026-10-31T12:00:00Z',objetivos:'CANARIO_PRIVADO',refeicoes:[{id:refeicaoId,nome:'Almoço sintético',itens:ids.map((id,i)=>({id,descricao:`Original ${i+1}`,quantidade:1.5,unidade:'porção',porcaoGramas:100}))}]}});});
  await preparar(page);await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  await page.getByRole('button',{name:'Ver alimentos de Cálcio',exact:true}).click();
  const detalhe=page.getByRole('region',{name:'Alimentos de Cálcio',exact:true});
  await expect(detalhe).toContainText('Preparo: Cozido');expect(origemPedidos).toBe(0);
  if(testInfo.project.name==='mobile-chromium')expect((await detalhe.boundingBox()).width).toBeLessThanOrEqual(page.viewportSize().width-32);
  await detalhe.getByLabel('Ordenar alimentos de Cálcio').selectOption('contribuicao');
  await expect.poll(()=>ultimaOrdem).toBe('contribuicao');
  if(testInfo.project.name==='mobile-chromium'){expect((await detalhe.boundingBox()).width).toBeLessThanOrEqual(page.viewportSize().width-32);expect(await detalhe.evaluate(el=>el.scrollWidth<=el.clientWidth)).toBe(true);}
  await detalhe.screenshot({path:testInfo.outputPath('food06-fonte-ordem.png')});
  const botao=detalhe.getByRole('button',{name:'Consultar origem de Original 1',exact:true});
  await botao.focus();await page.keyboard.press('Enter');
  const dialogo=page.getByRole('dialog',{name:'Origem publicada',exact:true});await expect(dialogo).toContainText('Versão 1');
  await expect(dialogo).toContainText('Almoço sintético');await expect(dialogo).toContainText('Original 2');
  await expect(dialogo).not.toContainText('CANARIO_PRIVADO');
  await dialogo.screenshot({path:testInfo.outputPath('food06-origem-publicada.png')});
  expect((await new AxeBuilder({page}).include('[role$="dialog"]').analyze()).violations).toEqual([]);
  await page.keyboard.press('Escape');await expect(dialogo).toHaveCount(0);await expect(botao).toBeFocused();
  await page.route(u=>u.pathname.endsWith('/versoes/1'),r=>r.fulfill({status:200,json:{id:'versao-errada',numero:1,status:'publicada',publicadaEm:'2026-10-31T12:00:00Z',refeicoes:[]}}));
  await botao.click();await expect(dialogo.getByRole('alert')).toContainText('Não foi possível confirmar');
  await expect(dialogo).not.toContainText('Original 2');await page.keyboard.press('Escape');
  let liberar,solicitado=false;const barreira=new Promise(resolve=>liberar=resolve);
  await page.route(u=>u.pathname.endsWith('/versoes/1'),async r=>{solicitado=true;await barreira;try{await r.fulfill({status:200,json:{id:'versao-a',numero:1,status:'publicada',publicadaEm:'2026-10-31T12:00:00Z',refeicoes:[{id:refeicaoId,nome:'Resposta tardia sintética',itens:ids.map(id=>({id,descricao:'Tardia',quantidade:1,unidade:'porção',porcaoGramas:100}))}]}});}catch{/* Fetch sintético cancelado. */}});
  await botao.click();await expect.poll(()=>solicitado).toBe(true);await page.keyboard.press('Escape');liberar();
  await expect(dialogo).toHaveCount(0);await expect(page.locator('body')).not.toContainText('Resposta tardia sintética');
  await page.route(u=>u.pathname.endsWith('/versoes/1'),r=>r.fulfill({status:403,json:{message:'CANARIO_INTERNO'}}));
  await botao.click();await expect(page.getByText('200 kcal',{exact:true})).toHaveCount(0);
  await expect(page.locator('[role$="dialog"]')).toHaveCount(0);await expect(page.locator('body')).not.toContainText('CANARIO_INTERNO');
});

test('FOOD06 M10 histórico pagina registros parciais sem interpolar e mantém tabela acessível',async({page})=>{
 const idAtual='20000000-0000-4000-8000-000000000010',idAnterior='20000000-0000-4000-8000-000000000011';let chamadas=0;
 await page.route(u=>u.pathname.endsWith('/analise-micronutrientes'),r=>r.fulfill({status:200,json:analise(r.request().postDataJSON())}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>{
  chamadas++;
  const atual=chamadas===1,registro=registroHistorico(atual?idAtual:idAnterior,atual?'2026-11-05T12:00:00.000Z':'2026-11-04T12:00:00.000Z',atual?'COMPLETO':'PARCIAL',atual?0:1.25);
  return r.fulfill({status:200,json:{schemaVersao:1,itens:[registro],temMais:atual,...(atual?{proximoCursor:{id:idAtual,criadoEm:'2026-11-05T12:00:00.000000Z'}}:{})}});
 });
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();
 const historico=page.getByRole('region',{name:'Histórico de micronutrientes planejados',exact:true});
 await expect(historico.getByRole('row')).toHaveCount(2);await expect(historico).toContainText('0 mg');await expect(historico).toContainText('Os pontos não são ligados');
 await expect(historico).toContainText('causa não é determinada');
 // No celular a tabela rola dentro do cartão; antes ela alargava o cartão e o fim ficava cortado.
 expect(await historico.evaluate(s=>s.getBoundingClientRect().right-(s.querySelector('table').parentElement.getBoundingClientRect().right))).toBeGreaterThanOrEqual(0);
 await historico.getByText('Ver dimensões',{exact:true}).first().click();
 await expect(historico).toContainText('Composição e fonte: Diferente (a causa não é determinada)');
 await expect(historico).toContainText('o contexto inclui data e confirmações registradas');
 await expect(historico.locator('polyline,path')).toHaveCount(0);await expect(historico.locator('circle')).toHaveCount(1);
 await historico.getByRole('button',{name:'Carregar registros anteriores',exact:true}).click();
 await expect(historico.getByRole('row')).toHaveCount(3);await expect(historico).toContainText('1,25 mg contabilizados; total real desconhecido');await expect(historico).toContainText('Fim do histórico disponível.');
 expect(chamadas).toBe(2);
 await historico.getByLabel('Nutriente no histórico').selectOption('selenioMcg');await expect(historico).toContainText('Composição desconhecida');await expect(historico.locator('circle')).toHaveCount(0);
 expect((await new AxeBuilder({page}).include('[aria-label="Histórico de micronutrientes planejados"]').analyze()).violations).toEqual([]);
});

test('FOOD06 M10 revogação de acesso no histórico invalida também a análise atual',async({page})=>{
 const id='20000000-0000-4000-8000-000000000020';
 await page.route(u=>u.pathname.endsWith('/analise-micronutrientes'),r=>r.fulfill({status:200,json:analise(r.request().postDataJSON())}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[registroHistorico(id,'2026-11-05T12:00:00.000Z')],temMais:true,proximoCursor:{id,criadoEm:'2026-11-05T12:00:00.000000Z'}}}));
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();
 const historico=page.getByRole('region',{name:'Histórico de micronutrientes planejados',exact:true});
 await expect(historico).toContainText('0 mg');
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:403,contentType:'application/json',body:'{"message":"CANARIO_ACESSO_NEGADO"}'}));
 await historico.getByRole('button',{name:'Carregar registros anteriores',exact:true}).click();
 await expect(historico.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true})).toBeDisabled();
 await expect(regiao(page).getByRole('rowheader')).toHaveCount(0);
 await expect(page.locator('body')).not.toContainText('CANARIO_ACESSO_NEGADO');
 await expect(page.locator('body')).not.toContainText('200 kcal');
});

test('FOOD06 M07 compara duas análises salvas e apresenta cobertura sem diagnóstico',async({page})=>{
 const antes='20000000-0000-4000-8000-000000000031',depois='20000000-0000-4000-8000-000000000032';let pedido;
 const a=registroHistorico(antes,'2026-11-04T12:00:00.000Z','COMPLETO',2),b=registroHistorico(depois,'2026-11-05T12:00:00.000Z','COMPLETO',3);
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[b,a],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/comparar'),r=>{
  pedido=r.request().postDataJSON();const macros=['energiaKcal','proteinasG','carboidratosG','gordurasG'];
  const estado=(registro,valor)=>({calculo:{nutrientes:Object.fromEntries(macros.map(c=>[c,{codigo:c,unidade:c==='energiaKcal'?'kcal':'g',estado:'completo',total:valor,itensComValor:1,itensIncluidos:1}]))},cobertura:{schemaVersao:1,nutrientes:registro.nutrientes}});
  const campos=[...macros.map(c=>({codigo:c,unidade:c==='energiaKcal'?'kcal':'g'})),...Object.values(a.nutrientes).map(n=>({codigo:n.codigo,unidade:n.unidade}))];
  const diferencas=Object.fromEntries(campos.map(c=>[c.codigo,{...c,delta:c.codigo==='ferroMg'||macros.includes(c.codigo)?{estado:'calculavel',diferenca:c.codigo==='ferroMg'?1:50,percentual:{estado:'calculavel',valor:50,arredondado:false}}:{estado:'indisponivel',motivo:'composicao_incompleta'}}]));
  return r.fulfill({status:200,json:{schemaVersao:1,motorVersao:'food06-comparacao-api-v1',escopoComparacao:'total_de_cada_versao_separadamente',antes:{registro:a.registro},depois:{registro:b.registro},atribuicaoCausal:'nao_estabelecida',referencias:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},bases:{planejamento:'alterada',composicao_fonte:'igual',referencia:'nao_documentada',contexto:'nao_documentada'},cobertura:Object.fromEntries(Object.keys(a.nutrientes).map(c=>[c,'igual'])),comparacao:{schemaVersao:1,motorVersao:'food06-previa-factual-v1',antes:estado(a,100),depois:estado(b,150),diferencas}}});
 });
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();
 const secao=page.getByRole('region',{name:'Comparar análises salvas'});await secao.getByRole('combobox',{name:'Antes',exact:true}).selectOption(antes);await secao.getByRole('combobox',{name:'Depois',exact:true}).selectOption(depois);await secao.getByRole('button',{name:'Comparar análises',exact:true}).click();
 await expect(secao.getByRole('row',{name:/^Ferro /})).toContainText('1 mg (50%)');await expect(secao).toContainText('Diferenças documentais não estabelecem causa');expect(pedido).toEqual({antesId:antes,depoisId:depois});
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar análises salvas"]').analyze()).violations).toEqual([]);
});

test('FOOD06 M07 revogação de acesso oculta a comparação e a análise corrente',async({page})=>{
 const antes='20000000-0000-4000-8000-000000000041',depois='20000000-0000-4000-8000-000000000042';
 const a=registroHistorico(antes,'2026-11-04T12:00:00.000Z','COMPLETO',2),b=registroHistorico(depois,'2026-11-05T12:00:00.000Z','COMPLETO',3);
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[b,a],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/comparar'),r=>r.fulfill({status:403,json:{message:'CANARIO_INTERNO'}}));
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();
 const secao=page.getByRole('region',{name:'Comparar análises salvas'});await secao.getByRole('combobox',{name:'Antes',exact:true}).selectOption(antes);await secao.getByRole('combobox',{name:'Depois',exact:true}).selectOption(depois);await secao.getByRole('button',{name:'Comparar análises',exact:true}).click();
 await expect(page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true})).toBeDisabled();await expect(page.locator('body')).not.toContainText('CANARIO_INTERNO');await expect(page.locator('body')).not.toContainText('200 kcal');
});

test('FOOD06 M07 ignora resposta tardia após alterar a seleção',async({page})=>{
 const antes='20000000-0000-4000-8000-000000000051',depois='20000000-0000-4000-8000-000000000052';let liberar,solicitado=false;const barreira=new Promise(resolve=>liberar=resolve);
 const a=registroHistorico(antes,'2026-11-04T12:00:00.000Z','COMPLETO',2),b=registroHistorico(depois,'2026-11-05T12:00:00.000Z','COMPLETO',3);
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[b,a],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/comparar'),async r=>{solicitado=true;await barreira;await r.fulfill({status:403,json:{message:'CANARIO_TARDIO'}}).catch(()=>{});});
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();const secao=page.getByRole('region',{name:'Comparar análises salvas'});
 await secao.getByRole('combobox',{name:'Antes',exact:true}).selectOption(antes);await secao.getByRole('combobox',{name:'Depois',exact:true}).selectOption(depois);await secao.getByRole('button',{name:'Comparar análises',exact:true}).click();await expect.poll(()=>solicitado).toBe(true);
 await secao.getByRole('combobox',{name:'Depois',exact:true}).selectOption(antes);liberar();await expect(secao).toContainText('Escolha duas análises diferentes.');await expect(secao.getByRole('alert')).toHaveCount(0);await expect(page.locator('body')).not.toContainText('CANARIO_TARDIO');await expect(page.getByRole('button',{name:'Fechar histórico de micronutrientes',exact:true})).toBeEnabled();
});

for(const [finalStatus,comContexto,trocarSelecao] of [...[200,409,403].flatMap(status=>[false,true].map(contexto=>[status,contexto,false])),[200,true,true]])test(`FOOD06 registro explícito repete o mesmo comando após falha incerta: ${finalStatus}, contexto=${comContexto}, troca=${trocarSelecao}`,async({page})=>{
 const plano='00000000-0000-4000-8000-000000000001';
 const versao='00000000-0000-4000-8000-000000000002',refeicao='00000000-0000-4000-8000-000000000003';
 await prepararConsole(page);
 await page.route(url=>url.pathname===`/api/pacientes/${pacienteId}/planos-alimentares`,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({itens:[{id:plano,pacienteId,profissionalId:'profissional-sintetico',titulo:'Plano A sintético',criadoEm:'2026-10-15T12:00:00.000Z',atualizadoEm:'2026-10-15T12:00:00.000Z',ativoParaPaciente:true,ativacaoRevisao:1,current:{id:versao,numero:1,status:'publicada',publicadoEm:'2026-10-15T12:00:00.000Z',criadoEm:'2026-10-15T12:00:00.000Z',atualizadoEm:'2026-10-15T12:00:00.000Z',refeicoes:[]},historico:[]}],total:1,pagina:1,limite:25})}));
 await page.route(url=>url.pathname===`/api/pacientes/${pacienteId}/planos-alimentares/${plano}`,route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:plano,pacienteId,titulo:'Plano A sintético',ativoParaPaciente:true,ativacaoRevisao:1,current:{id:versao,numero:1,status:'publicada',refeicoes:[],apresentacaoEstado:'configurada',preferenciasApresentacao:{schemaVersao:1,profissional:{},paciente:{}},ativacaoRevisao:1,ativoParaPaciente:true,ativacaoRefeicoes:[],totais:{energiaKcal:0,proteinasG:0,carboidratosG:0,gordurasG:0},calculo:{metaEnergeticaKcal:1800,metasMacronutrientes:{carboidratosG:225,proteinasG:90,gordurasG:60}}},historico:[]})}));
 await page.route(url=>url.pathname.endsWith('/selecao-calculo'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({planoId:plano,ativoParaPaciente:true,ativacaoRevisao:1,versao:{id:versao,numero:1,publicadaEm:'2026-10-15T12:00:00.000Z'},refeicoes:[{identidadeId:refeicao,nome:'Almoço sintético',ordem:0,ativa:true}]})}));
 await page.route(url=>url.pathname.endsWith('/calculo-combinado'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(resultado(2))}));
 const comandos=[];let liberar;const barreira=new Promise(resolve=>liberar=resolve);
 await page.route(url=>url.pathname.endsWith('/analises-factuais'),async route=>{comandos.push(route.request().postDataJSON());if(trocarSelecao&&comandos.length===2)await barreira;return route.fulfill({status:comandos.length===1?503:finalStatus,contentType:'application/json',body:JSON.stringify(comandos.length===1?{message:'interno-canario'}:{schemaVersao:1,registro:{id:'00000000-0000-4000-8000-000000000005',criadoEm:'2026-11-05T12:00:00.000Z'}})});});
 await page.goto(`/pacientes/${pacienteId}?aba=plano_alimentar`,{waitUntil:'domcontentloaded'});
 await page.getByLabel('Adicionar plano desta página').selectOption(plano);await page.getByRole('button',{name:'Adicionar',exact:true}).click();await expect(page.getByText('200 kcal',{exact:true})).toBeVisible();
 const r=page.getByRole('region',{name:'Salvar análise factual',exact:true});await r.getByRole('combobox',{name:'Plano a registrar'}).selectOption(plano);
 if(comContexto){
  const preencher=async()=>{await r.getByRole('checkbox',{name:'Registrar contexto desta análise',exact:true}).check();await r.getByRole('combobox',{name:'População de referência',exact:true}).selectOption('feminina');await r.getByRole('checkbox',{name:'Conferi a população de referência para esta análise',exact:true}).check();await r.getByRole('combobox',{name:'Gestação',exact:true}).selectOption('nao');await r.getByRole('combobox',{name:'Lactação',exact:true}).selectOption('nao');await r.getByRole('combobox',{name:'Aplicabilidade da população',exact:true}).selectOption('confirmada');await r.getByRole('checkbox',{name:'As refeições selecionadas representam o mesmo dia planejado',exact:true}).check();};
  await preencher();await r.getByRole('combobox',{name:'Plano a registrar'}).selectOption('');await r.getByRole('combobox',{name:'Plano a registrar'}).selectOption(plano);await expect(r.getByRole('checkbox',{name:'Registrar contexto desta análise',exact:true})).not.toBeChecked();
  await preencher();if(finalStatus===200&&!trocarSelecao){await r.getByRole('checkbox',{name:'Registrar contexto desta análise',exact:true}).focus();await page.keyboard.press('Tab');await expect(r.getByRole('combobox',{name:'População de referência',exact:true})).toBeFocused();expect((await new AxeBuilder({page}).include('[aria-label="Salvar análise factual"]').analyze()).violations).toEqual([]);await r.screenshot({path:test.info().outputPath('contexto-formulario.png')});await page.evaluate(()=>document.documentElement.style.fontSize='200%');expect(await r.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);await r.screenshot({path:test.info().outputPath('contexto-formulario-fonte200.png')});await page.evaluate(()=>document.documentElement.style.fontSize='');}await r.getByRole('button',{name:'Conferir análise antes de salvar'}).click();await expect(r).toContainText('Tabagismo: não informado');if(finalStatus===200&&!trocarSelecao)await r.screenshot({path:test.info().outputPath('contexto-resumo.png')});await expect(r).toContainText('População: feminina · escolha conferida');await r.getByRole('button',{name:'Cancelar conferência',exact:true}).click();await expect(r.getByRole('checkbox',{name:'Registrar contexto desta análise',exact:true})).not.toBeChecked();await preencher();
 }
 await r.getByRole('button',{name:'Conferir análise antes de salvar'}).click();
 await expect(r).toContainText('Almoço sintético');expect(comandos).toHaveLength(0);
 await r.getByRole('button',{name:'Confirmar e salvar análise'}).click();await expect(r.getByRole('alert')).toContainText('A gravação pode ter ocorrido');await expect(r).not.toContainText('interno-canario');
 await r.getByRole('button',{name:'Conferir resultado da mesma tentativa'}).click();if(trocarSelecao){await expect.poll(()=>comandos.length).toBe(2);await page.getByRole('checkbox',{name:'Almoço sintético',exact:true}).uncheck();await expect(r).toContainText('A seleção mudou');liberar();await expect(r.getByText('Salvando análise…',{exact:true})).toHaveCount(0);await expect(r).not.toContainText('Análise salva');await expect(r).toContainText('A seleção mudou');}else if(finalStatus===200)await expect(r.getByRole('status')).toContainText('Análise salva');else await expect(page.getByText(/Uma gravação anterior pode ter ocorrido/)).toBeVisible();expect(comandos).toHaveLength(2);expect(comandos[0]).toEqual(comandos[1]);expect(comandos[0].registro.origem.versaoId).toBe(versao);if(comContexto){expect(comandos[0].confirmacoes).toEqual({populacaoReferencia:'feminina',populacaoConfirmada:true,gestacao:'nao',lactacao:'nao',aplicabilidade:'confirmada',mesmoDiaPlanejado:true,tabagismo:'nao_informado'});expect(JSON.stringify(comandos)).not.toMatch(/nascimento|dataAnalise|idadeAnos|tenantId/);}else expect(comandos[0]).not.toHaveProperty('confirmacoes');
 if(finalStatus===200)expect((await new AxeBuilder({page}).include('[aria-label="Salvar análise factual"]').analyze()).violations).toEqual([]);
});
test('FOOD06 M07 distingue análises de planos não selecionados registradas no mesmo minuto',async({page})=>{
 const a=registroHistorico('20000000-0000-4000-8000-000000000061','2026-11-05T12:00:00.000Z','COMPLETO',2),b=registroHistorico('20000000-0000-4000-8000-000000000062','2026-11-05T12:00:00.000Z','COMPLETO',3);
 a.origem.planoId='20000000-0000-4000-8000-000000000071';b.origem.planoId='20000000-0000-4000-8000-000000000072';
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[b,a],temMais:false}}));
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();
 const secao=page.getByRole('region',{name:'Comparar análises salvas'}),seletor=secao.getByRole('combobox',{name:'Antes',exact:true});
 // allTextContents() não espera: sem aguardar o histórico carregar a lista pode estar vazia (corrida vista no CI em máquina lenta).
 await expect(seletor.locator('option')).toHaveCount(3);const rotulos=await seletor.locator('option').allTextContents();expect(rotulos).toHaveLength(3);expect(new Set(rotulos).size).toBe(rotulos.length);await expect(page.getByRole('rowheader',{name:/Análise 2/})).toBeVisible();
 await seletor.selectOption(a.registro.id);await expect(seletor).toHaveValue(a.registro.id);
});
for(const revogar of [false,true,'cancelar'])test(`FOOD06 relatório reautoriza antes de imprimir: revogado=${revogar}`,async({page})=>{
 const registro=registroHistorico('20000000-0000-4000-8000-000000000081','2026-11-05T12:00:00.000Z','COMPLETO',0);let chamadas=0,revogado=false,aguardando=false,liberar;const barreira=new Promise(resolve=>liberar=resolve);
 await page.addInitScript(()=>{window.print=()=>{window.__impressoesFood06=(window.__impressoesFood06??0)+1;window.dispatchEvent(new Event('afterprint'));};});
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[registro],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/relatorio'),async r=>{chamadas++;if(aguardando){await barreira;return r.fulfill({status:403,json:{message:'CANARIO_TARDIO'}}).catch(()=>{});}return r.fulfill(revogado?{status:403,json:{message:'CANARIO_PRIVADO'}}:{status:200,json:{schemaVersao:1,motorVersao:'food06-relatorio-factual-v1',geradoEm:'2026-11-05T13:00:00.000Z',registro:registro.registro,origem:registro.origem,referencias:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},contextoClinico:{estado:'nao_documentado_no_relatorio'},fontesComposicao:{estado:'resumo_documentado',itensIncluidos:2,semReferencia:0,fontesNaoDetalhadas:0,fontes:[{tipo:'TACO',versao:'1',quantidade:1},{tipo:'manual',quantidade:1}]},avisos:[],limites:['alimentacao_planejada_nao_consumo_real','ausencia_nao_equivale_a_zero','sem_diagnostico_ou_recomendacao','composicao_congelada_sem_catalogo_atual'],selecao:{planoAtivo:true,planoSelecionado:true,refeicoes:[{identidadeId:'refeicao-sintetica',ativa:true,selecionada:true}]},analise:{calculo:{nutrientes:Object.fromEntries(['energiaKcal','proteinasG','carboidratosG','gordurasG'].map(c=>[c,{codigo:c,unidade:c==='energiaKcal'?'kcal':'g',estado:'completo',total:c==='energiaKcal'?200:10,itensIncluidos:2,itensComValor:2}]))},cobertura:{schemaVersao:1,nutrientes:registro.nutrientes}}}});});
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();await page.getByRole('button',{name:'Conferir relatório da análise 1',exact:true}).click();
 const r=page.getByRole('region',{name:'Prévia do relatório factual'});await expect(r.getByRole('row',{name:/^Ferro /})).toContainText('0 mg');await expect(r).toContainText('TACO');await page.keyboard.press('Tab');await page.keyboard.press('Tab');expect(await page.evaluate(()=>!!document.activeElement?.closest('dialog'))).toBe(true);expect((await new AxeBuilder({page}).include('[data-food06-exportacao]').analyze()).violations).toEqual([]);if(revogar==='cancelar'){aguardando=true;try{await r.getByRole('button',{name:'Imprimir / salvar PDF',exact:true}).click();await expect(r.getByRole('button',{name:'Cancelar prévia',exact:true})).toBeEnabled();await r.getByRole('button',{name:'Cancelar prévia',exact:true}).click();await expect(r).toHaveCount(0);expect(await page.evaluate(()=>window.__impressoesFood06??0)).toBe(0);}finally{liberar();}return;}const chamadasAntes=chamadas;revogado=revogar;await r.getByRole('button',{name:'Imprimir / salvar PDF',exact:true}).click();
 if(revogar)await expect(r).toHaveCount(0);else{await expect.poll(()=>page.evaluate(()=>window.__impressoesFood06??0)).toBe(1);await expect(page.locator('body[data-food06-imprimindo]')).toHaveCount(0);await page.keyboard.press('Escape');await expect(r).toHaveCount(0);}
 expect(chamadas).toBe(chamadasAntes+1);expect(await page.evaluate(()=>window.__impressoesFood06??0)).toBe(revogar?0:1);await expect(page.locator('body')).not.toContainText('CANARIO_PRIVADO');
});
for(const modo of ['normal','cancelar','desmontar'])test(`FOOD06 PDF real imprime somente folha autorizada: modo=${modo}`,async({page},testInfo)=>{
 test.skip(process.env.FOOD06_PDF_REAL!=='true','Prova PDF local opt-in exige pdftotext; não substituída por HTML.');
 const {execFileSync}=await import('node:child_process');
 const registro=registroHistorico('20000000-0000-4000-8000-000000000091','2026-11-05T12:00:00.000Z','COMPLETO',0);
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[registro],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/relatorio'),r=>r.fulfill({status:200,json:{schemaVersao:1,motorVersao:'food06-relatorio-factual-v1',geradoEm:'2026-11-05T13:00:00.000Z',registro:registro.registro,origem:registro.origem,referencias:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},contextoClinico:{estado:'nao_documentado_no_relatorio'},fontesComposicao:{estado:'resumo_documentado',itensIncluidos:2,semReferencia:0,fontesNaoDetalhadas:0,fontes:[{tipo:'TACO',versao:'1',quantidade:1},{tipo:'manual',quantidade:1}]},avisos:[],limites:['alimentacao_planejada_nao_consumo_real','ausencia_nao_equivale_a_zero','sem_diagnostico_ou_recomendacao','composicao_congelada_sem_catalogo_atual'],selecao:{planoAtivo:true,planoSelecionado:true,refeicoes:[{identidadeId:'refeicao-sintetica',ativa:true,selecionada:true}]},analise:{calculo:{nutrientes:Object.fromEntries(['energiaKcal','proteinasG','carboidratosG','gordurasG'].map(c=>[c,{codigo:c,unidade:c==='energiaKcal'?'kcal':'g',estado:'completo',total:c==='energiaKcal'?200:10,itensIncluidos:2,itensComValor:2}]))},cobertura:{schemaVersao:1,nutrientes:registro.nutrientes}}}}));
 let textoPdf='',terminou=false;
 await page.exposeFunction('__pdfFood06',async()=>{if(modo==='cancelar')await page.getByRole('button',{name:'Cancelar prévia',exact:true}).evaluate(b=>b.click());if(modo==='desmontar'){await page.evaluate(()=>window.dispatchEvent(new Event('online')));await expect(page.getByRole('region',{name:'Prévia do relatório factual'})).toHaveCount(0);}await page.pdf({path:testInfo.outputPath('relatorio-sintetico.pdf'),format:'A4',printBackground:true,tagged:true});textoPdf=execFileSync('pdftotext',['-layout',testInfo.outputPath('relatorio-sintetico.pdf'),'-'],{encoding:'utf8'});terminou=true;});
 await page.addInitScript(()=>{window.print=()=>window.__pdfFood06();});
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();await page.getByRole('button',{name:'Conferir relatório da análise 1',exact:true}).click();const r=page.getByRole('region',{name:'Prévia do relatório factual'});await expect(r.getByRole('row',{name:/^Ferro /})).toContainText('0 mg');
 await page.evaluate(()=>{const folha=document.createElement('article');folha.className='folha-documento';folha.textContent='CANARIO_OUTRA_FOLHA';document.body.append(folha);});
 await r.getByRole('button',{name:'Imprimir / salvar PDF',exact:true}).click();await expect.poll(()=>terminou).toBe(true);
 if(modo!=='desmontar'){expect(textoPdf).toContain('OctaClin');expect(textoPdf).toContain('Ferro');expect(textoPdf).toContain('0 mg');expect(textoPdf).toContain('Energia');expect(textoPdf).toContain('200 kcal');expect(textoPdf).toContain('Seleção congelada');expect(textoPdf).toContain('TACO');expect(textoPdf).toContain('Entrada manual');expect(textoPdf).toContain('Limitações');expect(textoPdf).toContain('Não disponível');}else expect(textoPdf.trim()).toBe('');expect(textoPdf).not.toContain('CANARIO_OUTRA_FOLHA');expect(textoPdf).not.toContain('Paciente sintético');expect(textoPdf).not.toContain('Imprimir / salvar PDF');
 await expect(page.locator('body[data-food06-imprimindo]')).toHaveCount(0);
});
test('FOOD06 cancela relatório em carregamento e ignora resposta tardia',async({page})=>{
 const registro=registroHistorico('20000000-0000-4000-8000-000000000092','2026-11-05T12:00:00.000Z','COMPLETO',0);let liberar,solicitado=false;const barreira=new Promise(resolve=>liberar=resolve);
 await page.route(u=>u.pathname.endsWith('/analises-factuais/historico'),r=>r.fulfill({status:200,json:{schemaVersao:1,itens:[registro],temMais:false}}));
 await page.route(u=>u.pathname.endsWith('/analises-factuais/relatorio'),async r=>{solicitado=true;await barreira;await r.fulfill({status:503,json:{message:'CANARIO_TARDIO_RELATÓRIO'}}).catch(()=>{});});
 await preparar(page);await page.getByRole('button',{name:'Ver histórico de micronutrientes',exact:true}).click();await page.getByRole('button',{name:'Conferir relatório da análise 1',exact:true}).click();await expect.poll(()=>solicitado).toBe(true);await page.getByRole('button',{name:'Fechar relatório',exact:true}).click();liberar();
 await expect(page.getByRole('region',{name:'Prévia do relatório factual'})).toHaveCount(0);await expect(page.locator('body')).not.toContainText('CANARIO_TARDIO_RELATÓRIO');await expect(page.locator('body')).not.toContainText('Não foi possível conferir o relatório autorizado');await expect(page.getByRole('button',{name:'Conferir relatório da análise 1',exact:true})).toBeFocused();
});

/* FOOD06 M01 — origem registrada por nutriente, nos detalhes da tabela. */
function comOrigem(a) {
  const nutrientes=Object.fromEntries(Object.entries(a.cobertura.nutrientes).map(([codigo,n])=>{
    const base={contribuintes:n.contagens.conhecidos,fontes:[],semOrigemDocumentada:0,fontesNaoDetalhadas:0};
    if(codigo==='calcioMg')base.fontes=[{tipo:'TACO',codigo:'taco_nepa_unicamp',versao:'4.1',quantidade:n.contagens.conhecidos}];
    else if(codigo==='ferroMg')base.fontes=[{tipo:'manual',quantidade:n.contagens.conhecidos}];
    return [codigo,base];
  }));
  return {...a,fontes:{schemaVersao:1,vinculo:'origem_do_registro_de_composicao',nutrientes}};
}
test('FOOD06 M01 detalhes mostram a origem registrada por nutriente com a limitação, por teclado e sem violações axe',async({page},testInfo)=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(comOrigem(analise(route.request().postDataJSON())))}));
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).focus();await page.keyboard.press('Enter');
  const r=regiao(page);
  await expect(r.getByRole('row',{name:/^Cálcio /})).toContainText('0 mg');
  const resumo=r.getByText('Detalhes de Cálcio',{exact:true});await resumo.focus();await page.keyboard.press('Enter');
  await expect(r).toContainText('Origem registrada · 2 alimentos com valor conhecido');
  await expect(r).toContainText('TACO · NEPA/Unicamp · versão 4.1 · 2 alimentos');
  await r.getByText('Detalhes de Ferro',{exact:true}).click();
  await expect(r).toContainText('Origem registrada · 1 alimento com valor conhecido');
  await expect(r).toContainText('Entrada manual · 1 alimento');
  await expect(r).toContainText('Entrada manual: valores digitados no cadastro do alimento; não vêm de uma base catalogada.');
  await expect(r).toContainText('Não comprova que a base mediu este nutriente nem indica confiança científica.');
  await r.getByText('Detalhes de Selênio',{exact:true}).click();
  await expect(r).toContainText('Nenhum alimento com valor conhecido de Selênio: não há origem a informar.');
  await expect(r.getByRole('row',{name:/^Selênio /})).toContainText('Composição desconhecida');
  await expect(r.getByRole('row',{name:/^Ferro /})).toContainText('1,2 mg contabilizados');
  await resumo.scrollIntoViewIfNeeded();
  await page.screenshot({path:testInfo.outputPath('food06-m01-origem.png'),fullPage:false});
  await page.evaluate(()=>document.documentElement.style.fontSize='32px');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
  expect((await new AxeBuilder({page}).include('[aria-label="Micronutrientes da seleção"]').analyze()).violations).toEqual([]);
});
test('FOOD06 M01 resposta sem origem por nutriente não presume fonte',async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))}));
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);await r.getByText('Detalhes de Cálcio',{exact:true}).click();
  await expect(r).toContainText('Origem por nutriente não disponibilizada nesta resposta.');
  await expect(r).not.toContainText('TACO');
});
test('FOOD06 M01 resposta com origem inconsistente não apresenta composição nem erro interno',async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>{const a=comOrigem(analise(route.request().postDataJSON()));a.fontes.nutrientes.calcioMg.contribuintes=1;return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(a)});});
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);
  await expect(r.getByRole('alert')).toContainText('Não foi possível carregar uma análise válida.');
  await expect(r.getByRole('row',{name:/^Cálcio /})).toHaveCount(0);
  await expect(r).not.toContainText('TACO');
});

test('FOOD06 M01 NUXA origem na própria linha: resumo sempre, exceção integral, sem linha sem valor e legenda acima da tabela',async({page},testInfo)=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>{
    const a=comOrigem(analise(route.request().postDataJSON()));
    // Cálcio: TACO + USDA + IBGE (3 bases) para provar o "+N"; ferro: entrada manual + 1 sem origem documentada.
    const incl=a.cobertura.nutrientes.calcioMg.contagens.incluidos;
    Object.assign(a.cobertura.nutrientes.calcioMg,{contagens:{incluidos:incl,conhecidos:incl,semComposicao:0,incompativeis:0,naoResolvidos:0}});
    a.fontes.nutrientes.calcioMg={contribuintes:incl,fontes:[{tipo:'TACO',codigo:'taco_nepa_unicamp',versao:'4.1',quantidade:1},{tipo:'USDA',codigo:'usda_fdc_foundation',versao:'2025.4',quantidade:1}],semOrigemDocumentada:0,fontesNaoDetalhadas:0};
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(a)});
  });
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);
  await expect(r).toContainText('A origem vale só para os alimentos com composição conhecida de cada nutriente.');
  const calcio=r.getByRole('row',{name:/^Cálcio /}),ferro=r.getByRole('row',{name:/^Ferro /}),selenio=r.getByRole('row',{name:/^Selênio /});
  const mobile=testInfo.project.name.startsWith('mobile');
  const linhaOrigem=(row)=>row.locator(mobile?'span.sm\\:hidden':'span.hidden').first();
  await expect(linhaOrigem(calcio)).toBeVisible();
  await expect(linhaOrigem(calcio)).toContainText(mobile?'Origem registrada: TACO 4.1 · +1 fonte':'Origem registrada: TACO 4.1 · USDA Foundation 2025.4');
  await expect(ferro).toContainText('Inclui entrada manual (1 alimento)');
  await expect(ferro.locator('[data-origem-linha] p').first()).toContainText('Inclui entrada manual (1 alimento)');
  await expect(ferro.locator('span.sm\\:hidden, span.hidden')).toHaveCount(0);
  await expect(selenio.locator('[data-origem-linha]')).toHaveCount(0);
  const legenda=r.getByText('A origem vale só para os alimentos com composição conhecida',{exact:false}).first(),tabela=r.getByRole('region',{name:'Tabela de micronutrientes, role horizontalmente se necessário'});
  expect((await legenda.boundingBox()).y).toBeLessThan((await tabela.boundingBox()).y);
  await page.screenshot({path:testInfo.outputPath('food06-m01-linha.png'),fullPage:false});
  expect((await new AxeBuilder({page}).include('[aria-label="Micronutrientes da seleção"]').analyze()).violations).toEqual([]);
});

test('FOOD06 M01 resumo da tabela, filtro por origem e legenda colada à tabela',async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(comOrigem(analise(route.request().postDataJSON())))}));
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);
  await expect(r.locator('[data-origem-resumo]')).toContainText('Entrada manual em 1 de 22 nutrientes.');
  await expect(r.locator('[data-origem-resumo]')).not.toContainText('Origem a conferir');
  // A legenda é o elemento imediatamente acima da tabela (sem rolar para achá-la).
  const legenda=r.getByText('A origem vale só para os alimentos com composição conhecida',{exact:false}).first(),tabela=r.getByRole('region',{name:'Tabela de micronutrientes, role horizontalmente se necessário'});
  const l=await legenda.boundingBox(),t=await tabela.boundingBox();
  expect(t.y-(l.y+l.height)).toBeLessThan(40);expect(t.y).toBeGreaterThan(l.y);
  const origem=r.getByLabel('Origem dos dados');
  await origem.selectOption('entrada_manual');
  await expect(r.getByRole('rowheader')).toHaveText(['Ferro']);
  await origem.selectOption('atencao');
  await expect(r.getByText('Nenhum nutriente corresponde aos filtros.')).toBeVisible();
  await r.getByRole('button',{name:'Limpar filtros'}).click();
  await expect(origem).toHaveValue('todas');
  await expect(r.getByText('22 de 22 nutrientes exibidos.')).toBeVisible();
  expect((await new AxeBuilder({page}).include('[aria-label="Micronutrientes da seleção"]').analyze()).violations).toEqual([]);
});
test('FOOD06 M01 sem origem na resposta não há filtro nem resumo de origem',async({page})=>{
  await page.route(url=>url.pathname.endsWith('/analise-micronutrientes'),route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(analise(route.request().postDataJSON()))}));
  await preparar(page);
  await page.getByRole('button',{name:'Ver micronutrientes e cobertura',exact:true}).click();
  const r=regiao(page);await expect(r.getByLabel('Grupo de nutrientes')).toBeVisible();
  await expect(r.getByLabel('Origem dos dados')).toHaveCount(0);await expect(r.locator('[data-origem-resumo]')).toHaveCount(0);
});
