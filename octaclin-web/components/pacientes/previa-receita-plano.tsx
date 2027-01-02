'use client';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {Botao} from '@/components/ui/botao';
import {preverMicronutrientesPlano,type PedidoPreviaReceita,type PreviaMicronutrientes} from '@/lib/previa-micronutrientes-plano';
import {ComparacaoPreviaAlimentar} from './comparacao-previa-alimentar';
import type {OperacaoCenario} from '@/lib/cenarios-rascunho';
import type {ResultadoAdicionarCenario} from './previa-alteracao-alimentar';
interface Props {
 pacienteId:string;planoId:string;contexto:string;receitaNome:string;refeicaoNome:string;/** Peso dos ingredientes para as porções pedidas; ausente quando algum peso não é conhecido. */gramas?:number;pedido:PedidoPreviaReceita;
 podeEditar:boolean;bloqueio?:string;conferirBase:()=>boolean;
 aoConfirmar:(p:PedidoPreviaReceita,fingerprint:string,signal:AbortSignal)=>Promise<boolean>;
 aoInvalidar:(status:number)=>void;
 aoAdicionarCenario?:(operacao:OperacaoCenario,literal:string,destino?:string)=>ResultadoAdicionarCenario;cenariosCheios?:boolean;
 /** Leva ao painel "Comparar cenários" depois de fechar o diálogo. */
 aoVerCenarios?:()=>void;
 /** M12-3: cenários com menos de quatro alterações, que podem receber esta alteração. */
 cenariosReceptores?:{chave:string;rotulo:string;titulo:string;resumo:string}[];
 aoAtivar:(ativo:boolean)=>void;aoConfirmando:(confirmando:boolean)=>void;aoConcluir:()=>void;
}
export function PreviaReceitaPlano({pacienteId,planoId,contexto,receitaNome,refeicaoNome,gramas,pedido,podeEditar,bloqueio,conferirBase,aoConfirmar,aoInvalidar,aoAdicionarCenario,cenariosCheios,cenariosReceptores,aoVerCenarios,aoAtivar,aoConfirmando,aoConcluir}:Props){
 const [dados,setDados]=useState<PreviaMicronutrientes|null>(null),[erro,setErro]=useState<string|null>(null),[cenarioAdicionado,setCenarioAdicionado]=useState<string|null>(null),[ocupado,setOcupado]=useState<'previa'|'confirmando'|null>(null);
 const controle=useRef<AbortController|null>(null),geracao=useRef(0),podeRef=useRef(podeEditar);
 useLayoutEffect(()=>{podeRef.current=podeEditar;});
 useEffect(()=>()=>{geracao.current++;controle.current?.abort();},[contexto]);
 function descartar(){if(ocupado==='confirmando')return;geracao.current++;controle.current?.abort();controle.current=null;setDados(null);setErro(null);setOcupado(null);aoAtivar(false);}
 function adicionarCenario(destino?:string){
  if(!aoAdicionarCenario||(cenariosCheios&&!destino)||ocupado||bloqueio||!podeRef.current)return;
  setErro(null);setCenarioAdicionado(null);
  const literal=`${refeicaoNome}: + ${receitaNome}, ${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(pedido.operacao.porcoesDesejadas)} ${pedido.operacao.porcoesDesejadas===1?'porção':'porções'}${gramas===undefined?'':` (${new Intl.NumberFormat('pt-BR',{maximumFractionDigits:1}).format(gramas)} g de ingredientes)`}`;
  const r=aoAdicionarCenario(pedido.operacao,literal,destino);
  if(r.ok)setCenarioAdicionado(destino?`Alteração adicionada ao ${r.rotulo}. Recalcule no painel “Comparar cenários” do editor.`:`${r.rotulo} adicionado. Compare no painel “Comparar cenários” do editor.`);else setErro(r.motivo);
 }
 async function calcular(){
  if(ocupado||bloqueio||!podeRef.current||!conferirBase())return;
  const c=new AbortController();controle.current?.abort();controle.current=c;const seq=++geracao.current;
  setDados(null);setErro(null);setOcupado('previa');aoAtivar(true);
  try{const r=await preverMicronutrientesPlano(pacienteId,planoId,pedido,c.signal);if(!c.signal.aborted&&seq===geracao.current&&podeRef.current&&conferirBase())setDados(r);}
  catch(e){if(!c.signal.aborted&&seq===geracao.current){setErro('Não foi possível conferir o impacto. Confira o acesso, a receita e a versão salva antes de tentar novamente.');const status=typeof e==='object'&&e?Reflect.get(e,'status'):0;if([401,403,404,409].includes(status))aoInvalidar(status);}}
  finally{if(seq===geracao.current)setOcupado(null);}
 }
 async function confirmar(){
  if(!dados||ocupado||bloqueio||!podeRef.current||!conferirBase())return;
  // O pai mantém comando e dreno PA07; fechar/desmontar não cancela gravação recebida.
  const c=new AbortController();const seq=++geracao.current;setOcupado('confirmando');setErro(null);aoConfirmando(true);
  try{const salvo=await aoConfirmar(pedido,dados.fingerprint,c.signal);if(salvo)aoConcluir();else if(seq===geracao.current){setDados(null);setErro('O impacto não foi confirmado. Confira o rascunho antes de simular novamente.');}}
  catch{if(seq===geracao.current){setDados(null);setErro('Não foi possível confirmar a inserção. Confira o rascunho antes de tentar novamente.');}}
  finally{aoConfirmando(false);if(seq===geracao.current)setOcupado(null);}
 }
 return <section aria-label="Impacto da receita no planejamento" className="grid min-w-0 gap-3 border-t border-linha pt-3">
  <h3 className="font-semibold">Impacto no rascunho salvo</h3>
  <p className="text-sm">{receitaNome} · versão {pedido.operacao.receitaVersaoEsperada} · {new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(pedido.operacao.porcoesDesejadas)} porções · destino: {refeicaoNome}.</p>
  <p className="text-xs text-texto-suave">A comparação acrescenta a receita uma vez às refeições ativas. A biblioteca é preservada; a publicação exige outra confirmação.</p>
  {bloqueio?<p role="status" className="text-sm">{bloqueio}</p>:null}
  {!podeEditar?<p role="status" className="text-sm">Retome a edição nesta aba antes de simular.</p>:null}
  <div className="flex flex-wrap gap-2">
   <Botao type="button" variante="secundario" onClick={()=>void calcular()} disabled={!podeEditar||Boolean(bloqueio)||Boolean(ocupado)}>Calcular impacto no rascunho</Botao>
   {aoAdicionarCenario?<Botao type="button" variante="secundario" onClick={()=>adicionarCenario()} disabled={!podeEditar||Boolean(bloqueio)||Boolean(ocupado)||cenariosCheios}>Adicionar como cenário</Botao>:null}
   {aoAdicionarCenario?cenariosReceptores?.map(a=><Botao key={a.chave} type="button" variante="secundario" onClick={()=>adicionarCenario(a.chave)} disabled={!podeEditar||Boolean(bloqueio)||Boolean(ocupado)}>Adicionar ao {a.rotulo}</Botao>):null}
  </div>
  {aoAdicionarCenario&&cenariosReceptores?.length?<ul className="grid gap-1 text-xs text-texto-suave" aria-label="Conteúdo dos cenários">{cenariosReceptores.map(a=><li key={a.chave} className="break-words">{a.titulo}: {a.resumo}</li>)}</ul>:null}
  {aoAdicionarCenario&&cenariosCheios?<p className="text-xs text-texto-suave">{cenariosReceptores?.length?'Limite de três cenários atingido. Remova um cenário ou junte esta alteração a um cenário existente.':'Limite de três cenários atingido. Remova um cenário no painel “Comparar cenários” para adicionar outro.'}</p>:null}
  {cenarioAdicionado?<div className="flex flex-wrap items-center gap-2"><p role="status" className="text-sm">{cenarioAdicionado}</p>{aoVerCenarios?<Botao type="button" tamanho="sm" variante="secundario" onClick={()=>{descartar();aoConcluir();aoVerCenarios();}}>Ver comparação</Botao>:null}</div>:null}
  {ocupado?<p role="status">{ocupado==='previa'?'Calculando impacto…':'Confirmando a inserção. Aguarde antes de sair.'}</p>:null}
  {erro?<p role="alert" className="text-sm">{erro}</p>:null}
  {dados&&!bloqueio&&podeEditar?<><ComparacaoPreviaAlimentar dados={dados}/><Botao type="button" onClick={()=>void confirmar()} disabled={Boolean(ocupado)}>Confirmar impacto e inserir no rascunho</Botao></>:null}
  <Botao type="button" variante="secundario" onClick={descartar} disabled={ocupado==='confirmando'}>Descartar comparação</Botao>
 </section>;
}
