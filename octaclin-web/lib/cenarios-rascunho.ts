import {lerAjudaDietetica,type AjudaDietetica} from './ajuda-dietetica';
import {ErroApiPlanoAlimentar} from './plano-alimentar-api';
import {lerLinhasComparacaoFactual,type LinhaPrevia,type PedidoOperacaoPrevia} from './previa-micronutrientes-plano';

/**
 * FOOD06 M12-2: comparação de até três alternativas do rascunho salvo, sem gravar.
 * O navegador envia só as operações da prévia M04; nomes, rótulos e o texto literal da
 * operação ficam na tela. Para aplicar, usa a confirmação M04 com o fingerprint devolvido.
 */
export const LIMITE_CENARIOS_RASCUNHO = 3;
export type OperacaoCenario = PedidoOperacaoPrevia['operacao'];
export interface BaseCenarios {rascunhoIdEsperado:string;rascunhoRevisaoEsperada:number;ativacaoRevisaoEsperada:number}
export type IncompatibilidadeCenario = 'escopo_diferente'|'cenario_sem_itens'|'cobertura_incompleta';
export interface AlternativaComparada {fingerprint:string;linhas:LinhaPrevia[];incompatibilidades:IncompatibilidadeCenario[]}
export interface CenariosComparados {alternativas:AlternativaComparada[];ajuda?:AjudaDietetica|null}

const INCOMPATIBILIDADES:readonly string[]=['escopo_diferente','cenario_sem_itens','cobertura_incompleta'];
function falhar():never {throw new Error('A comparação não pôde ser conferida. Recalcule os cenários.');}
function obj(v:unknown):Record<string,unknown> {if(!v||typeof v!=='object'||Array.isArray(v))return falhar();return v as Record<string,unknown>;}

/** Allowlist de exibição. Confere identidade e coerência; não calcula composição nem referências. */
export function lerCenariosRascunho(valor:unknown,base:BaseCenarios,quantidade:number):CenariosComparados {
 const r=obj(valor),ref=obj(r.referencias);
 if(r.schemaVersao!==1||r.motorVersao!=='food06-cenarios-api-v1'||r.natureza!=='simulacao_nao_gravada'||r.escopo!=='rascunho_refeicoes_ativas'||r.rascunhoId!==base.rascunhoIdEsperado||r.rascunhoRevisao!==base.rascunhoRevisaoEsperada||r.ativacaoRevisao!==base.ativacaoRevisaoEsperada||ref.estado!=='indisponivel'||ref.motivo!=='referencias_nao_habilitadas')return falhar();
 const original=obj(r.original);
 if(!Array.isArray(r.alternativas)||r.alternativas.length!==quantidade)return falhar();
 const alternativas=r.alternativas.map((v,i):AlternativaComparada=>{
  const a=obj(v);
  if(a.indice!==i||typeof a.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(a.fingerprint)||!Array.isArray(a.incompatibilidades)||a.incompatibilidades.some(x=>typeof x!=='string'||!INCOMPATIBILIDADES.includes(x)))return falhar();
  const linhas=lerLinhasComparacaoFactual({schemaVersao:1,motorVersao:'food06-previa-factual-v1',antes:{calculo:original.calculo,cobertura:original.cobertura},depois:{calculo:a.calculo,cobertura:a.cobertura},diferencas:a.diferencas});
  return {fingerprint:a.fingerprint,linhas,incompatibilidades:[...a.incompatibilidades] as IncompatibilidadeCenario[]};
 });
 return {alternativas,...(r.ajuda!==undefined?{ajuda:lerAjudaDietetica(r.ajuda)}:{})};
}

function corpoOperacao(o:OperacaoCenario){
 return o.tipo==='inserir_receita'
  ?{tipo:o.tipo,refeicaoChave:o.refeicaoChave,receitaId:o.receitaId,receitaVersaoEsperada:o.receitaVersaoEsperada,porcoesDesejadas:o.porcoesDesejadas}
  :{tipo:o.tipo,refeicaoChave:o.refeicaoChave,itemChave:o.itemChave,quantidade:o.quantidade,unidade:o.unidade,porcaoGramas:o.porcaoGramas,...(o.tipo==='substituir_catalogo'?{alimentoComposicaoId:o.alimentoComposicaoId}:{})};
}

export async function compararCenariosRascunhoPlano(pacienteId:string,planoId:string,base:BaseCenarios,operacoes:OperacaoCenario[],signal:AbortSignal):Promise<CenariosComparados> {
 if(operacoes.length<1||operacoes.length>LIMITE_CENARIOS_RASCUNHO)throw new ErroApiPlanoAlimentar(400,'Escolha de um a três cenários para comparar.');
 const resposta=await fetch(`/api/pacientes/${encodeURIComponent(pacienteId)}/planos-alimentares/${encodeURIComponent(planoId)}/rascunho/cenarios`,{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({rascunhoIdEsperado:base.rascunhoIdEsperado,rascunhoRevisaoEsperada:base.rascunhoRevisaoEsperada,ativacaoRevisaoEsperada:base.ativacaoRevisaoEsperada,alternativas:operacoes.map(o=>({operacoes:[corpoOperacao(o)]}))})});
 if(!resposta.ok)throw new ErroApiPlanoAlimentar(resposta.status,resposta.status===409?'O rascunho ou um dos itens mudou. Recalcule os cenários.':'Não foi possível comparar os cenários. Confira o acesso e o rascunho.');
 const dados=await resposta.json() as unknown;
 try{return lerCenariosRascunho(dados,base,operacoes.length);}catch{throw new ErroApiPlanoAlimentar(502,'A comparação não pôde ser conferida. Recalcule os cenários.');}
}
