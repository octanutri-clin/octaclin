'use client';

/** Um item da refeição com as alternativas e as equivalências. */
import { type ReactNode, useState } from 'react';
import { ArrowDown, ArrowUp, Plus } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Campo, Rotulo } from '@/components/ui/campo';
import { ModalConfirmacao } from '@/components/ui/modal';
import type { DocumentoEdicaoPlano } from '@/lib/edicao-plano';
import { AplicarGrupoSubstituicoes } from '@/components/pacientes/aplicar-grupo-substituicoes';
import { PainelEquivalenciaNutriente } from '@/components/pacientes/painel-equivalencia-nutriente';
import type { IntencaoEquivalenciaEdicao, EquivalenciaAplicadaApi } from '@/lib/equivalencias-plano-api';
import type { AlternativaAplicadaGrupo } from '@/lib/aplicacao-grupo-substituicoes';
import { type ItemFormulario, novaAlternativa, mover } from './formulario-plano-alimentar';
import { EditorAlimento } from './editor-alimento-plano';

export interface EditorItemProps {
  ferramentaPrevia?: ReactNode;
  pacienteId: string;
  planoId: string;
  contextoEdicao: string;
  podeEditar: boolean;
  item: ItemFormulario;
  resumo?: ItemFormulario;
  indice: number;
  total: number;
  aoAlterar: (item: ItemFormulario) => void;
  aoRemover: () => void;
  aoMover: (destino: number) => void;
  mostrarResumo: boolean;
  aoAplicarGrupo?: (item: ItemFormulario, alternativas: AlternativaAplicadaGrupo[], contexto: string, signal: AbortSignal) => Promise<boolean>;
  aoDesfazerGrupo?: (contexto: string) => Promise<boolean>;
  podeDesfazerGrupo?: boolean;
  versaoId?: string;
  rascunhoRevisao?: number;
  documentoEdicao: DocumentoEdicaoPlano;
  equivalenciaDesabilitada: boolean;
  equivalenciasAplicadas?: Record<string, EquivalenciaAplicadaApi>;
  equivalenciasEstado?: 'disponivel' | 'indisponivel';
}

export function DetalheEquivalenciaAplicada({ equivalencia }: { equivalencia: EquivalenciaAplicadaApi }) {
  const unidade = equivalencia.nutriente === 'energiaKcal' ? 'kcal' : 'g';
  const nutrientePrincipal = equivalencia.principal.nutrientes[equivalencia.nutriente] ?? 'indisponível';
  const nutrienteAlternativa = equivalencia.alternativa.nutrientes[equivalencia.nutriente] ?? 'indisponível';
  const fonte = (fatos: EquivalenciaAplicadaApi['principal']) => fatos.fonte
    ? `${fatos.fonte.codigo}${fatos.fonte.versao ? ` · ${fatos.fonte.versao}` : ''}${fatos.fonte.revisao ? ` · revisão ${fatos.fonte.revisao}` : ''}`
    : 'fonte indisponível';
  return <details className="text-xs text-texto-suave">
    <summary className="min-h-11 cursor-pointer py-2 font-medium">Detalhes do cálculo salvo</summary>
    <dl className="grid gap-1 border-l-2 border-linha pl-3">
      <div><dt className="inline font-semibold">Algoritmo e nutriente: </dt><dd className="inline">{equivalencia.algoritmo} · {equivalencia.nutriente}</dd></div>
      <div><dt className="inline font-semibold">Principal: </dt><dd className="inline">{equivalencia.principal.descricao}{equivalencia.principal.preparacao ? ` · ${equivalencia.principal.preparacao}` : ''} · {equivalencia.porcaoPrincipalGramas} g · {nutrientePrincipal} {unidade}/{equivalencia.principal.baseGramas} g · {fonte(equivalencia.principal)}</dd></div>
      <div><dt className="inline font-semibold">Alternativa: </dt><dd className="inline">{equivalencia.alternativa.descricao}{equivalencia.alternativa.preparacao ? ` · ${equivalencia.alternativa.preparacao}` : ''} · {equivalencia.porcaoEfetivaGramas} g · {nutrienteAlternativa} {unidade}/{equivalencia.alternativa.baseGramas} g · {fonte(equivalencia.alternativa)}</dd></div>
      <div><dt className="inline font-semibold">Alvo / obtido / diferença: </dt><dd className="inline">{equivalencia.resultado.nutrienteAlvo} / {equivalencia.resultado.obtido} / {equivalencia.resultado.delta} {unidade}</dd></div>
      <div><dt className="inline font-semibold">Diferença percentual: </dt><dd className="inline">{equivalencia.resultado.deltaPercentual}%</dd></div>
    </dl>
  </details>;
}

export function EditorItem({ ferramentaPrevia, pacienteId, planoId, contextoEdicao, podeEditar, item, resumo, indice, total, aoAlterar, aoRemover, aoMover, mostrarResumo, aoAplicarGrupo, aoDesfazerGrupo, podeDesfazerGrupo, versaoId, rascunhoRevisao, documentoEdicao, equivalenciaDesabilitada, equivalenciasAplicadas, equivalenciasEstado }: EditorItemProps) {
  const [alternativaParaDesvincular, setAlternativaParaDesvincular] = useState<string | null>(null);
  const recalculosPendentes = item.substituicoes.flatMap((alternativa) => {
    const estado = equivalenciasAplicadas?.[alternativa.chaveCliente];
    if (estado?.estado !== 'revisao_pendente' || !alternativa.equivalencia || !('aplicacaoId' in alternativa.equivalencia) || alternativa.equivalencia.aplicacaoId !== estado.aplicacaoId) return [];
    return [{ chaveCliente: alternativa.chaveCliente, descricao: alternativa.descricao || 'alternativa', nutriente: estado.nutriente }];
  });
  return (
    <div className="grid gap-3 border-t border-linha py-4 first:border-t-0 first:pt-0">
      <ModalConfirmacao
        aberto={Boolean(alternativaParaDesvincular)}
        titulo="Desvincular equivalência"
        mensagem="A porção salva será preservada. Esta alternativa deixará de ter o cálculo FOOD05 associado; a ação será registrada no próximo salvamento do rascunho."
        rotuloConfirmar="Desvincular cálculo"
        aoCancelar={() => setAlternativaParaDesvincular(null)}
        aoConfirmar={() => {
          const chave = alternativaParaDesvincular;
          const alternativa = item.substituicoes.find((atual) => atual.chaveCliente === chave);
          const estado = chave ? equivalenciasAplicadas?.[chave] : undefined;
          if (!chave || !alternativa || !estado || estado.estado === 'desvinculada_manualmente' || !alternativa.equivalencia || !('aplicacaoId' in alternativa.equivalencia) || alternativa.equivalencia.aplicacaoId !== estado.aplicacaoId || !/^[a-f0-9]{64}$/.test(estado.fingerprintResolucao)) {
            setAlternativaParaDesvincular(null);
            return;
          }
          const comando: IntencaoEquivalenciaEdicao = {
            acao: 'desvincular', aplicacaoId: globalThis.crypto.randomUUID(), anteriorAplicacaoId: estado.aplicacaoId,
            fingerprintEsperado: estado.fingerprintResolucao
          };
          aoAlterar({ ...item, substituicoes: item.substituicoes.map((atual) => atual.chaveCliente === chave ? { ...atual, equivalencia: comando } : atual) });
          setAlternativaParaDesvincular(null);
        }}
      />
      <div className="flex flex-wrap justify-end gap-1">
        <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => aoMover(indice - 1)} disabled={indice === 0} aria-label="Mover alimento para cima">
          <ArrowUp size={15} />
        </Botao>
        <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => aoMover(indice + 1)} disabled={indice === total - 1} aria-label="Mover alimento para baixo">
          <ArrowDown size={15} />
        </Botao>
      </div>
      <EditorAlimento pacienteId={pacienteId} contextoEdicao={contextoEdicao} podeEditar={podeEditar} rotulo={`Alimento ${indice + 1}`} valor={item} resumo={resumo} aoAlterar={(valor) => aoAlterar({ ...item, ...valor })} aoRemover={aoRemover} mostrarResumo={mostrarResumo} />
      {ferramentaPrevia}
      <div className="ml-0 grid gap-3 border-l-2 border-primaria-suave pl-3 sm:ml-4">
        {aoAplicarGrupo && (item.alimentoComposicaoId || item.alimentoPersonalizado?.id) ? <AplicarGrupoSubstituicoes
          key={`${contextoEdicao}:${item.chaveCliente}`}
          contexto={contextoEdicao}
          identidadePrincipal={{ origem: item.alimentoComposicaoId ? 'catalogo' : 'custom', alimentoId: item.alimentoComposicaoId ?? item.alimentoPersonalizado!.id }}
          existentes={item.substituicoes.map((alternativa) => ({ origem: alternativa.alimentoComposicaoId ? 'catalogo' : 'custom', alimentoId: alternativa.alimentoComposicaoId ?? alternativa.alimentoPersonalizado?.id, alimentoComposicaoId: alternativa.alimentoComposicaoId, porcaoGramas: alternativa.porcaoGramas }))}
          aoAplicar={(alternativas, contexto, signal) => aoAplicarGrupo(item, alternativas, contexto, signal)}
          aoDesfazer={aoDesfazerGrupo}
          podeDesfazer={podeDesfazerGrupo}
          desabilitado={!podeEditar}
          equivalencia={{
            pacienteId, planoId, versaoId, rascunhoRevisao, documentoEdicao,
            itemChave: item.chaveCliente, principalDescricao: item.descricao || 'alimento principal',
            porcaoPrincipalGramas: item.porcaoGramas, desabilitado: equivalenciaDesabilitada
          }}
        /> : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase text-texto-suave">Substituições</p>
          <Botao type="button" variante="fantasma" tamanho="sm" onClick={() => aoAlterar({ ...item, substituicoes: [...item.substituicoes, novaAlternativa()] })}>
            <Plus size={15} />
            Adicionar substituição
          </Botao>
        </div>
        {item.substituicoes.length ? item.substituicoes.map((substituicao, indiceSubstituicao) => (
          <div key={substituicao.chaveCliente} className="grid gap-2">
            <div className="flex justify-end gap-1">
              <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => aoAlterar({ ...item, substituicoes: mover(item.substituicoes, indiceSubstituicao, indiceSubstituicao - 1) })} disabled={indiceSubstituicao === 0} aria-label="Mover substituição para cima"><ArrowUp size={15} /></Botao>
              <Botao type="button" variante="fantasma" tamanho="sm" className="min-h-11 min-w-11" onClick={() => aoAlterar({ ...item, substituicoes: mover(item.substituicoes, indiceSubstituicao, indiceSubstituicao + 1) })} disabled={indiceSubstituicao === item.substituicoes.length - 1} aria-label="Mover substituição para baixo"><ArrowDown size={15} /></Botao>
            </div>
            <EditorAlimento
              pacienteId={pacienteId}
              contextoEdicao={contextoEdicao}
              podeEditar={podeEditar}
              rotulo={`Substituição ${indiceSubstituicao + 1}`}
              mostrarResumo={mostrarResumo}
              valor={substituicao}
              resumo={resumo?.substituicoes[indiceSubstituicao]}
              aoAlterar={(valor) => aoAlterar({ ...item, substituicoes: item.substituicoes.map((atual, posicao) => {
                if (posicao !== indiceSubstituicao) return atual;
                const proxima = { ...atual, ...valor };
                const identidadeMudou = atual.alimentoComposicaoId !== proxima.alimentoComposicaoId
                  || atual.alimentoPersonalizado?.id !== proxima.alimentoPersonalizado?.id;
                return identidadeMudou ? { ...proxima, origemGrupo: null } : proxima;
              }) })}
              aoRemover={() => aoAlterar({ ...item, substituicoes: item.substituicoes.filter((_, posicao) => posicao !== indiceSubstituicao) })}
            />
            {(() => {
              const estado = equivalenciasAplicadas?.[substituicao.chaveCliente];
              const vinculada = Boolean(substituicao.equivalencia && 'aplicacaoId' in substituicao.equivalencia);
              if (estado?.estado === 'revisao_pendente' && vinculada && substituicao.equivalencia && 'aplicacaoId' in substituicao.equivalencia && substituicao.equivalencia.aplicacaoId === estado.aplicacaoId) {
                return <div className="grid gap-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm text-aviso-forte" role="status">Equivalência — revisão pendente. A porção salva foi preservada; confira um novo cálculo antes de alterar.</p><Botao type="button" variante="fantasma" tamanho="sm" disabled={!podeEditar || equivalenciaDesabilitada} onClick={() => setAlternativaParaDesvincular(substituicao.chaveCliente)}>Desvincular equivalência</Botao></div><DetalheEquivalenciaAplicada equivalencia={estado} /></div>;
              }
              if (estado?.estado === 'calculada_revisada' && vinculada && substituicao.equivalencia && 'aplicacaoId' in substituicao.equivalencia && substituicao.equivalencia.aplicacaoId === estado.aplicacaoId) {
                return <div className="grid gap-1"><div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-texto-suave" role="status">Equivalência revisada: {estado.nutriente} · alvo {estado.resultado.nutrienteAlvo} · porção confirmada {estado.porcaoEfetivaGramas} g.</p><Botao type="button" variante="fantasma" tamanho="sm" disabled={!podeEditar || equivalenciaDesabilitada} onClick={() => setAlternativaParaDesvincular(substituicao.chaveCliente)}>Desvincular equivalência</Botao></div><DetalheEquivalenciaAplicada equivalencia={estado} /></div>;
              }
              if (estado?.estado === 'desvinculada_manualmente') return <div className="grid gap-1"><p className="text-xs text-texto-suave" role="status">Equivalência desvinculada manualmente; a porção salva permanece independente.</p><DetalheEquivalenciaAplicada equivalencia={estado} /></div>;
              if (vinculada && (!estado || equivalenciasEstado === 'indisponivel')) return <p className="text-xs text-aviso-forte" role="status">Estado da equivalência indisponível. Atualize o rascunho antes de revisar.</p>;
              return null;
            })()}
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 text-xs text-texto-suave">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primaria"
                  checked={substituicao.liberadaParaPaciente}
                  onChange={(evento) => aoAlterar({ ...item, substituicoes: item.substituicoes.map((atual, posicao) => posicao === indiceSubstituicao ? { ...atual, liberadaParaPaciente: evento.target.checked } : atual) })}
                />
                O paciente pode escolher esta troca
              </label>
              <label className="flex items-center gap-2 text-xs text-texto-suave">
                <input
                  type="checkbox"
                  className="h-4 w-4 accent-primaria"
                  checked={substituicao.preferida}
                  onChange={(evento) => aoAlterar({ ...item, substituicoes: item.substituicoes.map((atual, posicao) => posicao === indiceSubstituicao ? { ...atual, preferida: evento.target.checked } : atual) })}
                />
                Recomendar esta troca
              </label>
            </div>
          </div>
        )) : <p className="text-sm text-texto-suave">Nenhuma substituição cadastrada.</p>}
        {item.substituicoes.length ? (
          <div className="grid gap-1">
            <Rotulo htmlFor={`visiveis-${item.chaveCliente}`}>Trocas visíveis antes de expandir</Rotulo>
            <Campo
              id={`visiveis-${item.chaveCliente}`}
              type="text" inputMode="decimal" maxLength={32}
              min={1}
              max={20}
              value={item.substituicoesVisiveisInicialmente ?? ''}
              placeholder="Todas"
              onChange={(evento) => aoAlterar({ ...item, substituicoesVisiveisInicialmente: evento.target.value })}
            />
            <p className="text-xs text-texto-suave">Em branco mostra todas as trocas liberadas ao paciente.</p>
          </div>
        ) : null}
        <PainelEquivalenciaNutriente
          key={`equivalencia:${contextoEdicao}:${item.chaveCliente}`}
          pacienteId={pacienteId}
          planoId={planoId}
          versaoId={versaoId}
          rascunhoRevisao={rascunhoRevisao}
          documentoEdicao={documentoEdicao}
          itemChave={item.chaveCliente}
          principalDescricao={item.descricao || 'alimento principal'}
          porcaoPrincipalGramas={item.porcaoGramas}
          alternativas={item.substituicoes}
          recalculosPendentes={recalculosPendentes}
          desabilitado={equivalenciaDesabilitada}
          aoConfirmar={(substituicoes) => aoAlterar({ ...item, substituicoes })}
        />
      </div>
    </div>
  );
}
