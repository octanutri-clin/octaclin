import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {prepararReceitaPrevia,abrirReceita,receitaId} from './fixtures/food06-receita-previa.mjs';

// FOOD06 P4-2c (NUX-A4): a conferência da inserção mostra os ingredientes e as alternativas como texto, sem cruzar com as
// restrições do paciente. Dados sintéticos.
const alternativa=(descricao,liberadaParaPaciente)=>({descricao,quantidade:1,unidade:'porção',porcaoGramas:80,
 nutrientesPor100g:{energiaKcal:90,proteinasG:8,carboidratosG:15,gordurasG:2},liberadaParaPaciente,preferida:false});
const itens=[
 {descricao:'Ingrediente sintético A',quantidade:1.5,unidade:'porção',porcaoGramas:150,nutrientesPor100g:{energiaKcal:100,proteinasG:10,carboidratosG:20,gordurasG:2},
  substituicoes:[alternativa('Alternativa sintética liberada',true),alternativa('Alternativa sintética interna',false)]},
 {descricao:'Ingrediente sintético B',quantidade:2,unidade:'colher',porcaoGramas:20,nutrientesPor100g:{energiaKcal:50,proteinasG:1,carboidratosG:10,gordurasG:0},substituicoes:[]},
];

async function preparar(page){
 const c=await prepararReceitaPrevia(page);
 await page.route(u=>u.pathname.endsWith('/previa-porcionamento'),r=>r.fulfill({status:200,json:{receitaId,versao:3,estado:'calculavel',
  baseQuantidades:'receita_inteira',rendimentoOriginalPorcoes:3,porcoesDesejadas:1.5,fatorExato:{numerador:'1.5',denominador:'3'},fingerprint:'b'.repeat(64),
  itens,avisos:[],fontes:[],denominador:{porcoes:1.5,descricao:'Total para as porções solicitadas'},
  totais:{energiaKcal:{estado:'conhecido',unidade:'kcal',valor:160},proteinasG:{estado:'conhecido',unidade:'g',valor:15},
   carboidratosG:{estado:'conhecido',unidade:'g',valor:32},gordurasG:{estado:'conhecido',unidade:'g',valor:3}}}}));
 return c;
}

test('P4-2c lista ingredientes e alternativas como texto, sem afirmar comparação com restrições',async({page})=>{
 await preparar(page);
 const modal=await abrirReceita(page);
 const secao=modal.getByRole('region',{name:'Ingredientes ajustados',exact:true});
 await expect(secao).toBeVisible();
 await expect(secao).toContainText('O sistema não comparou estes ingredientes com as restrições do paciente. Confira antes de inserir.');
 const lista=secao.getByRole('list',{name:'Ingredientes ajustados',exact:true});
 await expect(lista.getByRole('listitem')).toHaveCount(2);
 const a=lista.getByRole('listitem').nth(0);
 await expect(a).toContainText('Ingrediente sintético A');
 await expect(a).toContainText('Alternativas: Alternativa sintética liberada, 1 porção · 80 g (liberada ao paciente); Alternativa sintética interna, 1 porção · 80 g.');
 const b=lista.getByRole('listitem').nth(1);
 await expect(b).toContainText('Ingrediente sintético B');
 await expect(b).not.toContainText('Alternativas');
 // Nenhum texto que sugira verificação de segurança.
 await expect(modal).not.toContainText(/seguro|compatível|liberado para o paciente|verificad/i);
 // ids únicos dentro do diálogo (título e lista não podem compartilhar id).
 const ids=await modal.evaluate(el=>[...el.querySelectorAll('[id]')].map(n=>n.id));
 expect(new Set(ids).size).toBe(ids.length);
 expect((await new AxeBuilder({page}).include('[role$="dialog"]').withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']).analyze()).violations).toEqual([]);
});

test('P4-2c ingrediente sem descrição usa o nome resolvido do catálogo',async({page})=>{
 await prepararReceitaPrevia(page);
 const id='20000000-0000-4000-8000-000000000001';
 await page.route(u=>u.pathname.endsWith('/previa-porcionamento'),r=>r.fulfill({status:200,json:{receitaId,versao:3,estado:'calculavel',
  baseQuantidades:'receita_inteira',rendimentoOriginalPorcoes:3,porcoesDesejadas:1.5,fatorExato:{numerador:'1.5',denominador:'3'},fingerprint:'b'.repeat(64),
  itens:[{alimentoComposicaoId:id,quantidade:1,unidade:'g',porcaoGramas:100,substituicoes:[]}],avisos:[],
  fontes:[{alimentoComposicaoId:id,descricao:'Alimento sintético do catálogo',preparacao:'cozido',fonte:{codigo:'SINT',versao:'1'}}],
  denominador:{porcoes:1.5,descricao:'Total para as porções solicitadas'},
  totais:{energiaKcal:{estado:'ausente',unidade:'kcal'},proteinasG:{estado:'ausente',unidade:'g'},carboidratosG:{estado:'ausente',unidade:'g'},gordurasG:{estado:'ausente',unidade:'g'}}}}));
 const modal=await abrirReceita(page);
 const item=modal.getByRole('list',{name:'Ingredientes ajustados',exact:true}).getByRole('listitem').first();
 await expect(item).toContainText('Alimento sintético do catálogo · cozido');
 await expect(item).not.toContainText('Ingrediente 1');
});
