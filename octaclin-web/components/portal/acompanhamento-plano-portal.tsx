'use client';

import type { Dispatch, SetStateAction } from 'react';
import { BookOpen, CheckCircle2, ExternalLink, Target } from 'lucide-react';
import { Botao, classesBotao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import {
  formatarDataHora,
  rotuloStatus,
  rotuloPrioridade,
  CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE,
  rotuloCategoriaTarefa,
  rotuloTipoMaterial
} from './apoio-portal-paciente';
import type { TarefaAcompanhamentoPortalApi } from '@/lib/portal-api';

interface AcompanhamentoPlanoPortalProps {
  tarefasAcompanhamento: TarefaAcompanhamentoPortalApi[];
  concluindoTarefaId: string | null;
  setTarefaParaConcluir: Dispatch<SetStateAction<string | null>>;
  materiaisDisponiveis: { id: string; materialId: string; titulo: string; tipo: string; categoria?: string; resumo?: string; url?: string; conteudo?: string; observacao?: string; status: string; enviadoEm?: string; visualizadoEm?: string; criadoEm: string; atualizadoEm: string; }[];
  marcandoMaterialId: string | null;
  marcarMaterialVisualizado: (envioId: string) => Promise<void>;
}

/** Tarefas e materiais que acompanham o plano. */
export function AcompanhamentoPlanoPortal({
  tarefasAcompanhamento,
  concluindoTarefaId,
  setTarefaParaConcluir,
  materiaisDisponiveis,
  marcandoMaterialId,
  marcarMaterialVisualizado
}: AcompanhamentoPlanoPortalProps) {
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:hidden">
    <Cartao>
      <CartaoCabecalho>
        <CartaoTitulo icone={<Target className="h-4 w-4" />}>Plano de acompanhamento</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo>
        {tarefasAcompanhamento.length ? (
          tarefasAcompanhamento.map((tarefa) => (
            <article key={tarefa.id} className="rounded-md border border-linha bg-superficie p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{tarefa.titulo}</p>
                  <p className="mt-1 text-xs text-texto-suave">
                    {rotuloCategoriaTarefa(tarefa.categoria)} - vencimento {formatarDataHora(tarefa.vencimentoEm)}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap gap-2">
                  <Etiqueta>{rotuloStatus(tarefa.status)}</Etiqueta>
                  <Etiqueta>{rotuloPrioridade(tarefa.prioridade)}</Etiqueta>
                </div>
              </div>
              {tarefa.descricao ? <p className="mt-3 break-words text-sm text-texto-suave">{tarefa.descricao}</p> : null}
              {CATEGORIAS_TAREFA_CONCLUIVEIS_PELO_PACIENTE.includes(tarefa.categoria) ? (
                <div className="mt-3">
                  <Botao
                    type="button"
                    tamanho="sm"
                    disabled={concluindoTarefaId === tarefa.id}
                    onClick={() => setTarefaParaConcluir(tarefa.id)}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {concluindoTarefaId === tarefa.id ? 'Concluindo' : 'Marcar como concluída'}
                  </Botao>
                </div>
              ) : null}
            </article>
          ))
        ) : (
          <p className="text-sm text-texto-suave">Nenhuma tarefa ativa no plano.</p>
        )}
      </CartaoConteudo>
    </Cartao>

    <Cartao>
      <CartaoCabecalho>
        <CartaoTitulo icone={<BookOpen className="h-4 w-4" />}>Materiais do plano</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo>
        {materiaisDisponiveis.length ? (
          materiaisDisponiveis.map((material) => (
            <article key={material.id} className="rounded-md border border-linha bg-superficie p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="break-words text-sm font-semibold">{material.titulo}</p>
                  <p className="mt-1 text-xs text-texto-suave">
                    {rotuloTipoMaterial(material.tipo)}
                    {material.categoria ? ` - ${material.categoria}` : ''}
                  </p>
                </div>
                <Etiqueta>{rotuloStatus(material.status)}</Etiqueta>
              </div>
              {material.resumo ? <p className="mt-3 break-words text-sm text-texto-suave">{material.resumo}</p> : null}
              {material.observacao ? <p className="mt-2 break-words text-xs text-texto-suave">{material.observacao}</p> : null}
              {material.conteudo ? <p className="mt-3 line-clamp-4 break-words text-sm text-texto-forte">{material.conteudo}</p> : null}
              <div className="mt-3 flex flex-wrap items-center gap-2">
                {material.url ? (
                  <a
                    href={material.url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Abrir material: ${material.titulo}`}
                    className={classesBotao({ tamanho: 'sm', className: 'max-w-full' })}
                  >
                    <ExternalLink className="h-4 w-4 shrink-0" />
                    <span className="truncate">Abrir material</span>
                  </a>
                ) : null}
                {material.visualizadoEm ? (
                  <p className="text-xs text-texto-suave">Lido em {formatarDataHora(material.visualizadoEm)}</p>
                ) : (
                  <Botao
                    type="button"
                    tamanho="sm"
                    disabled={marcandoMaterialId === material.id}
                    onClick={() => void marcarMaterialVisualizado(material.id)}
                  >
                    {marcandoMaterialId === material.id ? 'Marcando' : 'Marcar como lido'}
                  </Botao>
                )}
              </div>
            </article>
          ))
        ) : (
          <p className="text-sm text-texto-suave">Nenhum material disponível no plano.</p>
        )}
      </CartaoConteudo>
    </Cartao>
    </div>
  );
}
