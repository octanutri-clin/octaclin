'use client';
import {useEffect,useId,useLayoutEffect,useRef,useState} from 'react';
import {Botao} from '@/components/ui/botao';
import {Campo,Selecao} from '@/components/ui/campo';
import {Modal} from '@/components/ui/modal';
import {buscarAlimentosPlanoAlimentar,type AlimentoComposicaoApi} from '@/lib/plano-alimentar-api';
import {preverMicronutrientesPlano,type PedidoPreviaMicronutrientes,type PreviaMicronutrientes} from '@/lib/previa-micronutrientes-plano';
import {ConsultaTeorCatalogo} from './consulta-teor-catalogo';
import {CAMPOS_MICRONUTRIENTES_PLANO} from '@/lib/micronutrientes-plano';
import {ComparacaoPreviaAlimentar} from './comparacao-previa-alimentar';
import type {OperacaoCenario} from '@/lib/cenarios-rascunho';
/** Resultado de "Adicionar como cenário": rótulo dado pelo editor ou motivo da recusa. */
export type ResultadoAdicionarCenario={ok:true;rotulo:string}|{ok:false;motivo:string};
interface Props {
 pacienteId:string;planoId:string;contexto:string;descricao:string;refeicaoNome:string;
 pedido:PedidoPreviaMicronutrientes;/** O item usa medida caseira: o texto do cenário mostra a medida, além dos gramas. */medidaCaseira?:boolean;podeEditar:boolean;bloqueio?:string;
 conferirBase:()=>boolean;
 aoConfirmar:(p:PedidoPreviaMicronutrientes,fingerprint:string,signal:AbortSignal)=>Promise<boolean>;
 aoInvalidar:(status:number)=>void;
 /** M12-2: entrada para a comparação de cenários; ausente, o botão não aparece. */
 aoAdicionarCenario?:(operacao:OperacaoCenario,literal:string,destino?:string)=>ResultadoAdicionarCenario;
 cenariosCheios?:boolean;
 /** Leva ao painel "Comparar cenários" depois de fechar o diálogo. */
 aoVerCenarios?:()=>void;
 /** M12-3: cenários com menos de quatro alterações, que podem receber esta alteração. */
 cenariosReceptores?:{chave:string;rotulo:string;titulo:string;resumo:string}[];
}
function numero(v:string){return /^\d+(?:[.,]\d{1,3})?$/.test(v.trim())?Number(v.trim().replace(',','.')):NaN;}
export function PreviaAlteracaoAlimentar({pacienteId,planoId,contexto,descricao,refeicaoNome,pedido,medidaCaseira,podeEditar,bloqueio,conferirBase,aoConfirmar,aoInvalidar,aoAdicionarCenario,cenariosCheios,cenariosReceptores,aoVerCenarios}:Props){
 const id=useId();
 const [aberto,setAberto]=useState(false),[tipo,setTipo]=useState<'definir_porcao_manual'|'substituir_catalogo'>('definir_porcao_manual');
 const [gramas,setGramas]=useState(String(pedido.operacao.porcaoGramas).replace('.',',')),[quantidade,setQuantidade]=useState(String(pedido.operacao.quantidade).replace('.',',')),[unidade,setUnidade]=useState(pedido.operacao.unidade);
 const [busca,setBusca]=useState(''),[resultados,setResultados]=useState<AlimentoComposicaoApi[]>([]),[alimento,setAlimento]=useState<Pick<AlimentoComposicaoApi,'id'|'nome'|'preparacao'>|null>(null);
 const [origemConsulta,setOrigemConsulta]=useState<{fonte:string;nutriente:string;porcao:number}|null>(null);
 const [previa,setPrevia]=useState<{dados:PreviaMicronutrientes;pedido:PedidoPreviaMicronutrientes}|null>(null),[erro,setErro]=useState<string|null>(null),[cenarioAdicionado,setCenarioAdicionado]=useState<string|null>(null),[ocupado,setOcupado]=useState<'previa'|'confirmando'|null>(null);
 const controle=useRef<AbortController|null>(null),geracao=useRef(0),pesoPropostoRef=useRef<HTMLInputElement|null>(null);
 const podeRef=useRef(podeEditar);useLayoutEffect(()=>{podeRef.current=podeEditar;});
 function invalidar(){geracao.current++;controle.current?.abort();controle.current=null;setPrevia(null);setOcupado(null);}
 function fechar(){if(ocupado==='confirmando')return;invalidar();setErro(null);setAberto(false);}
 useEffect(()=>()=>{geracao.current++;controle.current?.abort();},[contexto]);
 useEffect(()=>{if(!aberto||tipo!=='substituir_catalogo'||busca.trim().length<2)return;
  const c=new AbortController();const t=setTimeout(()=>{void buscarAlimentosPlanoAlimentar(pacienteId,{busca:busca.trim(),pagina:1,limite:20},c.signal).then(r=>{if(!c.signal.aborted)setResultados(r.itens);}).catch(()=>{if(!c.signal.aborted)setErro('Não foi possível consultar o catálogo.');});},350);
  return()=>{clearTimeout(t);c.abort();};
 },[aberto,tipo,busca,pacienteId]);
 function alterar(tarefa:()=>void){invalidar();setErro(null);setCenarioAdicionado(null);setOrigemConsulta(null);tarefa();}
 function montarPedido():PedidoPreviaMicronutrientes|null{
  const q=numero(quantidade),g=numero(gramas);
  if(!Number.isFinite(q)||!Number.isFinite(g)||q<0.001||g<0.001||q>10000||g>10000||!unidade.trim()||unidade.length>40||(tipo==='substituir_catalogo'&&!alimento)) {setErro('Informe quantidade e peso entre 0,001 e 10.000, com até três casas decimais, uma unidade e o alimento de destino.');return null;}
  return {...pedido,operacao:{...pedido.operacao,tipo,quantidade:q,porcaoGramas:g,unidade:unidade.trim(),...(tipo==='substituir_catalogo'?{alimentoComposicaoId:alimento!.id}:{})}};
 }
 function adicionarCenario(destino?:string){
  if(!aoAdicionarCenario||(cenariosCheios&&!destino)||!podeRef.current||bloqueio||ocupado)return;
  setErro(null);setCenarioAdicionado(null);
  const p=montarPedido();if(!p)return;
  const f=(v:number)=>new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(v);
  // NUX-07: "2 colheres de sopa (30 g)" quando há medida; em gramas puros, o peso basta.
  const porcao=(o:{quantidade:number;unidade:string;porcaoGramas:number},medida:boolean)=>medida&&!/^g(ramas?)?$/i.test(o.unidade.trim())?`${f(o.quantidade)} ${o.unidade.trim()} (${f(o.porcaoGramas)} g)`:`${f(o.porcaoGramas)} g`;
  const mudouUnidade=p.operacao.unidade!==pedido.operacao.unidade;
  const literal=p.operacao.tipo==='substituir_catalogo'
   ?`${refeicaoNome}: ${descricao} → ${alimento!.nome}${alimento!.preparacao?` · ${alimento!.preparacao}`:''} ${porcao(p.operacao,mudouUnidade)}`
   :`${refeicaoNome}: ${descricao} ${porcao(pedido.operacao,Boolean(medidaCaseira))} → ${porcao(p.operacao,Boolean(medidaCaseira)||mudouUnidade)}`;
  const r=aoAdicionarCenario(p.operacao,literal,destino);
  if(r.ok)setCenarioAdicionado(destino?`Alteração adicionada ao ${r.rotulo}. Recalcule no painel “Comparar cenários” do editor.`:`${r.rotulo} adicionado. Compare no painel “Comparar cenários” do editor.`);else setErro(r.motivo);
 }
 async function calcular(){
  if(!podeRef.current||bloqueio||!conferirBase())return;
  invalidar();setErro(null);setCenarioAdicionado(null);
  const p=montarPedido();if(!p)return;
  const c=new AbortController();controle.current=c;const seq=++geracao.current;setOcupado('previa');
  try{const dados=await preverMicronutrientesPlano(pacienteId,planoId,p,c.signal);if(!c.signal.aborted&&seq===geracao.current&&podeRef.current)setPrevia({dados,pedido:p});}
  catch(e){if(!c.signal.aborted&&seq===geracao.current){setErro('Não foi possível conferir a prévia. Confira o acesso, os dados de composição, a fonte e a versão salva antes de tentar novamente.');const status=typeof e==='object'&&e?Reflect.get(e,'status'):0;if([401,403,404,409].includes(status))aoInvalidar(status);}}
  finally{if(seq===geracao.current)setOcupado(null);}
 }
 async function confirmar(){
  if(!previa||ocupado||bloqueio||!podeRef.current||!conferirBase())return;
  // Comando confirmado pertence ao pai e ao dreno PA07. Desmontar a prévia
  // não cancela o transporte nem promete desfazer a gravação recebida.
  const c=new AbortController();const seq=++geracao.current;setOcupado('confirmando');setErro(null);
  try{const salvo=await aoConfirmar(previa.pedido,previa.dados.fingerprint,c.signal);if(!c.signal.aborted&&seq===geracao.current){if(salvo){setPrevia(null);setAberto(false);}else{setPrevia(null);setErro('A alteração não foi confirmada. Confira o rascunho antes de simular novamente.');}}}
  catch{if(!c.signal.aborted&&seq===geracao.current){setPrevia(null);setErro('A confirmação não pôde ser concluída. Confira o rascunho antes de tentar novamente.');}}
  finally{if(seq===geracao.current)setOcupado(null);}
 }
 return <div className="grid gap-1">
  <Botao type="button" variante="secundario" tamanho="sm" disabled={!podeEditar||Boolean(bloqueio)} aria-label={`Simular alteração de ${descricao}`} onClick={()=>{invalidar();setErro(null);setAberto(true);}}>Simular alteração</Botao>
  {bloqueio?<p className="text-xs text-texto-suave">{bloqueio}</p>:null}
  <Modal aberto={aberto&&podeEditar} aoFechar={fechar} titulo="Simular alteração alimentar" descricao="Compare a alimentação planejada antes de confirmar. A simulação não altera o plano." className="max-w-3xl">
   <div className="grid min-w-0 gap-3">
    {bloqueio?<p role="status" className="text-sm">{bloqueio}</p>:null}
    <p className="text-sm">{refeicaoNome} · Origem: {descricao} · Rascunho salvo, revisão {pedido.rascunhoRevisaoEsperada}.</p>
    <p className="text-sm">Porção atual: {new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(pedido.operacao.quantidade)} {pedido.operacao.unidade} · {new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(pedido.operacao.porcaoGramas)} g.</p>
    <fieldset disabled={ocupado==='confirmando'} className="grid gap-3">
     <div className="grid gap-1 text-sm"><label htmlFor={`${id}-tipo`}>Operação</label><Selecao id={`${id}-tipo`} value={tipo} onChange={e=>alterar(()=>{setTipo(e.target.value as typeof tipo);setResultados([]);})}><option value="definir_porcao_manual">Alterar porção em gramas</option><option value="substituir_catalogo">Trocar por alimento do catálogo</option></Selecao></div>
     {tipo==='substituir_catalogo'?<div className="grid gap-2">
      <label className="grid gap-1 text-sm">Buscar alimento de destino<Campo value={busca} onChange={e=>alterar(()=>{setBusca(e.target.value);setResultados([]);setAlimento(null);})} maxLength={100}/></label>
      <p className="text-xs text-texto-suave">Até 20 resultados por busca. Confira o preparo e a fonte; refine o nome para localizar outros alimentos.</p>
      <ul className="grid gap-1">{resultados.map(a=><li key={a.id}><Botao type="button" variante="secundario" disabled={!a.disponivelParaCalculo} onClick={()=>alterar(()=>{setAlimento(a);setResultados([]);})}>{a.nome}{a.preparacao?` · ${a.preparacao}`:''}{a.fonte?` · ${a.fonte.nome} ${a.fonte.versao}`:''}</Botao></li>)}</ul>
      <ConsultaTeorCatalogo key={JSON.stringify([contexto,pedido.rascunhoIdEsperado,pedido.rascunhoRevisaoEsperada,podeEditar,bloqueio,ocupado])} permitido={podeEditar&&!bloqueio&&!ocupado} aoInvalidar={aoInvalidar} aoSelecionar={(item,consulta)=>{
       if(item.nutriente.estado!=='conhecido'||!podeRef.current||bloqueio||ocupado||!conferirBase())return;
       alterar(()=>{setAlimento({id:item.alimento.id,nome:item.alimento.nome,preparacao:item.alimento.preparacao});const peso=String(consulta.porcaoGramas).replace('.',',');setQuantidade(peso);setUnidade('g');setGramas(peso);setOrigemConsulta({fonte:`${item.fonte.baseCodigo} · ${item.fonte.codigo} · ${item.fonte.versao}`,nutriente:CAMPOS_MICRONUTRIENTES_PLANO.find(n=>n.codigo===consulta.codigo)!.rotulo,porcao:consulta.porcaoGramas});});pesoPropostoRef.current?.focus();
      }}/>
      {origemConsulta?<p role="status" className="text-sm">Consulta usada para preencher a proposta: {origemConsulta.nutriente} · {new Intl.NumberFormat('pt-BR',{maximumFractionDigits:3}).format(origemConsulta.porcao)} g · {origemConsulta.fonte}. A seleção não calcula equivalência nem verifica alergias. Calcule a prévia para conferir os dados resolvidos novamente; o plano ainda não foi alterado.</p>:null}
      {alimento?<p className="text-sm">Destino: {alimento.nome}{alimento.preparacao?` · ${alimento.preparacao}`:''}</p>:null}
     </div>:null}
     <div className="grid gap-3 sm:grid-cols-3">
      <label className="grid gap-1 text-sm">Quantidade proposta<Campo inputMode="decimal" value={quantidade} onChange={e=>alterar(()=>setQuantidade(e.target.value))} maxLength={16}/></label>
      <label className="grid gap-1 text-sm">Unidade proposta<Campo value={unidade} onChange={e=>alterar(()=>setUnidade(e.target.value))} maxLength={40}/></label>
      <label className="grid gap-1 text-sm">Peso proposto (g)<Campo ref={pesoPropostoRef} inputMode="decimal" value={gramas} onChange={e=>alterar(()=>setGramas(e.target.value))} maxLength={16}/></label>
     </div>
     <p className="text-xs text-texto-suave">Peso em gramas explícito. Esta operação desvincula a medida caseira do item; não calcula conversões automaticamente.</p>
     <div className="flex flex-wrap gap-2">
      <Botao type="button" onClick={()=>void calcular()} disabled={Boolean(ocupado)||Boolean(bloqueio)}>{ocupado==='previa'?'Calculando prévia…':'Calcular prévia'}</Botao>
      {aoAdicionarCenario?<Botao type="button" variante="secundario" onClick={()=>adicionarCenario()} disabled={Boolean(ocupado)||Boolean(bloqueio)||cenariosCheios} aria-describedby={cenariosCheios?`${id}-limite`:undefined}>Adicionar como cenário</Botao>:null}
      {aoAdicionarCenario?cenariosReceptores?.map(a=><Botao key={a.chave} type="button" variante="secundario" onClick={()=>adicionarCenario(a.chave)} disabled={Boolean(ocupado)||Boolean(bloqueio)}>Adicionar ao {a.rotulo}</Botao>):null}
     </div>
     {aoAdicionarCenario&&cenariosReceptores?.length?<ul className="grid gap-1 text-xs text-texto-suave" aria-label="Conteúdo dos cenários">{cenariosReceptores.map(a=><li key={a.chave} className="break-words">{a.titulo}: {a.resumo}</li>)}</ul>:null}
     {aoAdicionarCenario&&cenariosCheios?<p id={`${id}-limite`} className="text-xs text-texto-suave">{cenariosReceptores?.length?'Limite de três cenários atingido. Remova um cenário ou junte esta alteração a um cenário existente.':'Limite de três cenários atingido. Remova um cenário no painel “Comparar cenários” para adicionar outro.'}</p>:null}
    </fieldset>
    {erro?<p role="alert" className="text-sm">{erro}</p>:null}
    {cenarioAdicionado?<div className="flex flex-wrap items-center gap-2"><p role="status" className="text-sm">{cenarioAdicionado}</p>{aoVerCenarios?<Botao type="button" tamanho="sm" variante="secundario" onClick={()=>{fechar();aoVerCenarios();}}>Ver comparação</Botao>:null}</div>:null}
    {previa&&!bloqueio?<>
     <p className="text-sm">Proposta: {quantidade} {unidade} · {gramas} g{alimento&&tipo==='substituir_catalogo'?` de ${alimento.nome}`:''}. Apenas refeições e plano ativos entram nos totais.</p>
     <ComparacaoPreviaAlimentar dados={previa.dados}/>
     <Botao type="button" onClick={()=>void confirmar()} disabled={Boolean(ocupado)||Boolean(bloqueio)}>Confirmar alteração no rascunho</Botao>
    </>:null}
    {ocupado==='confirmando'?<p role="status">Confirmando e conferindo o rascunho. Aguarde antes de sair.</p>:null}
    <Botao type="button" variante="secundario" onClick={fechar} disabled={ocupado==='confirmando'}>Cancelar</Botao>
   </div>
  </Modal>
 </div>;
}
