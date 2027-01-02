'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {Botao} from '@/components/ui/botao';
import {Campo,Selecao} from '@/components/ui/campo';
import {AjudaInterpretacaoMicronutrientes} from './ajuda-interpretacao-micronutrientes';
import {LIMITE_CENARIOS_RASCUNHO,LIMITE_NOME_CENARIO,LIMITE_OPERACOES_CENARIO,compararCenariosRascunhoPlano,motivoRecusaNomeCenario,nomeCenario,novoCenario,normalizarNomeCenario,type AlternativaComparada,type BaseCenarios,type OperacaoCenario} from '@/lib/cenarios-rascunho';
import {CAMPOS_MACRO_FACTUAL,type LinhaPrevia,type ValorPrevia} from '@/lib/previa-micronutrientes-plano';
import {formatarNutrientePlano} from '@/lib/micronutrientes-plano';
import type {AjudaDietetica} from '@/lib/ajuda-dietetica';
import {montarConfirmacoesReferencias,respostasPacienteIniciais,situacaoRespostas,type ComparacaoNutrienteFactual,type ReferenciasFactuais,type RespostasPacienteReferencias} from '@/lib/referencias-dieteticas-factuais';
import {AVISO_FORA_DO_ESCOPO,MOTIVO_COMPARACAO_CURTO,PENDENCIA_TEXTO,textoPercentualCenario,textoUlCenario} from '@/lib/textos-referencias-dieteticas';
import {AvisosReferencias,ComparacaoReferencias,NutrientesAcimaDoUl,TextoAcimaDoUl} from './comparacao-referencias-factuais';

/**
 * FOOD06 M12-2/M12-3. Cenário montado no navegador: de uma a quatro alterações M04, em ordem, cada uma com o texto
 * literal para a tela, e o último resultado. A lista exibida é a mesma enviada ao calcular e ao aplicar.
 * Tudo fica em memória (nada em Web Storage, IndexedDB ou Cache Storage): o prontuário guarda a definição entre as abas do
 * paciente, e sair do paciente, trocar de plano ou recarregar a página descarta.
 */
export interface ResultadoCenario {base:string;alternativa:AlternativaComparada;/** L5: respostas com que as referências foram calculadas. */chaveReferencias?:string}
/**
 * FOOD06 L5. Respostas da comparação com referências DRI nos cenários. Ficam no estado do editor, por plano: valem até
 * sair do editor ou trocar de plano. Nenhuma vem marcada; o dia completo nunca começa confirmado (decisão NUX-01).
 */
export interface EstadoReferenciasCenarios {respostas:RespostasPacienteReferencias;diaCompleto:boolean;ativa:boolean}
export const referenciasCenariosIniciais=():EstadoReferenciasCenarios=>({respostas:respostasPacienteIniciais(),diaCompleto:false,ativa:false});
const chaveReferencias=(e:EstadoReferenciasCenarios)=>JSON.stringify(montarConfirmacoesReferencias(e.respostas,e.diaCompleto));
export interface AlteracaoCenario {literal:string;operacao:OperacaoCenario}
export interface CenarioDefinido {chave:string;rotulo:string;/** Dado na tela para lembrar a ideia; nunca é enviado. */nome?:string;alteracoes:AlteracaoCenario[];resultado?:ResultadoCenario;conflito?:boolean}
type Atualizacao=(lista:CenarioDefinido[])=>CenarioDefinido[];
interface Props {
 pacienteId:string;planoId:string;base:BaseCenarios;cenarios:CenarioDefinido[];
 bloqueio?:string;conferirBase:()=>boolean;
 aoRemover:(chave:string)=>void;
 /** NUX-B-04: tira uma alteração de um cenário com duas ou mais; ele volta a "Ainda não calculado". */
 aoRemoverAlteracao:(chave:string,indice:number)=>void;
 /** Resultados e conflitos ficam no editor para sobreviver ao recarregamento depois de aplicar. */
 aoAtualizar:(atualizar:Atualizacao)=>void;
 /** Sucesso: o editor remove o cenário e avisa. O painel pode ser remontado no recarregamento. */
 aoAplicar:(cenario:CenarioDefinido,fingerprint:string,signal:AbortSignal)=>Promise<boolean>;
 aoInvalidar:(status:number)=>void;
 referencias:EstadoReferenciasCenarios;
 aoMudarReferencias:(estado:EstadoReferenciasCenarios)=>void;
}
const ESTADOS={COMPLETO:'Completo',PARCIAL:'Parcial',DESCONHECIDO:'Desconhecido',INCOMPATIVEL:'Incompatível',INDISPONIVEL:'Indisponível'};
/** Destino do atalho "Ver comparação" dos diálogos. */
export const ID_PAINEL_CENARIOS='comparar-cenarios';
const MACROS=new Set(CAMPOS_MACRO_FACTUAL.map(c=>c.codigo));
const fmt=(v:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:8}).format(v);
function valor(v:ValorPrevia,codigo:string){return v.valor===undefined?ESTADOS[v.estado]:`${formatarNutrientePlano(codigo,v.valor)}${v.estado==='COMPLETO'?'':' contabilizados; total desconhecido'}`;}
function diferenca(l:LinhaPrevia){return l.delta?`${l.delta.valor>0?'+':''}${fmt(l.delta.valor)}${l.delta.percentual!==undefined?` (${l.delta.percentual>0?'+':''}${fmt(l.delta.percentual)}%)`:''}`:'Diferença indisponível';}
const chaveBase=(b:BaseCenarios)=>`${b.rascunhoIdEsperado}:${b.rascunhoRevisaoEsperada}:${b.ativacaoRevisaoEsperada}`;
const curto=(m:keyof typeof MOTIVO_COMPARACAO_CURTO)=>m==='contexto_nao_elegivel'?'':` (${MOTIVO_COMPARACAO_CURTO[m]})`;
/** Linhas curtas da célula: percentual da RDA/AI e posição no UL; UL "não estabelecido" é explicado no "Como ler". */
function celulaReferencia(atual:ComparacaoNutrienteFactual|undefined,ul:ComparacaoNutrienteFactual|undefined,ulOriginal?:ComparacaoNutrienteFactual){
 if(!atual||!ul)return null;
 // NUX-B-01: sem dados nas duas, o valor já diz "Desconhecido/Parcial" e o resumo acima conta os nutrientes; a célula não repete.
 if(atual.estado==='indisponivel'&&ul.estado==='indisponivel'&&atual.motivo==='dados_incompletos'&&ul.motivo==='dados_incompletos')return null;
 const linhas:string[]=[];
 // Mesmo motivo nas duas: uma linha só, como na tabela da análise (T4a).
 if(atual.estado==='indisponivel'&&ul.estado==='indisponivel'&&atual.motivo===ul.motivo)linhas.push(`RDA/AI e UL: não disponível${curto(atual.motivo)}`);
 else {linhas.push(atual.estado==='comparavel'?textoPercentualCenario(atual):`RDA/AI: não disponível${curto(atual.motivo)}`);
 if(ul.estado==='comparavel')linhas.push(textoUlCenario(ul.posicao??'abaixo',ulOriginal?.estado==='comparavel'?ulOriginal.posicao:undefined));
 else if(ul.motivo!=='nao_estabelecido')linhas.push(`UL: não disponível${curto(ul.motivo)}`);}
 const acima=ul.estado==='comparavel'&&ul.posicao==='acima';
 return <span className="block text-xs" data-referencia-cenario="true">{linhas.map((l,i)=><span key={l} className="block">{acima&&i===linhas.length-1?<TextoAcimaDoUl>{l}</TextoAcimaDoUl>:l}</span>)}</span>;
}
const TEXTO_INCOMPATIBILIDADE={escopo_diferente:'Escopo diferente do rascunho salvo.',cenario_sem_itens:'Sem itens calculáveis neste cenário ou no rascunho salvo.',cobertura_incompleta:'A cobertura de micronutrientes muda em relação ao rascunho salvo; compare com cautela.'};

export function ComparacaoCenariosRascunho({pacienteId,planoId,base,cenarios,bloqueio,conferirBase,aoRemover,aoRemoverAlteracao,aoAtualizar,aoAplicar,aoInvalidar,referencias,aoMudarReferencias}:Props){
 const id=useId();
 const [ajuda,setAjuda]=useState<AjudaDietetica|null|undefined>(undefined);
 const [erro,setErro]=useState<string|null>(null);
 // O botão usado some com a alteração: o foco vai para o aviso, que diz o que mudou.
 const [aviso,setAviso]=useState<{chave:string;texto:string;/** Cenário antes da remoção, para desfazer. */antes?:CenarioDefinido;indice?:number}|null>(null);const avisoRef=useRef<HTMLParagraphElement>(null);
 useEffect(()=>{if(aviso)avisoRef.current?.focus();},[aviso]);
 const [nomeando,setNomeando]=useState<{chave:string;texto:string;erro?:string}|null>(null);
 const campoNomeRef=useRef<HTMLInputElement>(null),botoesNomeRef=useRef(new Map<string,HTMLButtonElement>());
 const chaveNomeando=nomeando?.chave;
 useEffect(()=>{if(chaveNomeando)campoNomeRef.current?.focus();},[chaveNomeando]);
 /** Só na tela estreita: as ações secundárias de um cenário ficam atrás de "Mais ações" (NUX-B-01). */
 const [acoesAbertas,setAcoesAbertas]=useState<string[]>([]);
 const [ocupado,setOcupado]=useState<string|null>(null),[selecionada,setSelecionada]=useState<string|null>(null);
 const controle=useRef<AbortController|null>(null),geracao=useRef(0);
 const conferirRef=useRef(conferirBase);useLayoutEffect(()=>{conferirRef.current=conferirBase;});
 useEffect(()=>()=>{geracao.current++;controle.current?.abort();},[]);
 const atual=chaveBase(base);
 const situacaoRef=situacaoRespostas(referencias.respostas,referencias.diaCompleto);
 const chaveRefAtual=referencias.ativa&&situacaoRef.completo?chaveReferencias(referencias):undefined;
 const fresco=(c:CenarioDefinido)=>Boolean(c.resultado&&c.resultado.base===atual&&!bloqueio&&!c.conflito);
 const calculados=cenarios.filter(c=>c.resultado);
 const desatualizados=calculados.filter(c=>!fresco(c)&&!c.conflito);
 const exibida=cenarios.find(c=>c.chave===selecionada)?.chave??cenarios[0]?.chave;
 const referencia=calculados.find(c=>c.resultado!.base===atual)??calculados[0];
 const linhasOriginal=referencia?referencia.resultado!.alternativa.linhas:null;
 // NUX-03: referências só aparecem calculadas com as respostas atuais; mudar uma resposta as esconde até recalcular.
 const refsDe=(c:CenarioDefinido|undefined)=>c?.resultado&&chaveRefAtual&&c.resultado.chaveReferencias===chaveRefAtual&&c.resultado.base===atual?c.resultado.alternativa:undefined;
 const refsOriginal:ReferenciasFactuais|undefined=refsDe(cenarios.find(c=>refsDe(c)))?.referenciasOriginal;
 const motivoSemRefs=!referencias.ativa?(situacaoRef.foraDoEscopo?AVISO_FORA_DO_ESCOPO[situacaoRef.foraDoEscopo]:situacaoRef.pendencias.length?`falta responder: ${situacaoRef.pendencias.map(x=>PENDENCIA_TEXTO[x]).join(', ')}.`:'aplique a comparação.'):!refsOriginal?'recalcule os cenários com as respostas atuais.':null;
 // Casa pela chave e pela mesma lista de alterações: se uma alteração entrou durante o cálculo, o resultado é descartado (R4 P2-1).
 const marcar=(alvo:CenarioDefinido[],f:(c:CenarioDefinido,i:number)=>CenarioDefinido)=>aoAtualizar(lista=>lista.map(c=>{const i=alvo.findIndex(a=>a.chave===c.chave&&a.alteracoes===c.alteracoes);return i<0?c:f(c,i);}));

 async function calcular(alvo:CenarioDefinido[],refs:EstadoReferenciasCenarios=referencias){
  if(!alvo.length||ocupado||bloqueio||!conferirRef.current())return;
  const pedirRefs=refs.ativa&&situacaoRespostas(refs.respostas,refs.diaCompleto).completo;
  const chaveRef=pedirRefs?chaveReferencias(refs):undefined;
  controle.current?.abort();const c=new AbortController();controle.current=c;const seq=++geracao.current;
  setOcupado('comparar');setErro(null);setAviso(null);
  const baseUsada={...base},chave=chaveBase(baseUsada);
  try{
   const r=await compararCenariosRascunhoPlano(pacienteId,planoId,baseUsada,alvo.map(x=>x.alteracoes.map(a=>a.operacao)),c.signal,pedirRefs?montarConfirmacoesReferencias(refs.respostas,refs.diaCompleto):undefined);
   if(c.signal.aborted||seq!==geracao.current)return;
   marcar(alvo,(x,i)=>({...x,resultado:{base:chave,alternativa:r.alternativas[i],...(chaveRef?{chaveReferencias:chaveRef}:{})},conflito:false}));
   setAjuda(r.ajuda);
  }catch(e){
   if(c.signal.aborted||seq!==geracao.current)return;
   const status=typeof e==='object'&&e?Number(Reflect.get(e,'status')):0;
   if(status===409){
    marcar(alvo,x=>({...x,conflito:true}));
    setErro(alvo.length===1?(alvo[0].alteracoes.length>1?`O rascunho ou um dos itens mudou: pelo menos uma das ${alvo[0].alteracoes.length} alterações do ${alvo[0].rotulo} não pode mais ser calculada. Confira os itens listados e remova a alteração que não vale mais, ou monte outro cenário.`:`O rascunho ou um dos itens mudou: não foi possível calcular ${alvo[0].rotulo}. Remova o cenário ou monte outro.`):'O rascunho ou um dos itens mudou. Recalcule cada cenário para encontrar o que não pode mais ser calculado.');
   }else{
    setErro('Não foi possível comparar os cenários. Confira o acesso e o rascunho antes de tentar novamente.');
    if([401,403,404].includes(status))aoInvalidar(status);
   }
  }finally{if(seq===geracao.current)setOcupado(null);}
 }
 async function aplicar(cenario:CenarioDefinido){
  const r=cenario.resultado;
  if(!r||!fresco(cenario)||ocupado||!conferirRef.current())return;
  // Fora de controle.current de propósito: aplicar recarrega o editor e remonta o painel; abortar aqui cancelaria a
  // confirmação já aceita. O editor confere paciente, plano e base depois de cada await (confirmarPreviaEditor).
  const c=new AbortController();const seq=++geracao.current;setOcupado(`aplicar:${cenario.chave}`);setErro(null);setAviso(null);
  let salvo=false;
  try{salvo=await aoAplicar(cenario,r.alternativa.fingerprint,c.signal);}catch{salvo=false;}
  if(!salvo)marcar([cenario],x=>({...x,conflito:true}));
  if(seq!==geracao.current)return;
  if(!salvo)setErro(`Não foi possível aplicar ${cenario.rotulo}: o rascunho mudou. Os cenários continuam na lista. Use “Reconciliar” no topo do editor para recarregar o rascunho e depois recalcule este cenário. Recarregar a página descarta os cenários.`);
  setOcupado(null);
 }
 function remover(cenario:CenarioDefinido){geracao.current++;controle.current?.abort();setOcupado(null);aoRemover(cenario.chave);}

 function removerAlteracao(cenario:CenarioDefinido,indice:number){
  if(ocupado?.startsWith('aplicar:'))return;
  aoRemoverAlteracao(cenario.chave,indice);setErro(null);
  setAviso({chave:cenario.chave,texto:`Alteração ${indice+1} removida do ${cenario.rotulo}: ${cenario.alteracoes[indice].literal}. Recalcule antes de aplicar.`,antes:cenario,indice});
 }
 // Só desfaz se o cenário ainda é o que a remoção deixou: outra alteração adicionada ou removida depois não pode ser perdida.
 const podeDesfazer=(c:CenarioDefinido)=>{const antes=aviso?.antes;if(!antes||antes.chave!==c.chave)return false;const depois=antes.alteracoes.filter((_,i)=>i!==aviso.indice);return depois.length===c.alteracoes.length&&depois.every((a,i)=>a===c.alteracoes[i]);};
 function desfazerRemocao(cenario:CenarioDefinido){
  const antes=aviso?.antes,indice=aviso?.indice;
  if(!antes||indice===undefined||ocupado?.startsWith('aplicar:')||!podeDesfazer(cenario))return;
  aoAtualizar(lista=>lista.map(c=>c.chave===antes.chave&&c.alteracoes===cenario.alteracoes?{...antes,nome:c.nome}:c));
  setErro(null);setAviso({chave:antes.chave,texto:`Alteração ${indice+1} de volta ao ${antes.rotulo}: ${antes.alteracoes[indice].literal}.`});
 }

 function duplicar(cenario:CenarioDefinido){
  const copia=novoCenario(cenarios,cenario.alteracoes);
  if(!copia||ocupado?.startsWith('aplicar:'))return;
  aoAtualizar(lista=>lista.length<LIMITE_CENARIOS_RASCUNHO?[...lista,copia]:lista);setErro(null);
  const cheio=copia.alteracoes.length>=LIMITE_OPERACOES_CENARIO;
  setAviso({chave:copia.chave,texto:`${copia.rotulo} criado com ${copia.alteracoes.length===1?'a mesma alteração':'as mesmas alterações'} do ${cenario.rotulo}. ${cheio?'Remova uma alteração antes de juntar outra.':`Para mudar a cópia, simule uma alteração no alimento ou na receita e use “Adicionar ao ${copia.rotulo}”.`}`});
 }

 function fecharNome(chave:string){setNomeando(null);botoesNomeRef.current.get(chave)?.focus();}
 function salvarNome(cenario:CenarioDefinido){
  if(nomeando?.chave!==cenario.chave)return;
  const nome=normalizarNomeCenario(nomeando.texto),recusa=motivoRecusaNomeCenario(cenarios,cenario.chave,nome);
  if(recusa){setNomeando({...nomeando,erro:recusa});campoNomeRef.current?.focus();return;}
  aoAtualizar(lista=>lista.map(c=>c.chave===cenario.chave?{...c,nome:nome||undefined}:c));
  fecharNome(cenario.chave);
 }

 if(!cenarios.length)return null;
 const classeColuna=(c:CenarioDefinido)=>c.chave===exibida?'p-2 align-top':'hidden p-2 align-top sm:table-cell';
 const tabela=(filtro:(l:LinhaPrevia)=>boolean,titulo:string)=>linhasOriginal?<div className="min-w-0 overflow-x-auto" tabIndex={0} role="region" aria-label={titulo}>
  <table className="w-full text-sm"><caption className="sr-only">{titulo}: rascunho salvo e cenários, com a diferença em relação ao rascunho salvo</caption>
   <thead><tr><th scope="col" className="p-2 text-left">Nutriente</th><th scope="col" className="p-2 text-left">Rascunho salvo</th>
    {cenarios.map(c=><th key={c.chave} scope="col" className={`${classeColuna(c)} text-left`}><span className="break-words">{nomeCenario(c)}</span>{c.resultado&&!fresco(c)?' (desatualizado)':''}{c.alteracoes.map((a,i)=><span key={i} className="hidden text-xs font-normal text-texto-suave sm:block">{c.alteracoes.length>1?`${i+1}. `:''}{a.literal}</span>)}</th>)}</tr></thead>
   <tbody>{linhasOriginal.filter(filtro).map(l=><tr key={l.codigo}><th scope="row" className="p-2 text-left">{l.rotulo} ({l.unidade})</th><td className="p-2 align-top">{valor(l.antes,l.codigo)}{refsOriginal&&!MACROS.has(l.codigo)?celulaReferencia(refsOriginal.nutrientes[l.codigo]?.referencia,refsOriginal.nutrientes[l.codigo]?.ul):null}</td>
    {cenarios.map(c=>{const linha=c.resultado?.alternativa.linhas.find(x=>x.codigo===l.codigo);
     return <td key={c.chave} className={classeColuna(c)}>{linha?<>{valor(linha.depois,l.codigo)}<span className="block text-xs">{diferenca(linha)}</span>{(()=>{const ra=refsDe(c)?.referencias?.nutrientes[l.codigo];return ra&&!MACROS.has(l.codigo)?celulaReferencia(ra.referencia,ra.ul,refsOriginal?.nutrientes[l.codigo]?.ul):null;})()}</>:'Não calculado'}</td>;})}</tr>)}</tbody>
  </table></div>:null;

 return <section id={ID_PAINEL_CENARIOS} tabIndex={-1} aria-label="Comparar cenários" className="scroll-mt-4 focus:outline-none focus-visible:ring-2 focus-visible:ring-primaria grid min-w-0 gap-3 rounded-md border border-linha bg-white p-4">
  <h3 className="font-semibold">Comparar cenários</h3>
  <p className="text-sm">Simulação não gravada. Compare até três cenários com o rascunho salvo; cada um pode juntar até quatro alterações. Aplicar um cenário grava todas as alterações dele de uma vez, ou nenhuma, e desatualiza os demais; a publicação continua separada.</p>
  <p className="text-xs text-texto-suave">Os cenários continuam aqui ao trocar de aba deste paciente. Sair do paciente, trocar de plano ou recarregar a página os descarta. A diferença mostra a variação em relação ao rascunho salvo; o percentual das referências DRI só aparece quando a comparação abaixo é aplicada.</p>
  {bloqueio?<p role="status" className="text-sm">{bloqueio} Os cenários calculados ficam desatualizados até recalcular.</p>:null}
  {!bloqueio&&desatualizados.length?<p role="status" className="text-sm">{desatualizados.length===1?'Um cenário está desatualizado':`${desatualizados.length} cenários estão desatualizados`}: o rascunho mudou depois do cálculo. Recalcule antes de aplicar.</p>:null}
  <div className="flex flex-wrap gap-2">
   <Botao type="button" onClick={()=>void calcular(cenarios)} disabled={Boolean(ocupado)||Boolean(bloqueio)}>{ocupado==='comparar'?'Calculando…':calculados.length?'Recalcular todos':'Comparar cenários'}</Botao>
  </div>
  {erro?<p role="alert" className="text-sm">{erro}</p>:null}
  <ComparacaoReferencias respostas={referencias.respostas} diaCompleto={referencias.diaCompleto} ativa={referencias.ativa&&situacaoRef.completo} selecaoMudou={false} desabilitado={Boolean(ocupado)}
   textoValidade="Opcional. Compara o total planejado de cada cenário com valores de referência (DRI, adultos de 19 anos ou mais). As respostas valem até sair do editor ou trocar de plano e não alteram o cadastro do paciente."
   textoDiaCompleto="Todas as refeições ativas deste rascunho formam um dia planejado"
   ajudaDiaCompleto="Não marque se o rascunho tem opções que o paciente escolhe, por exemplo duas opções de café da manhã: somar as duas não representa um dia. Sem esta confirmação, nenhum percentual aparece."
   aoMudarRespostas={respostas=>aoMudarReferencias({...referencias,respostas,ativa:false})}
   aoMudarDiaCompleto={diaCompleto=>aoMudarReferencias({...referencias,diaCompleto,ativa:false})}
   aoAplicar={()=>{const novo={...referencias,ativa:true};aoMudarReferencias(novo);const alvo=cenarios.filter(c=>!c.conflito);if(alvo.length&&!bloqueio)void calcular(alvo,novo);}}
   aoDesativar={()=>aoMudarReferencias({...referencias,ativa:false})}/>
  {motivoSemRefs?<p className="text-sm text-texto-suave" data-referencias-cenarios="indisponivel">Percentuais de RDA/AI e posição no UL não exibidos: {motivoSemRefs}</p>:null}
  {cenarios.length>=LIMITE_CENARIOS_RASCUNHO?<p className="text-xs text-texto-suave">Limite de três cenários atingido. Para duplicar, remova um deles.</p>:null}
  <ul className="grid gap-2" aria-label="Cenários montados">
   {cenarios.map(c=>{const r=c.resultado,ok=fresco(c),estado=c.conflito?'Não pôde ser calculado com o rascunho atual.':!r?'Ainda não calculado.':ok?'Calculado com o rascunho salvo atual.':'Desatualizado: recalcule antes de aplicar.';
    return <li key={c.chave} className="grid gap-1 rounded-md border border-linha p-3 text-sm">
     {c.alteracoes.length===1?<p className="min-w-0 break-words"><span className="font-semibold">{nomeCenario(c)}</span> · {c.alteracoes[0].literal}</p>:<>
      <p className="min-w-0 break-words"><span className="font-semibold">{nomeCenario(c)}</span> · Combinação de {c.alteracoes.length} alterações, gravadas juntas:</p>
      <ol className="list-decimal pl-5" aria-label={`Alterações do ${c.rotulo}`}>{c.alteracoes.map((a,i)=><li key={i} className="py-1"><span className="flex flex-wrap items-center gap-2"><span className="min-w-0 break-words">{a.literal}</span>
       <Botao type="button" tamanho="sm" variante="secundario" aria-label={`Remover alteração ${i+1} do ${c.rotulo}: ${a.literal}`} onClick={()=>removerAlteracao(c,i)} disabled={ocupado?.startsWith('aplicar:')}>Remover alteração</Botao></span></li>)}</ol></>}
     {aviso?.chave===c.chave?<div className="flex flex-wrap items-center gap-2"><p ref={avisoRef} role="status" tabIndex={-1} className="min-w-0 break-words">{aviso.texto}</p>
      {podeDesfazer(c)?<Botao type="button" tamanho="sm" variante="secundario" aria-label={`Desfazer a remoção da alteração ${(aviso.indice??0)+1} do ${c.rotulo}`} onClick={()=>desfazerRemocao(c)} disabled={ocupado?.startsWith('aplicar:')}>Desfazer</Botao>:null}</div>:null}
     {/* O painel fica dentro do formulário do editor: nada aqui pode enviar o formulário. */}
     {nomeando?.chave===c.chave?<div className="grid gap-1">
      <label htmlFor={`${id}-${c.chave}-nome`} className="font-medium">Nome do {c.rotulo}</label>
      <div className="flex flex-wrap items-center gap-2">
       <Campo id={`${id}-${c.chave}-nome`} ref={campoNomeRef} className="max-w-sm" value={nomeando.texto} maxLength={LIMITE_NOME_CENARIO} autoComplete="off" aria-invalid={nomeando.erro?true:undefined} aria-describedby={`${nomeando.erro?`${id}-${c.chave}-nome-erro `:''}${id}-${c.chave}-nome-ajuda`}
        onChange={e=>setNomeando({chave:c.chave,texto:e.target.value})}
        onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='Enter'){e.preventDefault();salvarNome(c);}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();fecharNome(c.chave);}}}/>
       <Botao type="button" tamanho="sm" onClick={()=>salvarNome(c)}>Salvar nome</Botao>
       <Botao type="button" tamanho="sm" variante="secundario" onClick={()=>fecharNome(c.chave)}>Cancelar</Botao>
      </div>
      {nomeando.erro?<p id={`${id}-${c.chave}-nome-erro`} role="alert">{nomeando.erro}</p>:null}
      <p id={`${id}-${c.chave}-nome-ajuda`} className="text-xs text-texto-suave">Até {LIMITE_NOME_CENARIO} caracteres, só para você se localizar. Não é gravado e some com o cenário.{c.nome?' Deixe vazio para tirar o nome.':''}</p>
     </div>:null}
     <p id={`${id}-${c.chave}-estado`}>{estado}</p>
     {ok&&r&&r.alternativa.incompatibilidades.length?<ul className="list-disc pl-5 text-xs">{r.alternativa.incompatibilidades.map(i=><li key={i}>{TEXTO_INCOMPATIBILIDADE[i]}</li>)}</ul>:null}
     <div className="flex flex-wrap gap-2">
      <Botao type="button" tamanho="sm" aria-describedby={`${id}-${c.chave}-estado`} onClick={()=>void aplicar(c)} disabled={!ok||Boolean(ocupado)}>Aplicar {c.rotulo} ao rascunho{c.alteracoes.length>1?` (${c.alteracoes.length} alterações)`:''}</Botao>
      {(r&&!ok)||c.conflito?<Botao type="button" tamanho="sm" variante="secundario" aria-label={`Recalcular este cenário: ${c.rotulo}`} onClick={()=>void calcular([c])} disabled={Boolean(ocupado)||Boolean(bloqueio)}>Recalcular este cenário</Botao>:null}
      <Botao type="button" tamanho="sm" variante="secundario" className="sm:hidden" aria-expanded={acoesAbertas.includes(c.chave)} aria-controls={`${id}-${c.chave}-acoes`} aria-label={`Mais ações do ${c.rotulo}`} onClick={()=>setAcoesAbertas(v=>v.includes(c.chave)?v.filter(x=>x!==c.chave):[...v,c.chave])}>Mais ações</Botao>
      <div id={`${id}-${c.chave}-acoes`} className={`${acoesAbertas.includes(c.chave)?'flex':'hidden'} w-full flex-wrap gap-2 sm:flex sm:w-auto`}>
      <Botao type="button" tamanho="sm" variante="secundario" ref={e=>{if(e)botoesNomeRef.current.set(c.chave,e);else botoesNomeRef.current.delete(c.chave);}} aria-label={c.nome?`Renomear ${c.rotulo}`:`Dar nome ao ${c.rotulo}`} aria-expanded={nomeando?.chave===c.chave} onClick={()=>nomeando?.chave===c.chave?fecharNome(c.chave):setNomeando({chave:c.chave,texto:c.nome??''})}>{c.nome?'Renomear':'Dar nome'}</Botao>
      <Botao type="button" tamanho="sm" variante="secundario" aria-label={`Duplicar ${c.rotulo}`} onClick={()=>duplicar(c)} disabled={cenarios.length>=LIMITE_CENARIOS_RASCUNHO||ocupado?.startsWith('aplicar:')}>Duplicar</Botao>
      <Botao type="button" tamanho="sm" variante="secundario" aria-label={`Remover ${c.rotulo}`} onClick={()=>remover(c)} disabled={ocupado?.startsWith('aplicar:')}>Remover cenário</Botao>
      </div>
     </div>
    </li>;})}
  </ul>
  {linhasOriginal?<>
   {cenarios.length>1?<div className="grid gap-1 text-sm sm:hidden"><label htmlFor={`${id}-exibida`}>Cenário exibido</label>
    <Selecao id={`${id}-exibida`} value={exibida} onChange={e=>setSelecionada(e.target.value)}>{cenarios.map(c=><option key={c.chave} value={c.chave}>{nomeCenario(c)}</option>)}</Selecao></div>:null}
   {/* Na tela estreita as alterações saem do cabeçalho da coluna, que ficava com cinco linhas (NUX-B-02). */}
   <p className="text-xs text-texto-suave sm:hidden" data-alteracoes-exibidas="true">{cenarios.filter(c=>c.chave===exibida).map(c=>`${nomeCenario(c)}: ${c.alteracoes.map(a=>a.literal).join('; ')}`)}</p>
   <AjudaInterpretacaoMicronutrientes ajuda={ajuda}/>
   {refsOriginal?<AvisosReferencias referencias={refsOriginal} pacienteId={pacienteId} desabilitado={Boolean(ocupado)||Boolean(bloqueio)} aoConferir={()=>{const alvo=cenarios.filter(c=>!c.conflito);if(alvo.length)void calcular(alvo);}}/>:null}
   {/* Na tela estreita a tabela mostra um cenário por vez: o resumo põe todos lado a lado (NUX-B-6). */}
   {calculados.length>1?<div className="grid gap-1 text-sm sm:hidden"><p id={`${id}-resumo`} className="font-medium">Resumo dos cenários</p>
    <ul aria-labelledby={`${id}-resumo`} className="grid gap-1">{calculados.map(c=><li key={c.chave} className="break-words rounded border border-linha p-2"><span className="font-semibold">{nomeCenario(c)}</span>{fresco(c)?'':' (desatualizado)'}
     {c.resultado!.alternativa.linhas.filter(l=>MACROS.has(l.codigo)).map(l=><span key={l.codigo} className="block text-xs">{l.rotulo}: {valor(l.depois,l.codigo)}{l.depois.valor===undefined?'':` ${l.unidade}`}{l.delta?` · ${diferenca(l)}`:''}</span>)}</li>)}</ul></div>:null}
   {refsOriginal?<NutrientesAcimaDoUl conjuntos={[{rotulo:'Rascunho salvo',referencias:refsOriginal},...cenarios.flatMap(c=>{const r=refsDe(c)?.referencias;return r?[{rotulo:nomeCenario(c),referencias:r}]:[];})]}/>:null}
   {tabela(l=>MACROS.has(l.codigo),'Energia e macronutrientes dos cenários')}
   <details className="grid gap-2"><summary className="min-h-11 cursor-pointer py-2 font-medium">Micronutrientes ({linhasOriginal.filter(l=>!MACROS.has(l.codigo)).length})</summary>
    {tabela(l=>!MACROS.has(l.codigo),'Micronutrientes dos cenários')}
   </details>
  </>:null}
 </section>;
}
