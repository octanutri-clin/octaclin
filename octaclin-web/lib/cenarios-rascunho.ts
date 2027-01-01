import {lerAjudaDietetica,type AjudaDietetica} from './ajuda-dietetica';
import {ErroApiPlanoAlimentar} from './plano-alimentar-api';
import {CAMPOS_MACRO_FACTUAL,lerLinhasComparacaoFactual,type LinhaPrevia,type PedidoOperacaoPrevia,type ValorPrevia} from './previa-micronutrientes-plano';
import {lerReferenciasFactuais,type LinhaReferenciaFactual,type ReferenciasFactuais} from './referencias-dieteticas-factuais';
import {copiarConfirmacoesContexto,type ConfirmacoesContextoFactual} from './registro-analise-factual';

/**
 * FOOD06 M12-2/M12-3: comparação de até três alternativas do rascunho salvo, sem gravar. Cada alternativa tem de 1 a 4
 * operações da prévia M04, aplicadas em ordem (alternativa composta, M12-3). O navegador envia só as operações; nomes,
 * rótulos e o texto literal ficam na tela. Para aplicar, uma operação usa a confirmação M04; várias usam a rota própria
 * `rascunho/cenarios/aplicar`. Nos dois casos, o fingerprint devolvido na comparação.
 */
export const LIMITE_CENARIOS_RASCUNHO = 3;
export const LIMITE_OPERACOES_CENARIO = 4;
export type OperacaoCenario = PedidoOperacaoPrevia['operacao'];
export interface BaseCenarios {rascunhoIdEsperado:string;rascunhoRevisaoEsperada:number;ativacaoRevisaoEsperada:number}
export type IncompatibilidadeCenario = 'escopo_diferente'|'cenario_sem_itens'|'cobertura_incompleta';
/** L5: com o opt-in, as referências DRI do rascunho salvo e da alternativa, cada uma conferida contra os próprios totais. */
export interface AlternativaComparada {fingerprint:string;linhas:LinhaPrevia[];incompatibilidades:IncompatibilidadeCenario[];referenciasOriginal?:ReferenciasFactuais;referencias?:ReferenciasFactuais}
export interface CenariosComparados {alternativas:AlternativaComparada[];ajuda?:AjudaDietetica|null}

const INCOMPATIBILIDADES:readonly string[]=['escopo_diferente','cenario_sem_itens','cobertura_incompleta'];
function falhar():never {throw new Error('A comparação não pôde ser conferida. Recalcule os cenários.');}
function obj(v:unknown):Record<string,unknown> {if(!v||typeof v!=='object'||Array.isArray(v))return falhar();return v as Record<string,unknown>;}

const MACROS:ReadonlySet<string>=new Set(CAMPOS_MACRO_FACTUAL.map(c=>c.codigo));
/** Linhas de micronutrientes de um lado da comparação, para conferir as referências contra a cobertura da mesma resposta. */
function linhasReferencia(linhas:LinhaPrevia[],lado:'antes'|'depois'):LinhaReferenciaFactual[]{
 return linhas.filter(l=>!MACROS.has(l.codigo)).map(l=>{const v:ValorPrevia=l[lado];return {codigo:l.codigo,unidade:l.unidade as LinhaReferenciaFactual['unidade'],estado:v.estado,...(v.valor!==undefined?{valor:v.valor}:{})};});
}
function referenciasLado(ref:Record<string,unknown>,nutrientes:unknown,linhas:LinhaReferenciaFactual[]){
 try{return lerReferenciasFactuais({estado:'calculado',fonteReferencias:ref.fonteReferencias,versaoReferencias:ref.versaoReferencias,contextoElegivel:ref.contextoElegivel,motivosContexto:ref.motivosContexto,nutrientes:obj(nutrientes).nutrientes},linhas);}
 catch{return falhar();}
}

/** Allowlist de exibição. Confere identidade e coerência; não calcula composição nem referências. */
export function lerCenariosRascunho(valor:unknown,base:BaseCenarios,quantidade:number,comReferencias=false):CenariosComparados {
 const r=obj(valor),ref=obj(r.referencias);
 const refOk=comReferencias?ref.estado==='calculado'&&Array.isArray(ref.alternativas)&&ref.alternativas.length===quantidade:ref.estado==='indisponivel'&&ref.motivo==='referencias_nao_habilitadas';
 if(r.schemaVersao!==1||r.motorVersao!=='food06-cenarios-api-v1'||r.natureza!=='simulacao_nao_gravada'||r.escopo!=='rascunho_refeicoes_ativas'||r.rascunhoId!==base.rascunhoIdEsperado||r.rascunhoRevisao!==base.rascunhoRevisaoEsperada||r.ativacaoRevisao!==base.ativacaoRevisaoEsperada||!refOk)return falhar();
 const original=obj(r.original);
 if(!Array.isArray(r.alternativas)||r.alternativas.length!==quantidade)return falhar();
 const alternativas=r.alternativas.map((v,i):AlternativaComparada=>{
  const a=obj(v);
  if(a.indice!==i||typeof a.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(a.fingerprint)||!Array.isArray(a.incompatibilidades)||a.incompatibilidades.some(x=>typeof x!=='string'||!INCOMPATIBILIDADES.includes(x)))return falhar();
  const linhas=lerLinhasComparacaoFactual({schemaVersao:1,motorVersao:'food06-previa-factual-v1',antes:{calculo:original.calculo,cobertura:original.cobertura},depois:{calculo:a.calculo,cobertura:a.cobertura},diferencas:a.diferencas});
  const comparada:AlternativaComparada={fingerprint:a.fingerprint,linhas,incompatibilidades:[...a.incompatibilidades] as IncompatibilidadeCenario[]};
  if(!comReferencias)return comparada;
  const refAlt=obj((ref.alternativas as unknown[])[i]);
  if(refAlt.indice!==i)return falhar();
  return {...comparada,referenciasOriginal:referenciasLado(ref,ref.original,linhasReferencia(linhas,'antes')),referencias:referenciasLado(ref,refAlt,linhasReferencia(linhas,'depois'))};
 });
 return {alternativas,...(r.ajuda!==undefined?{ajuda:lerAjudaDietetica(r.ajuda)}:{})};
}

function corpoOperacao(o:OperacaoCenario){
 return o.tipo==='inserir_receita'
  ?{tipo:o.tipo,refeicaoChave:o.refeicaoChave,receitaId:o.receitaId,receitaVersaoEsperada:o.receitaVersaoEsperada,porcoesDesejadas:o.porcoesDesejadas}
  :{tipo:o.tipo,refeicaoChave:o.refeicaoChave,itemChave:o.itemChave,quantidade:o.quantidade,unidade:o.unidade,porcaoGramas:o.porcaoGramas,...(o.tipo==='substituir_catalogo'?{alimentoComposicaoId:o.alimentoComposicaoId}:{})};
}

/** Alvo da operação, como no backend: o mesmo item, ou a mesma inserção de receita, não entra duas vezes na alternativa. */
function alvoOperacao(o:OperacaoCenario){return o.tipo==='inserir_receita'?JSON.stringify(['receita',o.refeicaoChave,o.receitaId,o.receitaVersaoEsperada,o.porcoesDesejadas]):JSON.stringify(['item',o.refeicaoChave,o.itemChave]);}
/** M12-3: motivo para recusar adicionar `nova` a uma alternativa que já tem `operacoes`; null se pode. */
export function motivoRecusaOperacaoCenario(operacoes:OperacaoCenario[],nova:OperacaoCenario):string|null{
 if(operacoes.length>=LIMITE_OPERACOES_CENARIO)return 'Este cenário já tem quatro alterações. Remova uma delas no painel “Comparar cenários” ou monte outro cenário.';
 const alvo=alvoOperacao(nova);
 if(operacoes.some(o=>alvoOperacao(o)===alvo))return nova.tipo==='inserir_receita'?'Este cenário já insere a mesma receita nesta refeição.':'Este cenário já altera o mesmo alimento. Monte outro cenário para comparar.';
 return null;
}
/** Nome dado pela nutricionista: fica só na memória da tela, nunca é enviado. O rótulo "Cenário N" não muda com ele. */
export const LIMITE_NOME_CENARIO = 40;
export const nomeCenario=(c:{rotulo:string;nome?:string})=>c.nome?`${c.rotulo} (${c.nome})`:c.rotulo;
export const normalizarNomeCenario=(nome:string)=>nome.replace(/\s+/g,' ').trim().slice(0,LIMITE_NOME_CENARIO).trim();
/** Dois cenários com o mesmo nome não se distinguem na tabela; maiúsculas e minúsculas contam como iguais. */
export function motivoRecusaNomeCenario(lista:{chave:string;rotulo:string;nome?:string}[],chave:string,nome:string):string|null{
 const igual=lista.find(c=>c.chave!==chave&&c.nome?.toLocaleLowerCase('pt-BR')===nome.toLocaleLowerCase('pt-BR'));
 return nome&&igual?`O ${igual.rotulo} já tem esse nome. Escolha outro.`:null;
}
/** Cenário novo com o menor "Cenário N" livre, sem nome nem resultado; `null` quando a lista está cheia. */
export function novoCenario<A>(lista:{rotulo:string}[],alteracoes:A[]):{chave:string;rotulo:string;alteracoes:A[]}|null{
 if(lista.length>=LIMITE_CENARIOS_RASCUNHO)return null;
 const usados=new Set(lista.map(c=>c.rotulo));
 let numero=1;while(usados.has(`Cenário ${numero}`))numero+=1;
 return {chave:`cenario-${numero}-${Date.now().toString(36)}`,rotulo:`Cenário ${numero}`,alteracoes:[...alteracoes]};
}
/**
 * O que o prontuário guarda dos cenários ao trocar de aba: só a definição. Resultado, referências DRI e a chave das respostas
 * do profissional ficam no editor e são descartados com ele (L5 R4 P2).
 */
export function cenariosParaGuardar<T extends {chave:string;rotulo:string;nome?:string;alteracoes:unknown[]}>(lista:T[]):Pick<T,'chave'|'rotulo'|'nome'|'alteracoes'>[]{
 return lista.map(({chave,rotulo,nome,alteracoes})=>({chave,rotulo,...(nome?{nome}:{}),alteracoes}));
}
const operacoesValidas=(o:OperacaoCenario[])=>o.length>=1&&o.length<=LIMITE_OPERACOES_CENARIO;
const rotaCenarios=(pacienteId:string,planoId:string)=>`/api/pacientes/${encodeURIComponent(pacienteId)}/planos-alimentares/${encodeURIComponent(planoId)}/rascunho/cenarios`;
const corpoBase=(b:BaseCenarios)=>({rascunhoIdEsperado:b.rascunhoIdEsperado,rascunhoRevisaoEsperada:b.rascunhoRevisaoEsperada,ativacaoRevisaoEsperada:b.ativacaoRevisaoEsperada});

/** Com `confirmacoes` (L5), pede as referências DRI; o servidor decide elegibilidade e calcula tudo. */
export async function compararCenariosRascunhoPlano(pacienteId:string,planoId:string,base:BaseCenarios,alternativas:OperacaoCenario[][],signal:AbortSignal,confirmacoes?:ConfirmacoesContextoFactual):Promise<CenariosComparados> {
 if(alternativas.length<1||alternativas.length>LIMITE_CENARIOS_RASCUNHO||!alternativas.every(operacoesValidas))throw new ErroApiPlanoAlimentar(400,'Escolha de um a três cenários, cada um com uma a quatro alterações.');
 const resposta=await fetch(rotaCenarios(pacienteId,planoId),{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...corpoBase(base),alternativas:alternativas.map(o=>({operacoes:o.map(corpoOperacao)})),...(confirmacoes?{incluirReferencias:true,confirmacoes:copiarConfirmacoesContexto(confirmacoes)}:{})})});
 if(!resposta.ok)throw new ErroApiPlanoAlimentar(resposta.status,resposta.status===409?'O rascunho ou um dos itens mudou. Recalcule os cenários.':'Não foi possível comparar os cenários. Confira o acesso e o rascunho.');
 try{return lerCenariosRascunho(await resposta.json() as unknown,base,alternativas.length,Boolean(confirmacoes));}catch{throw new ErroApiPlanoAlimentar(502,'A comparação não pôde ser conferida. Recalcule os cenários.');}
}

/** Ack mínimo do escritor do cenário: o mesmo rascunho, uma revisão adiante e materializado. */
function lerAckCenario(valor:unknown,base:BaseCenarios):{id:string;rascunhoRevisao:number} {
 const r=obj(valor);
 if(r.id!==base.rascunhoIdEsperado||r.rascunhoRevisao!==base.rascunhoRevisaoEsperada+1||r.edicaoEstado!=='materializada')return falhar();
 return {id:r.id as string,rascunhoRevisao:r.rascunhoRevisao as number};
}

/** M12-3: aplica a alternativa inteira (tudo ou nada) pela rota própria, com o fingerprint da comparação. */
export async function aplicarCenarioRascunhoPlano(pacienteId:string,planoId:string,base:BaseCenarios,operacoes:OperacaoCenario[],fingerprint:string,signal:AbortSignal){
 if(!operacoesValidas(operacoes)||!/^[a-f0-9]{64}$/.test(fingerprint))throw new ErroApiPlanoAlimentar(400,'Cenário inválido. Recalcule antes de aplicar.');
 const resposta=await fetch(`${rotaCenarios(pacienteId,planoId)}/aplicar`,{method:'POST',cache:'no-store',signal,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({...corpoBase(base),operacoes:operacoes.map(corpoOperacao),fingerprintEsperado:fingerprint})});
 if(!resposta.ok)throw new ErroApiPlanoAlimentar(resposta.status,resposta.status===409?'O rascunho ou um dos itens mudou. Recalcule o cenário antes de aplicar.':'Não foi possível aplicar o cenário. Confira o acesso e o rascunho.');
 try{return lerAckCenario(await resposta.json() as unknown,base);}catch{throw new ErroApiPlanoAlimentar(502,'A aplicação não pôde ser conferida. Recarregue o rascunho antes de tentar novamente.');}
}
