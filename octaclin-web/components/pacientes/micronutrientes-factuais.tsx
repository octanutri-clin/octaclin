'use client';
import {ConsultaTeorCatalogo} from './consulta-teor-catalogo';
import { RegistroAnaliseFactual } from './registro-analise-factual';
import {AjudaInterpretacaoMicronutrientes} from './ajuda-interpretacao-micronutrientes';
import { ContribuicoesMicronutrientes } from './contribuicoes-micronutrientes';
import { HistoricoMicronutrientesFactuais } from './historico-micronutrientes-factuais';
import { OrigemNutrienteFactual, OrigemNutrienteLinha, LEGENDA_ORIGEM_TABELA } from './origem-nutriente-factual';
import { useCallback, useEffect, useId, useState } from 'react';
import { analisarMicronutrientesPlanejados } from '@/lib/calculo-combinado-planos-api';
import { ErroApiPlanoAlimentar, type SelecaoCalculoLocal, type CalcularCombinadoEntradaApi } from '@/lib/plano-alimentar-api';
import { CAUSAS_COBERTURA_FACTUAL, filtrarMicronutrientesFactuais, resumirOrigemTabela, type AnaliseMicronutrientesFactual, type EstadoCoberturaFactual, type FiltrosMicronutrientesFactuais } from '@/lib/micronutrientes-factuais';
import { formatarNutrientePlano } from '@/lib/micronutrientes-plano';
import { montarConfirmacoesReferencias, respostasPacienteIniciais, situacaoRespostas } from '@/lib/referencias-dieteticas-factuais';
import { AvisosReferencias, CelulaReferencia, ComparacaoReferencias, DetalheReferencia, NutrientesAcimaDoUl } from './comparacao-referencias-factuais';
const ESTADOS: Record<EstadoCoberturaFactual,string> = {
  COMPLETO:'Dados completos', PARCIAL:'Dados parciais', DESCONHECIDO:'Composição desconhecida', INCOMPATIVEL:'Dados incompatíveis', INDISPONIVEL:'Cálculo indisponível'
};
const FILTROS_INICIAIS: FiltrosMicronutrientesFactuais = {grupo:'todos',cobertura:'todas',ordem:'nome',origem:'todas',referencia:'todos'};
interface Props { planosRegistro:SelecaoCalculoLocal[];  aoInvalidarLeitura:(status:number)=>void; nomesPlanos:Record<string,string>; pacienteId: string; entrada: CalcularCombinadoEntradaApi; chaveContexto: string; aoAtualizarSelecao: () => Promise<boolean>; atualizando: boolean; leituraPermitida: boolean }
export function MicronutrientesFactuais({planosRegistro,aoInvalidarLeitura,nomesPlanos,pacienteId,entrada,chaveContexto,aoAtualizarSelecao,atualizando,leituraPermitida}:Props) {
  const id=useId();
  const [revisaoHistorico,setRevisaoHistorico]=useState(0);
  const [aberta,setAberta]=useState(false),[tentativa,setTentativa]=useState(0);
  const [armazenado,setArmazenado]=useState<{chave:string;dados:AnaliseMicronutrientesFactual}|null>(null);
  const [falha,setFalha]=useState<{chave:string;mensagem:string;conflito:boolean}|null>(null);
  const [filtros,setFiltros]=useState<FiltrosMicronutrientesFactuais>(FILTROS_INICIAIS);
  const corpo=JSON.stringify(entrada);
  // Comparação com a DRI (T4a): respostas só em memória, por paciente (o componente é remontado ao trocar de paciente).
  // Só o "dia completo" depende da seleção; qualquer mudança nas respostas desativa até aplicar de novo.
  const [respostas,setRespostas]=useState(respostasPacienteIniciais);
  const [diaConfirmadoPara,setDiaConfirmadoPara]=useState<string|null>(null),[aplicadaPara,setAplicadaPara]=useState<string|null>(null);
  const chaveSelecao=JSON.stringify([corpo,chaveContexto]);
  const diaCompleto=diaConfirmadoPara===chaveSelecao;
  const ativa=aplicadaPara===chaveSelecao&&situacaoRespostas(respostas,diaCompleto).completo;
  const selecaoMudou=aplicadaPara!==null&&aplicadaPara!==chaveSelecao;
  const confirmacoes=ativa?montarConfirmacoesReferencias(respostas,true):undefined;
  const confirmacoesJson=confirmacoes?JSON.stringify(confirmacoes):'';
  const chave=JSON.stringify({pacienteId,corpo,chaveContexto,tentativa,confirmacoesJson});
  const invalidarDetalhe=useCallback((status:number)=>{
    setArmazenado(null);
    aoInvalidarLeitura(status);
    setFalha({chave,conflito:status===409,mensagem:status===409?'A publicação ou a ativação mudou. Atualize a seleção antes de tentar novamente.':'Não foi possível confirmar o acesso à seleção. Atualize e tente novamente.'});
  },[chave,aoInvalidarLeitura]);
  const dados=leituraPermitida&&armazenado?.chave===chave?armazenado.dados:null;
  const falhaAtual=leituraPermitida&&falha?.chave===chave?falha:null;
  const erro=falhaAtual?.mensagem;
  useEffect(()=>{
    if(!aberta||!leituraPermitida)return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>{
      void analisarMicronutrientesPlanejados(pacienteId,JSON.parse(corpo) as CalcularCombinadoEntradaApi,controller.signal,confirmacoesJson?JSON.parse(confirmacoesJson):undefined).then(dados=>{
        if(!controller.signal.aborted)setArmazenado({chave,dados});
      }).catch((e:unknown)=>{
        if(!controller.signal.aborted)setFalha({chave,conflito:e instanceof ErroApiPlanoAlimentar&&e.status===409,mensagem:e instanceof ErroApiPlanoAlimentar&&e.status===409
          ?'A publicação ou a ativação mudou. Atualize a seleção antes de tentar novamente.'
          :'Não foi possível carregar uma análise válida. Confira a seleção e tente novamente.'});
      });
    },300);
    return()=>{controller.abort();window.clearTimeout(timer);};
  },[aberta,pacienteId,corpo,chave,leituraPermitida,confirmacoesJson]);
  // Sem contexto elegível ninguém tem percentual: o filtro não aparece e também não esconde a tabela inteira.
  const comPercentual=Boolean(dados?.referencias?.contextoElegivel);
  const linhas=dados?filtrarMicronutrientesFactuais(dados.linhas,filtros,comPercentual?dados.referencias:undefined):[];
  const ordemPorPercentual=filtros.ordem==='percentual_menor'||filtros.ordem==='percentual_maior';
  return <section aria-label="Micronutrientes da seleção" className="grid min-w-0 gap-3 rounded-md border border-linha p-3">
    <button type="button" aria-expanded={aberta} aria-controls={id} className="min-h-11 text-left font-semibold text-primaria underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria" onClick={()=>{setAberta(!aberta);if(!aberta)setTentativa(v=>v+1);}}>
      {aberta?'Fechar micronutrientes e cobertura':'Ver micronutrientes e cobertura'}
    </button>
    <div id={id} hidden={!aberta}>
      {aberta?<div className="grid min-w-0 gap-3">
        <p className="text-sm text-texto-suave">Composição da seleção planejada, não do consumo real. Dados ausentes não equivalem a zero.</p>
        <p className="text-sm text-texto-suave">{ativa?'':'A comparação com referências (RDA, AI e UL) não foi solicitada. '}Cobertura informa presença de dados, não confiança científica.</p>
        <AjudaInterpretacaoMicronutrientes ajuda={dados?.ajuda} comparacaoAtiva={ativa}/>
        {leituraPermitida?<ComparacaoReferencias respostas={respostas} diaCompleto={diaCompleto} ativa={ativa} selecaoMudou={selecaoMudou} desabilitado={atualizando}
          aoMudarRespostas={r=>{setRespostas(r);setAplicadaPara(null);}} aoMudarDiaCompleto={v=>{setDiaConfirmadoPara(v?chaveSelecao:null);setAplicadaPara(null);}}
          aoAplicar={()=>setAplicadaPara(chaveSelecao)} aoDesativar={()=>setAplicadaPara(null)}/>:null}
        {!leituraPermitida?<p role="status">Resultado oculto: confira os avisos e atualize ou recalcule a seleção no painel acima.</p>:!dados&&!erro?<p role="status">Carregando composição e cobertura…</p>:null}
        {erro?<div className="grid gap-2"><p role="alert">{erro}</p>{ativa&&!falhaAtual?.conflito?<button type="button" className="min-h-11 text-left text-primaria underline" onClick={()=>setTentativa(v=>v+1)}>Tentar novamente</button>:null}{falhaAtual?.conflito?<button type="button" disabled={atualizando} className="min-h-11 text-left text-primaria underline" onClick={()=>{void aoAtualizarSelecao().then(sucesso=>{if(sucesso)setTentativa(v=>v+1);});}}>Atualizar seleção</button>:<button type="button" className="min-h-11 text-left text-primaria underline" onClick={()=>setTentativa(v=>v+1)}>Tentar novamente</button>}</div>:null}
        {dados?<>
          <p className="text-xs text-texto-suave">Análise factual em {new Date(dados.calculadoEm).toLocaleString('pt-BR')}. {dados.linhas[0]?.contagens.incluidos===0?'Nenhum alimento ativo incluído.':null}</p>
          {dados.referencias?<AvisosReferencias referencias={dados.referencias} pacienteId={pacienteId} desabilitado={atualizando} aoConferir={()=>setTentativa(v=>v+1)}/>:null}
          {dados.referencias?<NutrientesAcimaDoUl conjuntos={[{referencias:dados.referencias}]}/>:null}
          <div className="grid gap-2 sm:grid-cols-3">
            <label className="grid gap-1 text-sm">Grupo de nutrientes<select value={filtros.grupo} onChange={e=>setFiltros(v=>({...v,grupo:e.target.value as FiltrosMicronutrientesFactuais['grupo']}))} className="min-h-11 min-w-0 rounded border border-linha bg-white px-2"><option value="todos">Vitaminas e minerais</option><option value="vitaminas">Vitaminas</option><option value="minerais">Minerais</option></select></label>
            <label className="grid gap-1 text-sm">Cobertura dos dados<select value={filtros.cobertura} onChange={e=>setFiltros(v=>({...v,cobertura:e.target.value as FiltrosMicronutrientesFactuais['cobertura']}))} className="min-h-11 min-w-0 rounded border border-linha bg-white px-2"><option value="todas">Todas as coberturas</option>{Object.entries(ESTADOS).map(([valor,rotulo])=><option key={valor} value={valor}>{rotulo}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Ordenar nutrientes<select value={ordemPorPercentual&&!comPercentual?'nome':filtros.ordem} onChange={e=>setFiltros(v=>({...v,ordem:e.target.value as FiltrosMicronutrientesFactuais['ordem']}))} className="min-h-11 min-w-0 rounded border border-linha bg-white px-2"><option value="nome">Nome</option><option value="quantidade">Quantidade por unidade</option><option value="cobertura">Cobertura</option>{comPercentual?<><option value="percentual_menor">% da referência, do menor ao maior</option><option value="percentual_maior">% da referência, do maior ao menor</option></>:null}</select></label>
            {comPercentual?<label className="grid gap-1 text-sm">Comparação com a referência<select value={filtros.referencia??'todos'} onChange={e=>setFiltros(v=>({...v,referencia:e.target.value as NonNullable<FiltrosMicronutrientesFactuais['referencia']>}))} className="min-h-11 min-w-0 rounded border border-linha bg-white px-2"><option value="todos">Todos os nutrientes</option><option value="comparaveis">Só os que têm % da RDA ou AI</option></select></label>:null}
            {dados.linhas.some(l=>l.origem)?<label className="grid gap-1 text-sm">Origem dos dados<select value={filtros.origem??'todas'} onChange={e=>setFiltros(v=>({...v,origem:e.target.value as NonNullable<FiltrosMicronutrientesFactuais['origem']>}))} className="min-h-11 min-w-0 rounded border border-linha bg-white px-2"><option value="todas">Todas as origens</option><option value="entrada_manual">Com entrada manual</option><option value="atencao">Com origem a conferir</option></select></label>:null}
          </div>
          <div className="flex flex-wrap items-center gap-3 text-sm"><p role="status">{linhas.length} de {dados.linhas.length} nutrientes exibidos.</p><button type="button" className="min-h-11 text-primaria underline" onClick={()=>setFiltros(FILTROS_INICIAIS)}>Limpar filtros</button></div>
          {comPercentual&&ordemPorPercentual?<p className="text-xs text-texto-suave">Nutrientes sem % da RDA ou AI vêm por último. A ordem não indica adequação nutricional.</p>:null}
          {filtros.ordem==='quantidade'?<p className="text-xs text-texto-suave">Quantidades agrupadas por unidade; dados sem valor vêm por último. A ordem não indica adequação nutricional.</p>:null}
          {resumirOrigemTabela(dados.linhas)?(()=>{const r=resumirOrigemTabela(dados.linhas)!;return <div className="grid gap-0.5 text-sm" data-origem-resumo="true">
            <p className="font-medium">{r.entradaManual>0?`Entrada manual em ${r.entradaManual} de ${r.total} nutrientes.`:'Nenhum nutriente com entrada manual.'}</p>
            {r.atencao>0?<p className="font-medium">{`Origem a conferir (sem origem documentada ou fonte não catalogada) em ${r.atencao} de ${r.total} nutrientes.`}</p>:null}
          </div>;})():null}
          {dados.linhas.some(l=>l.origem)?<p className="text-sm">{LEGENDA_ORIGEM_TABELA}</p>:null}
          <div tabIndex={0} role="region" aria-label="Tabela de micronutrientes, role horizontalmente se necessário" className="max-w-full overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria">
            <table className="w-full min-w-[38rem] border-collapse text-left text-sm">
              <caption className="sr-only">Quantidades conhecidas e cobertura da seleção de planos publicados</caption>
              <thead><tr>{['Nutriente','Quantidade conhecida','Cobertura e detalhes',ativa?'Referência (total planejado do dia)':'Referência'].map(c=><th key={c} scope="col" className="border-b border-linha p-2 align-top">{c}</th>)}</tr></thead>
              <tbody>{linhas.map(l=><tr key={l.codigo}>
                <th scope="row" className="border-b border-linha p-2 align-top font-medium">{l.rotulo}</th>
                <td className="border-b border-linha p-2 align-top tabular-nums">{l.valor===undefined?'—':`${formatarNutrientePlano(l.codigo,l.valor)} ${l.unidade}${l.estado==='COMPLETO'?'':' contabilizados'}`}{l.valor!==undefined&&l.estado!=='COMPLETO'?<p className="text-xs text-texto-suave">total real desconhecido</p>:null}</td>
                <td className="border-b border-linha p-2 align-top"><p>{ESTADOS[l.estado]}</p><p className="text-xs text-texto-suave">{l.contagens.conhecidos}/{l.contagens.incluidos} alimentos com composição conhecida</p><OrigemNutrienteLinha origem={l.origem}/><details><summary className="min-h-11 cursor-pointer py-2 text-primaria underline">Detalhes de {l.rotulo}</summary><p>Sem composição: {l.contagens.semComposicao}. Incompatíveis: {l.contagens.incompativeis}. Não resolvidos: {l.contagens.naoResolvidos}.</p>{l.causas.length?<ul>{l.causas.map(c=><li key={c.codigo}>{CAUSAS_COBERTURA_FACTUAL[c.codigo]}: {c.quantidade}</li>)}</ul>:<p>Todos os alimentos incluídos possuem composição conhecida para este nutriente.</p>}<OrigemNutrienteFactual origem={l.origem} rotulo={l.rotulo}/><DetalheReferencia comparacao={dados.referencias?.nutrientes[l.codigo]}/></details><ContribuicoesMicronutrientes key={chave+':'+l.codigo} pacienteId={pacienteId} entrada={entrada} linha={l} nomesPlanos={nomesPlanos} aoInvalidar={invalidarDetalhe} /></td>
                <td className="border-b border-linha p-2 align-top"><CelulaReferencia codigo={l.codigo} ativa={ativa} comparacao={dados.referencias?.nutrientes[l.codigo]}/></td>
              </tr>)}</tbody>
            </table>
          </div>
          {!linhas.length?<p>Nenhum nutriente corresponde aos filtros.</p>:null}
        </>:null}
      </div>:null}
    </div>
    <ConsultaTeorCatalogo key={JSON.stringify([pacienteId,chaveContexto,leituraPermitida])} permitido={leituraPermitida} aoInvalidar={invalidarDetalhe}/>
    <RegistroAnaliseFactual key={pacienteId} pacienteId={pacienteId} planos={planosRegistro} contexto={chaveContexto} permitido={leituraPermitida} confirmacoesDaComparacao={confirmacoes} aoSalvar={()=>setRevisaoHistorico(v=>v+1)} aoInvalidar={invalidarDetalhe}/>
    <HistoricoMicronutrientesFactuais key={`${revisaoHistorico}:${pacienteId}:${leituraPermitida?'leitura':'bloqueado'}`} pacienteId={pacienteId} nomesPlanos={nomesPlanos} leituraPermitida={leituraPermitida} aoInvalidar={invalidarDetalhe}/>
  </section>;
}
