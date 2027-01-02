import { test,expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {prepararPrevia,previaFactual} from './fixtures/food06-previa.mjs';
import {pacienteId,planoIds} from './fixtures/console-pa06.mjs';
import {prepararReceitaPrevia,abrirReceita,receitaId} from './fixtures/food06-receita-previa.mjs';

/** Resposta sintética da comparação: energia e macros iguais ao peso proposto (original 100 g). */
function respostaCenarios(p){
 const alternativas=p.alternativas.map((a,indice)=>{
  // Gramas sintéticos somados: cada porção troca os 100 g originais; cada receita acrescenta 100 g por porção.
  const gramas=a.operacoes.reduce((t,op)=>op.tipo==='inserir_receita'?t+op.porcoesDesejadas*100:t-100+op.porcaoGramas,100);
  const f=previaFactual({...p,operacao:{...a.operacoes[0],porcaoGramas:gramas}});
  return {indice,fingerprint:a.operacoes.length>1?'c'.repeat(64):String(gramas).padStart(64,'0'),...f.comparacao.depois,diferencas:f.comparacao.diferencas,incompatibilidades:[]};
 });
 const base=previaFactual({...p,operacao:{porcaoGramas:100}});
 return {schemaVersao:1,motorVersao:'food06-cenarios-api-v1',natureza:'simulacao_nao_gravada',escopo:'rascunho_refeicoes_ativas',rascunhoId:p.rascunhoIdEsperado,rascunhoRevisao:p.rascunhoRevisaoEsperada,ativacaoRevisao:p.ativacaoRevisaoEsperada,
  original:base.comparacao.antes,alternativas,referencias:{estado:'indisponivel',motivo:'referencias_nao_habilitadas'},ajuda:base.ajuda,avisos:['fontes_resolvidas_como_no_salvamento']};
}
/** L5: referências sintéticas só do ferro (RDA 8 mg, UL 2,5 mg fictícios), coerentes com a cobertura de cada lado. */
function referenciasSinteticas(resposta,confirmacoes){
 const lado=cobertura=>Object.values(cobertura.nutrientes).map(n=>{
  if(!confirmacoes.mesmoDiaPlanejado)return {codigo:n.codigo,referencia:{estado:'indisponivel',motivo:'dia_nao_confirmado'},ul:{estado:'indisponivel',motivo:'dia_nao_confirmado'}};
  if(n.estado!=='COMPLETO')return {codigo:n.codigo,referencia:{estado:'indisponivel',motivo:'dados_incompletos'},ul:{estado:'indisponivel',motivo:'dados_incompletos'}};
  const t=n.total;return {codigo:n.codigo,referencia:{estado:'comparavel',tipo:'RDA',quantidadePlanejada:t,unidadePlanejada:'mg',valorReferencia:8,unidadeReferencia:'mg',percentual:t/8*100,referenciaVersao:'dri-sintetica-v1'},
   ul:{estado:'comparavel',tipo:'UL',quantidadePlanejada:t,unidadePlanejada:'mg',valorReferencia:2.5,unidadeReferencia:'mg',percentual:t/2.5*100,posicao:t>2.5?'acima':t<2.5?'abaixo':'igual',referenciaVersao:'dri-sintetica-v1'}};
 });
 return {estado:'calculado',fonteReferencias:{autoridade:'Fonte sintética',modificadaEm:'2026-01-01',licenca:'Uso sintético'},versaoReferencias:'dri-sintetica-v1',contextoElegivel:true,motivosContexto:[],
  original:{nutrientes:lado(resposta.original.cobertura)},alternativas:resposta.alternativas.map((a,indice)=>({indice,nutrientes:lado(a.cobertura)}))};
}
async function preparar(page){
 const c=await prepararPrevia(page);const cenarios=[];let falha=0;
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),r=>{
  const p=r.request().postDataJSON();cenarios.push(p);
  if(falha)return r.fulfill({status:falha,json:{message:'CANARIO_PRIVADO'}});
  const resposta=respostaCenarios(p);
  if(p.incluirReferencias)resposta.referencias=referenciasSinteticas(resposta,p.confirmacoes);
  return r.fulfill({status:200,json:resposta});
 });
 return {...c,cenarios,falharCenarios:s=>{falha=s;}};
}
async function adicionar(page,gramas){
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await modal.getByLabel('Peso proposto (g)',{exact:true}).fill(String(gramas));
 await modal.getByLabel('Quantidade proposta',{exact:true}).fill(String(gramas/100).replace('.',','));
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:/Cenário \d adicionado/})).toBeVisible();
 await modal.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(modal).toHaveCount(0);
}
const painel=page=>page.getByRole('region',{name:'Comparar cenários',exact:true});
/** NUX-B-01: no celular, nome, duplicar e remover ficam atrás de "Mais ações". No computador o botão não existe. */
const maisAcoes=async p=>{
 await expect(p.getByRole('button',{name:/^Aplicar Cenário/}).first()).toBeVisible();
 const fechados=p.getByRole('button',{name:/^Mais ações do Cenário/,expanded:false});
 while(await fechados.count())await fechados.first().click();
};

test('M12-2 compara cenários lado a lado sem gravar, com operação literal e micros recolhidos',async({page},testInfo)=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);
 await expect(p).toContainText('Almoço sintético: Alimento sintético 100 g → 150 g');
 await expect(p).toContainText('Almoço sintético: Alimento sintético 100 g → 200 g');
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const energia=p.getByRole('row',{name:/^Energia/});
 await expect(energia).toContainText('100');
 if(!testInfo.project.name.includes('mobile')){await expect(energia).toContainText('+50');await expect(energia).toContainText('+100');}
 await expect(p.getByRole('row',{name:/^Ferro/})).toBeHidden();
 await p.getByText('Micronutrientes',{exact:false}).first().click();
 await expect(p.getByRole('row',{name:/^Ferro/})).toBeVisible();
 expect(c.cenarios).toHaveLength(1);
 expect(c.cenarios[0].alternativas.map(a=>a.operacoes[0].porcaoGramas)).toEqual([150,200]);
 expect(Object.keys(c.cenarios[0]).sort()).toEqual(['alternativas','ativacaoRevisaoEsperada','rascunhoIdEsperado','rascunhoRevisaoEsperada']);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
 await p.screenshot({path:testInfo.outputPath('food06-m12-cenarios.png')});
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 const ids=await page.locator('[id]').evaluateAll(n=>n.map(e=>e.id));expect(new Set(ids).size).toBe(ids.length);
 const armazenado=await page.evaluate(()=>JSON.stringify({...localStorage})+JSON.stringify({...sessionStorage}));expect(armazenado).not.toContain('150');
 const persistente=await page.evaluate(async()=>({bancos:(await indexedDB.databases?.()??[]).map(b=>b.name),caches:await caches.keys()}));
 expect(JSON.stringify(persistente)).not.toMatch(/cenario|150/i);
});

test('M12-2 aplicar usa a confirmação M04 com o fingerprint da alternativa e desatualiza as demais',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 2 ao rascunho',exact:true}).click();
 await expect.poll(()=>c.confirmacoes.length).toBe(1);
 expect(c.confirmacoes[0]).toMatchObject({rascunhoRevisaoEsperada:1,fingerprintEsperado:'200'.padStart(64,'0'),operacao:{tipo:'definir_porcao_manual',porcaoGramas:200}});
 await expect(p).not.toContainText('100 g → 200 g');
 await expect(p).toContainText('desatualizad');
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
 await p.getByRole('button',{name:'Recalcular todos',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(2);expect(c.cenarios[1].rascunhoRevisaoEsperada).toBe(2);
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 expect(c.saves).toHaveLength(0);
});

test('M12-2 editar outro campo desatualiza e bloqueia aplicar até recalcular',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await expect(p).toContainText('desatualizad');
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
 expect(c.confirmacoes).toHaveLength(0);
});

test('M12-2 conflito mostra mensagem e recalcula só o cenário escolhido, sem eco do backend',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);c.falharCenarios(409);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('alert')).toContainText('O rascunho ou um dos itens mudou');
 await expect(page.locator('body')).not.toContainText('CANARIO_PRIVADO');
 c.falharCenarios(0);
 await p.getByRole('button',{name:'Recalcular este cenário: Cenário 2',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(2);
 expect(c.cenarios[1].alternativas.map(a=>a.operacoes[0].porcaoGramas)).toEqual([200]);
 await expect(p.getByRole('button',{name:'Aplicar Cenário 2 ao rascunho',exact:true})).toBeEnabled();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
});

test('M12-2 limite de três cenários e remoção',async({page})=>{
 await preparar(page);
 for(const g of [110,120,130])await adicionar(page,g);
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await expect(modal.getByRole('button',{name:'Adicionar como cenário',exact:true})).toBeDisabled();
 await expect(modal).toContainText('Limite de três cenários');
 await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
 const p=painel(page);
 await maisAcoes(p);await p.getByRole('button',{name:'Remover Cenário 2',exact:true}).click();
 await expect(p).not.toContainText('100 g → 120 g');
 await expect(p).toContainText('100 g → 130 g');
});

test('M12-2 no celular mostra o original e uma alternativa por vez',async({page},testInfo)=>{
 test.skip(!testInfo.project.name.includes('mobile'),'Somente no projeto móvel');
 await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const energia=p.getByRole('row',{name:/^Energia/});
 await expect(energia.getByText('+50',{exact:false})).toBeVisible();await expect(energia.getByText('+100',{exact:false})).toBeHidden();
 await p.getByLabel('Cenário exibido',{exact:true}).selectOption({label:'Cenário 2'});
 await expect(energia.getByText('+100',{exact:false})).toBeVisible();await expect(energia.getByText('+50',{exact:false})).toBeHidden();
 const largura=await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth);expect(largura).toBe(true);
});

test('M12-2 receita entra como cenário pela conferência da inserção, sem gravar',async({page})=>{
 const c=await prepararReceitaPrevia(page);const cenarios=[];
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),r=>{const p=r.request().postDataJSON();cenarios.push(p);return r.fulfill({status:200,json:respostaCenarios(p)});});
 const modal=await abrirReceita(page);
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:'Cenário 1 adicionado'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 const p=painel(page);
 await expect(p).toContainText('Almoço sintético: + Receita sintética M04, 1,5 porções');
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('row',{name:/^Energia/})).toContainText('+150');
 expect(cenarios[0].alternativas[0].operacoes[0]).toEqual({tipo:'inserir_receita',refeicaoChave:'r-sintetica',receitaId,receitaVersaoEsperada:3,porcoesDesejadas:1.5});
 expect(c.confirmacoes).toHaveLength(0);expect(c.saves).toHaveLength(0);expect(c.detalhe.draft.documentoEdicao.refeicoes[0].itens).toHaveLength(1);
});

test('M12-2 recusa cenário repetido sem duplicar a lista',async({page})=>{
 await preparar(page);await adicionar(page,150);
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await modal.getByLabel('Peso proposto (g)',{exact:true}).fill('150');await modal.getByLabel('Quantidade proposta',{exact:true}).fill('1,5');
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await expect(modal.getByRole('alert')).toContainText('Este cenário já foi adicionado.');
 await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
 await expect(painel(page).getByRole('listitem').filter({hasText:'100 g → 150 g'})).toHaveCount(1);
});

test('M12-2 falha ao aplicar mantém os cenários, explica a consequência e permite recalcular',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 c.falhar(409);
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true}).click();
 await expect(p.getByRole('alert')).toContainText('Os cenários continuam na lista');
 await expect(page.locator('body')).not.toContainText('CANARIO_PRIVADO');
 await expect(p).toContainText('100 g → 150 g');await expect(p).toContainText('100 g → 200 g');
 await expect(p.getByRole('alert')).toContainText('Reconciliar');
 c.falhar(0);
 await page.getByRole('button',{name:'Reconciliar',exact:true}).click();
 await page.getByRole('button',{name:'Descartar e recarregar',exact:true}).click();
 await expect(p).toContainText('100 g → 150 g');await expect(p).toContainText('100 g → 200 g');
 await expect(p).toContainText('Retome a edição nesta aba');
 await page.getByRole('button',{name:'Editar nesta aba',exact:true}).click();
 await p.getByRole('button',{name:'Recalcular este cenário: Cenário 1',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 expect(c.saves).toHaveLength(0);
});

test('M12-2 403 no cálculo mostra falha genérica, sem eco do backend e sem permitir aplicar',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const p=page.getByRole('region',{name:'Comparar cenários',exact:true});c.falharCenarios(403);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(page.getByText('Não foi possível comparar os cenários',{exact:false}).first()).toBeVisible();
 await expect(page.locator('body')).not.toContainText('CANARIO_PRIVADO');
 await expect(page.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toHaveCount(0).catch(async()=>{await expect(page.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();});
 expect(c.confirmacoes).toHaveLength(0);expect(c.saves).toHaveLength(0);
});

/** M12-3: rota de aplicar a alternativa composta; grava tudo de uma vez e devolve o ack do rascunho. */
async function rotaAplicar(page,c){
 const aplicacoes=[];let falha=0;
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios/aplicar'),r=>{
  const p=r.request().postDataJSON();aplicacoes.push(p);
  if(falha)return r.fulfill({status:falha,json:{message:'CANARIO_PRIVADO'}});
  for(const op of p.operacoes){
   if(op.tipo==='inserir_receita')c.detalhe.draft.documentoEdicao.refeicoes[0].itens.push({...c.detalhe.draft.documentoEdicao.refeicoes[0].itens[0],chaveCliente:'receita-aplicada',descricao:'Ingrediente da receita sintética',porcaoGramas:op.porcoesDesejadas*100});
   else Object.assign(c.detalhe.draft.documentoEdicao.refeicoes[0].itens[0],{porcaoGramas:op.porcaoGramas,quantidade:op.quantidade});
  }
  c.detalhe.draft.rascunhoRevisao++;return r.fulfill({status:200,json:c.detalhe.draft});
 });
 return {aplicacoes,falharAplicar:s=>{falha=s;}};
}
async function montarComposta(page){
 const modal=await abrirReceita(page);
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:'Cenário 1 adicionado'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 // prepararReceitaPrevia recarrega a página: a refeição volta recolhida.
 const expandir=page.getByRole('button',{name:/Expandir refeição/}).first();
 if(await expandir.isVisible())await expandir.click();
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const dialogo=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await dialogo.getByLabel('Peso proposto (g)',{exact:true}).fill('150');
 await dialogo.getByLabel('Quantidade proposta',{exact:true}).fill('1,5');
 await dialogo.getByRole('button',{name:'Adicionar ao Cenário 1',exact:true}).click();
 await expect(dialogo.getByRole('status').filter({hasText:'Alteração adicionada ao Cenário 1'})).toBeVisible();
 await dialogo.getByRole('button',{name:'Cancelar',exact:true}).click();await expect(dialogo).toHaveCount(0);
}

test('M12-3 monta a alternativa composta pelos diálogos, compara em ordem e aplica tudo de uma vez',async({page},testInfo)=>{
 const c=await prepararReceitaPrevia(page);const cenarios=[];
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),r=>{const p=r.request().postDataJSON();cenarios.push(p);return r.fulfill({status:200,json:respostaCenarios(p)});});
 const a=await rotaAplicar(page,c);
 await montarComposta(page);
 const p=painel(page);
 await expect(p).toContainText('Combinação de 2 alterações');
 const lista=p.getByRole('list',{name:'Alterações do Cenário 1',exact:true});
 await expect(lista.getByRole('listitem')).toContainText(['Almoço sintético: + Receita sintética M04, 1,5 porções','Almoço sintético: Alimento sintético 100 g → 150 g']);
 await expect(p.getByRole('listitem').filter({hasText:'Cenário 1'})).toHaveCount(1);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect.poll(()=>cenarios.length).toBe(1);
 expect(cenarios[0].alternativas).toHaveLength(1);
 expect(cenarios[0].alternativas[0].operacoes.map(o=>o.tipo)).toEqual(['inserir_receita','definir_porcao_manual']);
 await expect(p.getByRole('row',{name:/^Energia/})).toContainText('+200');
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await p.screenshot({path:testInfo.outputPath('food06-m12-3-composta.png')});
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true}).click();
 await expect.poll(()=>a.aplicacoes.length).toBe(1);
 expect(Object.keys(a.aplicacoes[0]).sort()).toEqual(['ativacaoRevisaoEsperada','fingerprintEsperado','operacoes','rascunhoIdEsperado','rascunhoRevisaoEsperada']);
 expect(a.aplicacoes[0]).toMatchObject({rascunhoIdEsperado:'draft-sintetico',rascunhoRevisaoEsperada:1,fingerprintEsperado:'c'.repeat(64)});
 expect(a.aplicacoes[0].operacoes).toEqual(cenarios[0].alternativas[0].operacoes);
 await expect(page.getByText('(2 alterações gravadas juntas)',{exact:false})).toBeVisible();
 expect(c.confirmacoes).toHaveLength(0);expect(c.saves).toHaveLength(0);
 const persistente=await page.evaluate(async()=>JSON.stringify({l:{...localStorage},s:{...sessionStorage},b:(await indexedDB.databases?.()??[]).map(b=>b.name),c:await caches.keys()}));
 expect(persistente).not.toMatch(/cenario|Receita sintética/i);
});

test('M12-3 falha ao aplicar a composta não grava, mantém a alternativa e não ecoa o backend',async({page})=>{
 const c=await prepararReceitaPrevia(page);
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),r=>r.fulfill({status:200,json:respostaCenarios(r.request().postDataJSON())}));
 const a=await rotaAplicar(page,c);a.falharAplicar(409);
 await montarComposta(page);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true}).click();
 await expect(p.getByRole('alert')).toContainText('Reconciliar');
 await expect(page.locator('body')).not.toContainText('CANARIO_PRIVADO');
 await expect(p).toContainText('Combinação de 2 alterações');
 expect(a.aplicacoes).toHaveLength(1);expect(c.detalhe.draft.rascunhoRevisao).toBe(1);expect(c.confirmacoes).toHaveLength(0);
});

test('M12-3 com o painel cheio ainda junta a uma alternativa e recusa o mesmo alimento duas vezes',async({page})=>{
 await preparar(page);
 for(const g of [110,120,130])await adicionar(page,g);
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await expect(modal.getByRole('button',{name:'Adicionar como cenário',exact:true})).toBeDisabled();
 await expect(modal).toContainText('junte esta alteração a um cenário existente');
 await expect(modal.getByRole('list',{name:'Conteúdo dos cenários',exact:true})).toContainText('Cenário 2: Almoço sintético: Alimento sintético 100 g → 120 g');
 await modal.getByLabel('Peso proposto (g)',{exact:true}).fill('140');await modal.getByLabel('Quantidade proposta',{exact:true}).fill('1,4');
 await modal.getByRole('button',{name:'Adicionar ao Cenário 2',exact:true}).click();
 await expect(modal.getByRole('alert')).toContainText('já altera o mesmo alimento');
 await modal.getByRole('button',{name:'Cancelar',exact:true}).click();
 await expect(painel(page)).not.toContainText('Combinação de');
});

test('M12-3 resultado que chega depois de adicionar uma alteração é descartado (R4 P2-1)',async({page})=>{
 await prepararReceitaPrevia(page);let liberar;const segurado=new Promise(r=>{liberar=r;});const cenarios=[];
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),async r=>{const p=r.request().postDataJSON();cenarios.push(p);await segurado;return r.fulfill({status:200,json:respostaCenarios(p)});});
 const modal=await abrirReceita(page);
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect.poll(()=>cenarios.length).toBe(1);
 const expandir=page.getByRole('button',{name:/Expandir refeição/}).first();
 if(await expandir.isVisible())await expandir.click();
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const dialogo=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await dialogo.getByLabel('Peso proposto (g)',{exact:true}).fill('150');await dialogo.getByLabel('Quantidade proposta',{exact:true}).fill('1,5');
 await dialogo.getByRole('button',{name:'Adicionar ao Cenário 1',exact:true}).click();
 await expect(dialogo.getByRole('status').filter({hasText:'Alteração adicionada'})).toBeVisible();
 await dialogo.getByRole('button',{name:'Cancelar',exact:true}).click();
 liberar();
 await expect(p).toContainText('Combinação de 2 alterações');
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true})).toBeDisabled();
});

// NUX-B-04: desfazer um engano sem refazer o cenário inteiro.
async function rotaComparar(page){
 const cenarios=[];await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),r=>{const p=r.request().postDataJSON();cenarios.push(p);return r.fulfill({status:200,json:respostaCenarios(p)});});
 return cenarios;
}
test('NUX-B-04 remove uma alteração do cenário, mantém as outras em ordem e exige novo cálculo',async({page},testInfo)=>{
 const c=await prepararReceitaPrevia(page);const cenarios=await rotaComparar(page);
 await montarComposta(page);
 const modal=await abrirReceita(page,'2');
 await modal.getByRole('button',{name:'Adicionar ao Cenário 1',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:'Alteração adicionada ao Cenário 1'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (3 alterações)',exact:true})).toBeEnabled();
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await p.getByRole('button',{name:'Remover alteração 2 do Cenário 1: Almoço sintético: Alimento sintético 100 g → 150 g',exact:true}).press('Enter');
 const aviso=p.getByRole('status').filter({hasText:'Alteração 2 removida do Cenário 1'});
 await expect(aviso).toBeFocused();await p.screenshot({path:testInfo.outputPath('nux-b-04-removida.png')});await expect(aviso).toContainText('Recalcule antes de aplicar');
 await expect(p.getByRole('list',{name:'Alterações do Cenário 1',exact:true}).getByRole('listitem')).toContainText(['+ Receita sintética M04, 1,5 porções','+ Receita sintética M04, 2 porções']);
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true})).toBeDisabled();
 await expect(p.getByRole('row',{name:/^Energia/})).toHaveCount(0);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect.poll(()=>cenarios.length).toBe(2);
 expect(cenarios[1].alternativas[0].operacoes.map(o=>o.porcoesDesejadas)).toEqual([1.5,2]);
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true})).toBeEnabled();
 await expect(aviso).toHaveCount(0);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('NUX-B-04 com uma alteração restante o cenário volta ao caminho simples e aplica só ela',async({page})=>{
 const c=await prepararReceitaPrevia(page);await rotaComparar(page);const a=await rotaAplicar(page,c);
 await montarComposta(page);
 const p=painel(page);
 await p.getByRole('button',{name:/^Remover alteração 1 do Cenário 1: .*Receita sintética/}).click();
 await expect(p).not.toContainText('Combinação de');
 await expect(p.getByRole('list',{name:'Cenários montados',exact:true})).toContainText('Cenário 1 · Almoço sintético: Alimento sintético 100 g → 150 g');
 await expect(p.getByRole('status').filter({hasText:'Alteração 1 removida do Cenário 1: Almoço sintético: + Receita sintética M04'})).toBeFocused();
 await expect(p.getByRole('button',{name:/^Remover alteração/})).toHaveCount(0);
 await maisAcoes(p);await expect(p.getByRole('button',{name:'Remover Cenário 1',exact:true})).toBeVisible();
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p).not.toContainText('Receita sintética');
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true}).click();
 await expect.poll(()=>c.confirmacoes.length).toBe(1);
 expect(c.confirmacoes[0].operacao).toMatchObject({tipo:'definir_porcao_manual',porcaoGramas:150});
 expect(a.aplicacoes).toHaveLength(0);
 await expect(page.getByText('Cenário 1 aplicado ao rascunho.',{exact:false})).toBeVisible();
});

test('NUX-B-04 resultado que chega depois da remoção é descartado',async({page})=>{
 await prepararReceitaPrevia(page);let liberar;const segurado=new Promise(r=>{liberar=r;});let pedidos=0;
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),async r=>{pedidos++;const p=r.request().postDataJSON();await segurado;return r.fulfill({status:200,json:respostaCenarios(p)});});
 await montarComposta(page);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect.poll(()=>pedidos).toBe(1);
 await p.getByRole('button',{name:/^Remover alteração 1 do Cenário 1/}).click();
 liberar();
 await expect(p.getByRole('button',{name:'Comparar cenários',exact:true})).toBeEnabled();
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
});

test('NUX-B-04 enquanto o cenário é aplicado não dá para remover uma alteração dele',async({page})=>{
 const c=await prepararReceitaPrevia(page);await rotaComparar(page);let liberar;const segurado=new Promise(r=>{liberar=r;});
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios/aplicar'),async r=>{await segurado;c.detalhe.draft.rascunhoRevisao++;return r.fulfill({status:200,json:c.detalhe.draft});});
 await montarComposta(page);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true}).click();
 await expect(p.getByRole('button',{name:/^Remover alteração 1 do Cenário 1/})).toBeDisabled();
 liberar();
 await expect(page.getByText('Cenário 1 aplicado ao rascunho (2 alterações gravadas juntas)',{exact:false})).toBeVisible();
});

test('NUX-B-02 painel e diálogos usam só o nome "cenário"; "alternativa" fica para trocas de alimento',async({page})=>{
 await preparar(page);for(const g of [110,120,130])await adicionar(page,g);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('row',{name:/^Energia/})).toBeVisible();
 await expect(p).not.toContainText(/alternativa/i);
 expect(await p.locator('[aria-label*="lternativa"]').count()).toBe(0);
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await expect(modal.getByRole('button',{name:'Adicionar ao Cenário 2',exact:true})).toBeVisible();
 await expect(modal).not.toContainText(/alternativa/i);
});

// L4 (reauditoria FOOD06 2026-12-06): trocar de plano com a comparação em voo. A resposta que chega depois
// pertence ao plano anterior e nunca aparece no painel do plano aberto agora.
test('M12-2 resultado da comparação que chega depois de trocar de plano não aparece no outro plano (L4)',async({page})=>{
 const c=await prepararPrevia(page);let liberar;const segurado=new Promise(r=>{liberar=r;});const cenarios=[];
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),async r=>{
  const p=r.request().postDataJSON();cenarios.push(p);
  if(cenarios.length===1){await segurado;return r.fulfill({status:200,json:respostaCenarios(p)}).catch(()=>undefined);}
  return r.fulfill({status:200,json:respostaCenarios(p)});
 });
 const planoB=structuredClone(c.detalhe);
 Object.assign(planoB,{id:planoIds[1],titulo:'Plano B sintético'});planoB.draft.id='draft-sintetico-b';
 await page.route(u=>u.pathname===`/api/pacientes/${pacienteId}/planos-alimentares/${planoIds[1]}`,r=>r.fulfill({status:200,json:planoB}));
 await adicionar(page,150);
 await painel(page).getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect.poll(()=>cenarios.length).toBe(1);
 expect(cenarios[0].rascunhoIdEsperado).toBe('draft-sintetico');
 await page.getByRole('list',{name:'Planos alimentares',exact:true}).getByRole('button',{name:/Plano B sintético/}).click();
 // L3: trocar de plano com cenários pede confirmação; aqui a nutricionista descarta.
 await page.getByRole('alertdialog',{name:'Trocar de plano',exact:true}).getByRole('button',{name:'Descartar cenários e trocar',exact:true}).click();
 await expect(page.getByRole('list',{name:'Planos alimentares',exact:true}).getByRole('button',{name:/Plano B sintético/})).toHaveAttribute('aria-current','true');
 // No plano B a nutricionista monta outro cenário, ainda sem calcular.
 const expandir=page.getByRole('button',{name:/Expandir refeição/}).first();
 if(await expandir.isVisible())await expandir.click();
 await adicionar(page,200);
 const p=painel(page);
 await expect(p).toContainText('Alimento sintético 100 g → 200 g');
 await expect(p).not.toContainText('100 g → 150 g');
 liberar();
 // Dá tempo à resposta atrasada de chegar e ser processada.
 await page.waitForTimeout(500);
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('row',{name:/^Energia/})).toHaveCount(0);
 await expect(p).not.toContainText('150');
 await expect(p.getByRole('button',{name:/^Aplicar /})).toBeDisabled();
 expect(cenarios).toHaveLength(1);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

// L3 (opção B): cenários não aplicados contam como trabalho pendente na saída.
const listaPlanos=page=>page.getByRole('list',{name:'Planos alimentares',exact:true});
async function rotaPlanoB(page,c){
 const planoB=structuredClone(c.detalhe);
 Object.assign(planoB,{id:planoIds[1],titulo:'Plano B sintético'});planoB.draft.id='draft-sintetico-b';
 const pedidosB=[];
 await page.route(u=>u.pathname===`/api/pacientes/${pacienteId}/planos-alimentares/${planoIds[1]}`,r=>{pedidosB.push(r.request().url());return r.fulfill({status:200,json:planoB});});
 return pedidosB;
}

test('L3 sair do paciente só com cenários pede confirmação; continuar e Esc mantêm tudo',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const abaPlano=page.getByRole('tab',{name:/^Plano alimentar/});
 const voltar=page.getByRole('link',{name:'Voltar',exact:true});
 await voltar.click();
 const dialogo=page.getByRole('alertdialog',{name:'Descartar cenários',exact:true});
 await expect(dialogo).toBeVisible();
 await expect(dialogo).toContainText('Ao sair, 1 cenário não aplicado será descartado. O rascunho salvo não muda.');
 await expect(dialogo.getByRole('button',{name:'Salvar rascunho e sair',exact:true})).toHaveCount(0);
 await expect(dialogo.getByRole('button',{name:'Continuar comparando',exact:true})).toBeFocused(); // foco inicial na saída segura da confirmação
 await dialogo.getByRole('button',{name:'Continuar comparando',exact:true}).click();
 await expect(dialogo).toHaveCount(0);
 await expect(page).toHaveURL(new RegExp(`/pacientes/${pacienteId}`));
 await expect(abaPlano).toHaveAttribute('aria-selected','true');
 await expect(painel(page)).toContainText('100 g → 150 g');
 // Esc equivale a continuar comparando.
 await voltar.click();
 await expect(dialogo).toBeVisible();
 await page.keyboard.press('Escape');
 await expect(dialogo).toHaveCount(0);
 await expect(painel(page)).toContainText('100 g → 150 g');
 await voltar.click();
 await dialogo.getByRole('button',{name:'Descartar cenários e sair',exact:true}).click();
 await expect(page).toHaveURL(/\/pacientes$/);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('L3 com dois cenários o texto usa o plural',async({page})=>{
 await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 await page.getByRole('link',{name:'Voltar',exact:true}).click();
 await expect(page.getByRole('alertdialog',{name:'Descartar cenários',exact:true})).toContainText('Ao sair, 2 cenários não aplicados serão descartados. O rascunho salvo não muda.');
});

const expandirRefeicao=async page=>{const e=page.getByRole('button',{name:/Expandir refeição/}).first();if(await e.isVisible())await e.click();};

test('NUX-01 trocar de aba só com cenários não pergunta e mantém o plano e as alterações, sem o resultado antigo',async({page})=>{
 const c=await preparar(page);
 const pedidosB=await rotaPlanoB(page,c);
 const botaoB=listaPlanos(page).getByRole('button',{name:/Plano B sintético/});
 await botaoB.click();
 await expect(botaoB).toHaveAttribute('aria-current','true');
 await expandirRefeicao(page);
 await adicionar(page,150);
 const p=painel(page);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 await expect(page.locator('[role$="dialog"]')).toHaveCount(0);
 await expect(page.getByRole('tab',{name:'Condutas terapêuticas',exact:true})).toHaveAttribute('aria-selected','true');
 await page.getByRole('tab',{name:/^Plano alimentar/}).click();
 await expect(botaoB).toHaveAttribute('aria-current','true');
 expect(pedidosB.length).toBeGreaterThan(1);
 await expandirRefeicao(page);
 await expect(p).toContainText('Alimento sintético 100 g → 150 g');
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('row',{name:/^Energia/})).toHaveCount(0);
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
 expect(c.cenarios).toHaveLength(1);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('NUX-01 em outra aba os cenários guardados ainda protegem o fechamento da página',async({page})=>{
 await preparar(page);
 await adicionar(page,150);
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 await expect(page.getByRole('tab',{name:'Condutas terapêuticas',exact:true})).toHaveAttribute('aria-selected','true');
 const dialogos=[];
 page.on('dialog',d=>{dialogos.push(d.type());void d.dismiss();});
 await page.close({runBeforeUnload:true});
 await expect.poll(()=>dialogos).toEqual(['beforeunload']);
});

test('NUX-01 sair sem salvar o rascunho editado descarta também os cenários',async({page})=>{
 await preparar(page);
 await adicionar(page,150);
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 const dialogo=page.getByRole('alertdialog',{name:'Sair sem salvar',exact:true});
 await expect(dialogo).toContainText('Sair sem salvar descarta as alterações desta tela e 1 cenário não aplicado.');
 await dialogo.getByRole('button',{name:'Sair sem salvar',exact:true}).click();
 await expect(page.getByRole('tab',{name:'Condutas terapêuticas',exact:true})).toHaveAttribute('aria-selected','true');
 await page.getByRole('tab',{name:/^Plano alimentar/}).click();
 await expect(listaPlanos(page)).toBeVisible();
 await expandirRefeicao(page);
 await expect(page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true})).toBeVisible();
 await expect(page.locator('body')).not.toContainText('100 g → 150 g');
});

test('L3 rascunho não salvo com cenários avisa que sair sem salvar também descarta os cenários',async({page})=>{
 await preparar(page);
 await adicionar(page,150);
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 const dialogo=page.getByRole('alertdialog',{name:'Sair sem salvar',exact:true});
 await expect(dialogo).toContainText('Sair sem salvar descarta as alterações desta tela e 1 cenário não aplicado.');
 await expect(dialogo.getByRole('button',{name:'Salvar rascunho e sair',exact:true})).toBeVisible();
 await expect(dialogo.getByRole('button',{name:'Continuar editando',exact:true})).toBeFocused(); // foco inicial na saída segura da confirmação
});

test('L3 trocar de plano com cenários pede confirmação antes de carregar o outro plano',async({page})=>{
 const c=await preparar(page);
 const pedidosB=await rotaPlanoB(page,c);
 await adicionar(page,150);
 const botaoB=listaPlanos(page).getByRole('button',{name:/Plano B sintético/});
 await botaoB.click();
 const dialogo=page.getByRole('alertdialog',{name:'Trocar de plano',exact:true});
 await expect(dialogo).toContainText('O cenário deste rascunho será descartado. O rascunho salvo não muda.');
 await expect(dialogo.getByRole('button',{name:'Continuar comparando',exact:true})).toBeFocused(); // foco inicial na saída segura da confirmação
 await dialogo.getByRole('button',{name:'Continuar comparando',exact:true}).click();
 await expect(dialogo).toHaveCount(0);
 await expect(botaoB).toBeFocused();
 expect(pedidosB).toHaveLength(0);
 await expect(botaoB).not.toHaveAttribute('aria-current','true');
 await expect(painel(page)).toContainText('100 g → 150 g');
 await botaoB.click();
 await dialogo.getByRole('button',{name:'Descartar cenários e trocar',exact:true}).click();
 await expect(botaoB).toHaveAttribute('aria-current','true');
 expect(pedidosB.length).toBeGreaterThan(0);
 await expect(page.locator('body')).not.toContainText('100 g → 150 g');
});

test('L3 fechar a página com cenários pede confirmação do navegador; sem cenários não pede',async({page})=>{
 await preparar(page);
 await adicionar(page,150);
 const dialogos=[];
 page.on('dialog',d=>{dialogos.push(d.type());void d.dismiss();});
 await page.close({runBeforeUnload:true});
 await expect.poll(()=>dialogos).toEqual(['beforeunload']);
});

test('L3 depois de remover o último cenário fechar a página não pede confirmação',async({page})=>{
 await preparar(page);
 await adicionar(page,150);
 await maisAcoes(painel(page));await painel(page).getByRole('button',{name:'Remover Cenário 1',exact:true}).click();
 await expect(page.locator('body')).not.toContainText('100 g → 150 g');
 const dialogos=[];
 page.on('dialog',d=>{dialogos.push(d.type());void d.dismiss();});
 const fechada=page.waitForEvent('close');
 await page.close({runBeforeUnload:true});
 await fechada;
 expect(dialogos).toEqual([]);
});

test('NUX-01 salvar o rascunho e trocar de aba mantém os cenários, sem o resultado antigo',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 const dialogo=page.getByRole('alertdialog',{name:'Sair sem salvar',exact:true});
 await dialogo.getByRole('button',{name:'Salvar rascunho e sair',exact:true}).click();
 await expect(page.getByRole('tab',{name:'Condutas terapêuticas',exact:true})).toHaveAttribute('aria-selected','true');
 expect(c.saves.length).toBeGreaterThan(0);
 await page.getByRole('tab',{name:/^Plano alimentar/}).click();
 await expandirRefeicao(page);
 const p=painel(page);
 await expect(p).toContainText('Alimento sintético 100 g → 150 g');
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeDisabled();
});

/* FOOD06 L5b: referências DRI opt-in nos cenários. Dados e valores de referência sintéticos. */
async function responderReferencias(p,{dia}){
 const bloco=p.getByRole('region',{name:'Comparação com referências DRI',exact:true});
 await bloco.getByRole('button',{name:'Comparar com referências',exact:true}).click();
 await bloco.getByLabel(/^Gestação/).selectOption('nao');
 await bloco.getByLabel(/^Lactação/).selectOption('nao');
 await bloco.getByLabel(/^População de referência/).selectOption('feminina');
 await bloco.getByRole('checkbox',{name:/Conferi a população/}).check();
 await bloco.getByLabel(/^Aplicabilidade/).selectOption('confirmada');
 const diaCompleto=bloco.getByRole('checkbox',{name:'Todas as refeições ativas deste rascunho formam um dia planejado',exact:true});
 await expect(diaCompleto).not.toBeChecked();
 if(dia)await diaCompleto.check();
 return bloco;
}

test('L5b rascunho com duas opções de café: sem confirmar o dia, nenhum percentual aparece e nada é pedido',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const bloco=await responderReferencias(p,{dia:false});
 await expect(bloco).toContainText('duas opções de café da manhã');
 await expect(bloco.getByRole('button',{name:'Aplicar comparação',exact:true})).toBeDisabled();
 await expect(p).toContainText('Percentuais de RDA/AI e posição no UL não exibidos: falta responder: dia completo.');
 await p.getByText('Micronutrientes',{exact:false}).first().click();
 await expect(p.getByRole('row',{name:/^Ferro/})).not.toContainText('% da RDA');
 await expect(p.locator('[data-referencia-cenario]')).toHaveCount(0);
 expect(c.cenarios.every(x=>!('incluirReferencias' in x)&&!('confirmacoes' in x))).toBe(true);
});

test('L5b com o dia confirmado mostra % e UL por coluna, com o UL do rascunho salvo só quando muda',async({page},testInfo)=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const bloco=await responderReferencias(p,{dia:true});
 await bloco.getByRole('button',{name:'Aplicar comparação',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(2);
 const pedido=c.cenarios[1];
 expect(pedido.incluirReferencias).toBe(true);
 expect(pedido.confirmacoes).toEqual({populacaoReferencia:'feminina',populacaoConfirmada:true,gestacao:'nao',lactacao:'nao',aplicabilidade:'confirmada',mesmoDiaPlanejado:true,tabagismo:'nao_informado'});
 await p.getByText('Micronutrientes',{exact:false}).first().click();
 const ferro=p.getByRole('row',{name:/^Ferro/});
 await expect(ferro).toContainText('25% da RDA');
 await expect(ferro).toContainText('UL: abaixo');
 await expect(ferro).toContainText('38% da RDA');
 await expect(ferro).toContainText('UL: acima (no rascunho salvo: abaixo)');
 await expect(ferro.locator('[data-acima-do-ul]')).toHaveCount(1);
 await expect(p.getByRole('group',{name:'Total planejado acima do limite superior (UL)',exact:true})).toContainText('Ferro');
 await expect(p.getByRole('group',{name:'Total planejado acima do limite superior (UL)',exact:true})).not.toContainText('Rascunho salvo');
 await expect(p.getByRole('row',{name:/^Cálcio/})).not.toContainText('não disponível');
 await expect(p).toContainText('Faltam dados de alguns alimentos do plano em 21.');
 await expect(p).toContainText('Comparado em 1 de');
 await p.screenshot({path:testInfo.outputPath('food06-l5-cenarios-referencias.png')});
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 const armazenado=await page.evaluate(()=>JSON.stringify({...localStorage})+JSON.stringify({...sessionStorage}));
 expect(armazenado).not.toMatch(/feminina|populacao|RDA/i);
 expect(JSON.stringify(await page.evaluate(async()=>({bancos:(await indexedDB.databases?.()??[]).map(b=>b.name),caches:await caches.keys()})))).not.toMatch(/referencia|cenario/i);
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
 // NUX-03: mudar uma resposta esconde %/UL até aplicar e recalcular de novo.
 await bloco.getByRole('button',{name:'Alterar respostas',exact:true}).click();
 await bloco.getByLabel(/^Tabagismo/).selectOption('nao');
 await expect(ferro).not.toContainText('% da RDA');
 await expect(p).toContainText('Percentuais de RDA/AI e posição no UL não exibidos: aplique a comparação.');
 await bloco.getByRole('button',{name:'Aplicar comparação',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(3);
 expect(c.cenarios[2].confirmacoes.tabagismo).toBe('nao');
 await expect(ferro).toContainText('25% da RDA');
});

test('L5b desativar a comparação esconde os percentuais e o próximo cálculo não pede referências',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const bloco=await responderReferencias(p,{dia:true});
 await bloco.getByRole('button',{name:'Aplicar comparação',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(2);
 await bloco.getByRole('button',{name:'Desativar comparação',exact:true}).click();
 await expect(p.locator('[data-referencia-cenario]')).toHaveCount(0);
 await p.getByRole('button',{name:'Recalcular todos',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(3);
 expect('incluirReferencias' in c.cenarios[2]).toBe(false);
});

// NUX-04 da L3: dar nome, desfazer a remoção de uma alteração e contar os cenários na aba.
const nomear=async(p,cenario,nome)=>{
 await maisAcoes(p);await p.getByRole('button',{name:`Dar nome ao ${cenario}`,exact:true}).click();
 const campo=p.getByLabel(`Nome do ${cenario}`,{exact:true});await expect(campo).toBeFocused();await campo.fill(nome);return campo;
};
test('CEN-C nome do cenário aparece na lista, na tabela e nos diálogos, e nunca é enviado',async({page},testInfo)=>{
 const c=await prepararReceitaPrevia(page);const cenarios=await rotaComparar(page);const a=await rotaAplicar(page,c);
 await montarComposta(page);
 const p=painel(page);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('row',{name:/^Energia/})).toBeVisible();
 const campo=await nomear(p,'Cenário 1','  Mais   proteína ');
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await p.screenshot({path:testInfo.outputPath('cen-c-nomeando.png')});
 await campo.press('Enter');
 await expect(campo).toHaveCount(0);
 await expect(p.getByRole('button',{name:'Renomear Cenário 1',exact:true})).toBeFocused();
 await expect(p.getByRole('list',{name:'Cenários montados',exact:true})).toContainText('Cenário 1 (Mais proteína) · Combinação de 2 alterações');
 // Dar nome não muda o que foi calculado.
 await expect(p.getByRole('columnheader',{name:/^Cenário 1 \(Mais proteína\)/}).first()).toBeVisible();
 await expect(p.getByText('Calculado com o rascunho salvo atual.',{exact:true})).toBeVisible();
 await p.screenshot({path:testInfo.outputPath('cen-c-nomeado.png')});
 const modal=await abrirReceita(page,'2');
 await expect(modal.getByRole('list',{name:'Conteúdo dos cenários',exact:true})).toContainText('Cenário 1 (Mais proteína): ');
 await modal.getByRole('button',{name:'Adicionar ao Cenário 1',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:'Alteração adicionada ao Cenário 1'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 await expect(p).toContainText('Cenário 1 (Mais proteína) · Combinação de 3 alterações');
 await p.getByRole('button',{name:/^Remover alteração 3 do Cenário 1/}).click();
 await expect(p).toContainText('Cenário 1 (Mais proteína) · Combinação de 2 alterações');
 // O nome acompanha os cenários ao trocar de aba do mesmo paciente.
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 await page.getByRole('tab',{name:/^Plano alimentar/}).click();
 await expect(p).toContainText('Cenário 1 (Mais proteína) · Combinação de 2 alterações');
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true}).click();
 await expect(page.getByText('Cenário 1 (Mais proteína) aplicado ao rascunho (2 alterações gravadas juntas)',{exact:false})).toBeVisible();
 expect(cenarios.length).toBeGreaterThan(1);expect(a.aplicacoes).toHaveLength(1);
 expect(JSON.stringify([cenarios,a.aplicacoes,c.saves])).not.toMatch(/prote[ií]na/i);
 expect(await page.evaluate(()=>JSON.stringify({...localStorage})+JSON.stringify({...sessionStorage})+location.href)).not.toMatch(/prote/i);
});

test('CEN-C nome repetido é recusado; Esc cancela, vazio tira o nome e Enter não salva o rascunho',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);
 await (await nomear(p,'Cenário 1','Jantar leve')).press('Enter');
 const campo=await nomear(p,'Cenário 2','jantar LEVE');
 await p.getByRole('button',{name:'Salvar nome',exact:true}).click();
 await expect(p.getByRole('alert')).toHaveText('O Cenário 1 já tem esse nome. Escolha outro.');
 await expect(campo).toBeFocused();await expect(campo).toHaveAttribute('aria-invalid','true');
 await campo.press('Escape');await expect(campo).toHaveCount(0);
 await expect(p.getByRole('button',{name:'Dar nome ao Cenário 2',exact:true})).toBeFocused();
 await maisAcoes(p);await p.getByRole('button',{name:'Renomear Cenário 1',exact:true}).click();
 const campo1=p.getByLabel('Nome do Cenário 1',{exact:true});await expect(campo1).toHaveValue('Jantar leve');
 await campo1.fill('   ');await campo1.press('Enter');
 await expect(p.getByRole('button',{name:'Dar nome ao Cenário 1',exact:true})).toBeFocused();
 await expect(p).not.toContainText('Jantar leve');
 // O rascunho continua salvo: dar nome não edita o plano.
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('CEN-C desfazer devolve a alteração na mesma posição, com o cálculo que ainda vale',async({page},testInfo)=>{
 const c=await prepararReceitaPrevia(page);const cenarios=await rotaComparar(page);
 await montarComposta(page);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const aplicar=p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho (2 alterações)',exact:true});
 await expect(aplicar).toBeEnabled();
 await p.getByRole('button',{name:/^Remover alteração 1 do Cenário 1/}).click();
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await (await nomear(p,'Cenário 1','Com receita')).press('Enter');
 const desfazer=p.getByRole('button',{name:'Desfazer a remoção da alteração 1 do Cenário 1',exact:true});
 await expect(desfazer).toBeVisible();await p.screenshot({path:testInfo.outputPath('cen-c-desfazer.png')});
 await desfazer.press('Enter');
 await expect(p.getByRole('status').filter({hasText:'Alteração 1 de volta ao Cenário 1: Almoço sintético: + Receita sintética M04'})).toBeFocused();
 await expect(desfazer).toHaveCount(0);
 await expect(p).toContainText('Cenário 1 (Com receita) · Combinação de 2 alterações');
 await expect(p.getByRole('list',{name:'Alterações do Cenário 1',exact:true}).getByRole('listitem')).toContainText(['+ Receita sintética M04','Alimento sintético 100 g → 150 g']);
 await expect(p.getByText('Calculado com o rascunho salvo atual.',{exact:true})).toBeVisible();
 await expect(aplicar).toBeEnabled();
 expect(cenarios).toHaveLength(1);expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('CEN-C desfazer some quando o cenário muda de novo ou é recalculado',async({page})=>{
 await prepararReceitaPrevia(page);await rotaComparar(page);
 await montarComposta(page);
 const p=painel(page),desfazer=p.getByRole('button',{name:/^Desfazer a remoção/});
 await p.getByRole('button',{name:/^Remover alteração 1 do Cenário 1/}).click();
 await expect(desfazer).toBeVisible();
 const modal=await abrirReceita(page,'2');
 await modal.getByRole('button',{name:'Adicionar ao Cenário 1',exact:true}).click();
 await expect(modal.getByRole('status').filter({hasText:'Alteração adicionada ao Cenário 1'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(modal).toHaveCount(0);
 await expect(p).toContainText('Combinação de 2 alterações');
 await expect(desfazer).toHaveCount(0);
 await p.getByRole('button',{name:/^Remover alteração 2 do Cenário 1/}).click();
 await expect(desfazer).toBeVisible();
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeEnabled();
 await expect(desfazer).toHaveCount(0);
});

test('CEN-C a aba do plano mostra quantos cenários existem, também vista de outra aba',async({page})=>{
 await preparar(page);
 const aba=page.getByRole('tab',{name:/^Plano alimentar/});
 await expect(aba).toHaveText('Plano alimentar');
 await adicionar(page,150);await expect(aba).toHaveText('Plano alimentar · 1 cenário');
 await adicionar(page,200);await expect(aba).toHaveText('Plano alimentar · 2 cenários');
 await page.getByRole('tab',{name:'Condutas terapêuticas',exact:true}).click();
 await expect(aba).toHaveText('Plano alimentar · 2 cenários');
 await aba.click();
 const p=painel(page);
 await maisAcoes(p);await p.getByRole('button',{name:'Remover Cenário 1',exact:true}).click();
 await maisAcoes(p);await p.getByRole('button',{name:'Remover Cenário 2',exact:true}).click();
 await expect(aba).toHaveText('Plano alimentar');
});

test('CEN-D duplicar cria outro cenário igual, que muda sem mexer no original, e para no limite de três',async({page},testInfo)=>{
 const c=await prepararReceitaPrevia(page);const cenarios=await rotaComparar(page);
 await montarComposta(page);
 const p=painel(page),montados=p.getByRole('list',{name:'Cenários montados',exact:true});
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByText('Calculado com o rascunho salvo atual.',{exact:true})).toBeVisible();
 await maisAcoes(p);await p.getByRole('button',{name:'Duplicar Cenário 1',exact:true}).click();
 const aviso=p.getByRole('status').filter({hasText:'Cenário 2 criado com as mesmas alterações do Cenário 1.'});
 await expect(aviso).toBeFocused();await expect(aviso).toContainText('use “Adicionar ao Cenário 2”');
 await expect(montados).toContainText('Cenário 2 · Combinação de 2 alterações');
 await expect(p.getByText('Ainda não calculado.',{exact:true})).toBeVisible();
 await expect(p.getByText('Calculado com o rascunho salvo atual.',{exact:true})).toBeVisible();
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await p.screenshot({path:testInfo.outputPath('cen-d-duplicado.png')});
 await p.getByRole('button',{name:/^Remover alteração 2 do Cenário 2/}).click();
 await expect(montados).toContainText('Cenário 1 · Combinação de 2 alterações');
 await expect(montados).not.toContainText('Cenário 2 · Combinação');
 await p.getByRole('button',{name:'Recalcular todos',exact:true}).click();
 await expect.poll(()=>cenarios.at(-1).alternativas.map(a=>a.operacoes.length)).toEqual([2,1]);
 await maisAcoes(p);await p.getByRole('button',{name:'Duplicar Cenário 2',exact:true}).click();
 await expect(p.getByText('Limite de três cenários atingido. Para duplicar, remova um deles.',{exact:true})).toBeVisible();
 await maisAcoes(p);for(const n of [1,2,3])await expect(p.getByRole('button',{name:`Duplicar Cenário ${n}`,exact:true})).toBeDisabled();
 expect(c.saves).toHaveLength(0);expect(c.confirmacoes).toHaveLength(0);
});

test('CEN-D na tela estreita o que muda fica acima da tabela, e o cabeçalho tem só o nome do cenário',async({page},testInfo)=>{
 await preparar(page);await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const cabecalho=p.getByRole('columnheader',{name:/^Cenário 1/}).first(),detalhe=cabecalho.getByText('100 g → 150 g',{exact:false});
 const acima=p.locator('[data-alteracoes-exibidas]');
 if(!testInfo.project.name.includes('mobile')){await expect(detalhe).toBeVisible();await expect(acima).toBeHidden();return;}
 await expect(cabecalho).toBeVisible();await expect(detalhe).toBeHidden();
 await expect(acima).toHaveText('Cenário 1: Almoço sintético: Alimento sintético 100 g → 150 g');
 await p.getByLabel('Cenário exibido',{exact:true}).selectOption({label:'Cenário 2'});
 await expect(acima).toHaveText('Cenário 2: Almoço sintético: Alimento sintético 100 g → 200 g');
 await p.screenshot({path:testInfo.outputPath('cen-d-celular.png')});
});

test('CEN-D sair do paciente com rascunho alterado avisa que os cenários saem mesmo salvando',async({page})=>{
 await preparar(page);await adicionar(page,150);await adicionar(page,200);
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await page.getByRole('link',{name:'Voltar',exact:true}).click();
 await expect(page.getByRole('alertdialog',{name:'Sair sem salvar',exact:true})).toContainText('Ao sair, 2 cenários não aplicados serão descartados, mesmo que você salve.');
});

test('NUX-B-01 no celular só a ação principal e "Mais ações" aparecem; no computador, todas',async({page},testInfo)=>{
 await preparar(page);await adicionar(page,150);
 const p=painel(page),mais=p.getByRole('button',{name:'Mais ações do Cenário 1',exact:true}),remover=p.getByRole('button',{name:'Remover Cenário 1',exact:true});
 await expect(p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true})).toBeVisible();
 if(!testInfo.project.name.startsWith('mobile')){await expect(mais).toHaveCount(0);await expect(remover).toBeVisible();return;}
 await expect(remover).toHaveCount(0);await expect(mais).toHaveAttribute('aria-expanded','false');
 await p.screenshot({path:testInfo.outputPath('menu-fechado.png')});
 await mais.press('Enter');
 await expect(mais).toHaveAttribute('aria-expanded','true');await expect(mais).toBeFocused();
 for(const nome of ['Dar nome ao Cenário 1','Duplicar Cenário 1','Remover Cenário 1'])await expect(p.getByRole('button',{name:nome,exact:true})).toBeVisible();
 await p.screenshot({path:testInfo.outputPath('menu-aberto.png')});
 expect((await new AxeBuilder({page}).include('[aria-label="Comparar cenários"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
 await mais.click();await expect(remover).toHaveCount(0);
});

test('NUX-05 sem nascimento, o atalho abre o cadastro em outra aba e os cenários continuam',async({page})=>{
 const c=await preparar(page);
 await page.route(u=>u.pathname.endsWith('/rascunho/cenarios'),async r=>{
  const corpo=r.request().postDataJSON();c.cenarios.push(corpo);const resposta=respostaCenarios(corpo);
  if(corpo.incluirReferencias){
   const semContexto=n=>({codigo:n.codigo,referencia:{estado:'indisponivel',motivo:'contexto_nao_elegivel'},ul:{estado:'indisponivel',motivo:'contexto_nao_elegivel'}});
   const refs=referenciasSinteticas(resposta,corpo.confirmacoes);
   resposta.referencias={...refs,contextoElegivel:false,motivosContexto:['nascimento_nao_informado'],original:{nutrientes:refs.original.nutrientes.map(semContexto)},alternativas:refs.alternativas.map(a=>({...a,nutrientes:a.nutrientes.map(semContexto)}))};
  }
  return r.fulfill({status:200,json:resposta});
 });
 await adicionar(page,150);
 const p=painel(page);
 await responderReferencias(p,{dia:true});
 await p.getByRole('button',{name:'Aplicar comparação',exact:true}).click();
 await expect(p).toContainText('O nascimento do paciente não está cadastrado.');
 const cadastro=p.getByRole('link',{name:'Corrigir no cadastro (abre em outra aba)',exact:true});
 await expect(cadastro).toHaveAttribute('href',`/pacientes/${pacienteId}/editar`);await expect(cadastro).toHaveAttribute('target','_blank');
 const antes=c.cenarios.length;
 await p.getByRole('button',{name:'Já corrigi, conferir de novo',exact:true}).click();
 await expect.poll(()=>c.cenarios.length).toBe(antes+1);
 expect(c.cenarios.at(-1).incluirReferencias).toBe(true);
 await expect(p.getByRole('list',{name:'Cenários montados',exact:true})).toContainText('100 g → 150 g');
});

test('NUX-B-5 desfazer a aplicação devolve o rascunho e o cenário, e só grava no salvamento comum',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 2 ao rascunho',exact:true}).click();
 const desfazer=page.getByRole('button',{name:'Desfazer a aplicação do Cenário 2',exact:true});
 await expect(desfazer).toBeVisible();
 const peso=page.getByLabel(/Por[cç][aã]o \(g\)/).first();await expect(peso).toHaveValue('200');
 await desfazer.click();
 await expect(peso).toHaveValue('100');await expect(desfazer).toHaveCount(0);
 await expect(page.getByText('Aplicação do Cenário 2 desfeita na tela. Salve o rascunho para confirmar.')).toBeVisible();
 await expect(p).toContainText('100 g → 200 g');expect(c.saves).toHaveLength(0);
 await page.getByRole('button',{name:'Salvar rascunho',exact:true}).first().click();
 await expect.poll(()=>c.saves.length).toBe(1);
 expect(c.saves[0].documento.refeicoes[0].itens[0]).toMatchObject({porcaoGramas:100});
});

test('NUX-B-5 desfazer some quando o rascunho é editado depois da aplicação',async({page})=>{
 await preparar(page);await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true}).click();
 const desfazer=page.getByRole('button',{name:'Desfazer a aplicação do Cenário 1',exact:true});
 await expect(desfazer).toBeVisible();
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await expect(desfazer).toHaveCount(0);
});

test('NUX-B-5 com equivalência salva no alimento trocado, o desfazer não é oferecido',async({page})=>{
 const c=await preparar(page);
 const item=c.detalhe.draft.documentoEdicao.refeicoes[0].itens[0];
 item.substituicoes=[{chaveCliente:'alt-eq',descricao:'Alternativa sintética',quantidade:1,unidade:'porção',porcaoGramas:80,nutrientesPor100g:{energiaKcal:100,proteinasG:10,carboidratosG:20,gordurasG:2},liberadaParaPaciente:false,preferida:false,equivalencia:{aplicacaoId:'10000000-0000-4000-8000-0000000000e1'}}];
 await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/Expandir refeição/}).first().click();
 await adicionar(page,150);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await p.getByRole('button',{name:'Aplicar Cenário 1 ao rascunho',exact:true}).click();
 await expect(page.getByText(/^Cenário 1 aplicado ao rascunho/)).toBeVisible();
 await expect(page.getByRole('button',{name:/^Desfazer a aplicação/})).toHaveCount(0);
});

test('NUX-06 sessão encerrada avisa que os cenários se perdem ao recarregar e eles continuam depois de entrar em outra aba',async({page})=>{
 const c=await preparar(page);
 await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);c.falharCenarios(401);
 await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 const aviso=page.getByRole('alert').filter({hasText:'Os 2 cenários existem só nesta tela'});
 await expect(aviso).toContainText('se perdem se você recarregar a página');
 const entrar=aviso.getByRole('link',{name:'Entrar em outra aba',exact:true});
 await expect(entrar).toHaveAttribute('target','_blank');await expect(entrar).toHaveAttribute('href','/login');
 expect((await new AxeBuilder({page}).include('main').analyze()).violations).toEqual([]);
 c.falharCenarios(0);
 await page.getByRole('button',{name:'Reconciliar',exact:true}).click();
 await page.getByRole('alertdialog').or(page.getByRole('dialog')).getByRole('button',{name:/Recarregar|Reconciliar|Descartar/}).click();
 await expect(aviso).toHaveCount(0);
 await expect(p).toContainText('100 g → 150 g');await expect(p).toContainText('100 g → 200 g');
});

test('NUX-B-09 o diálogo leva ao painel de comparação',async({page})=>{
 await preparar(page);
 await page.getByRole('button',{name:'Simular alteração de Alimento sintético',exact:true}).click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await expect(modal.getByRole('button',{name:'Ver comparação',exact:true})).toHaveCount(0);
 await modal.getByLabel('Peso proposto (g)',{exact:true}).fill('150');
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await modal.getByRole('button',{name:'Ver comparação',exact:true}).click();
 await expect(modal).toHaveCount(0);
 await expect(painel(page)).toBeFocused();await expect(painel(page)).toBeInViewport();
});

test('NUX-07 com medida caseira o cenário mostra a medida e os gramas',async({page})=>{
 const c=await preparar(page);
 Object.assign(c.detalhe.draft.documentoEdicao.refeicoes[0].itens[0],{quantidade:2,unidade:'colher de sopa',porcaoGramas:100,alimentoComposicaoId:'10000000-0000-4000-8000-0000000000a1',medidaCaseira:{id:'10000000-0000-4000-8000-0000000000b1',revisao:1,aplicacaoId:'10000000-0000-4000-8000-0000000000c1'}});
 await page.reload({waitUntil:'domcontentloaded'});await page.getByRole('button',{name:/Expandir refeição/}).first().click();
 await page.getByRole('button',{name:/^Simular alteração de/}).first().click();
 const modal=page.getByRole('dialog',{name:'Simular alteração alimentar',exact:true});
 await modal.getByLabel('Peso proposto (g)',{exact:true}).fill('150');await modal.getByLabel('Quantidade proposta',{exact:true}).fill('3');
 await modal.getByRole('button',{name:'Adicionar como cenário',exact:true}).click();
 await modal.getByRole('button',{name:'Ver comparação',exact:true}).click();
 await expect(painel(page)).toContainText('2 colher de sopa (100 g) → 3 colher de sopa (150 g)');
});

test('NUX-B-6 no celular o resumo põe os cenários lado a lado; no computador a tabela basta',async({page},testInfo)=>{
 await preparar(page);await adicionar(page,150);await adicionar(page,200);
 const p=painel(page);await p.getByRole('button',{name:'Comparar cenários',exact:true}).click();
 await expect(p.getByRole('row',{name:/^Energia/})).toBeVisible();
 const resumo=p.getByRole('list',{name:'Resumo dos cenários',exact:true});
 if(!testInfo.project.name.includes('mobile'))return expect(resumo).toBeHidden();
 await expect(resumo.getByRole('listitem')).toHaveCount(2);
 await expect(resumo.getByRole('listitem').first()).toContainText('Energia: 150 kcal · +50 (+50%)');
 await expect(resumo.getByRole('listitem').last()).toContainText('Energia: 200 kcal · +100 (+100%)');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth)).toBe(true);
});

test('NUX-08 com alterações não salvas a lista explica por que os outros planos não abrem',async({page})=>{
 await preparar(page);
 const motivo=page.getByText('Para abrir outro plano, salve ou descarte antes as alterações deste rascunho.');
 await expect(motivo).toHaveCount(0);
 await page.getByLabel(/Por[cç][aã]o \(g\)/).first().fill('120');
 await expect(motivo).toBeVisible();
});
