'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { Download, Paperclip, Trash2, UploadCloud } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { formatarDataHora } from './linha-do-tempo-prontuario';
import { EstadoVazio } from '@/components/ui/feedback';
import type { ArquivoMidiaApi, CategoriaAnexoClinico } from '@/lib/mobile-api';
import type { ProntuarioPacienteApi } from '@/lib/prontuario-api';
import { formatarTamanho } from './apoio-prontuario';

interface AnexosProntuarioProps {
  enviarAnexo: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  categoriaAnexo: CategoriaAnexoClinico;
  setCategoriaAnexo: Dispatch<SetStateAction<CategoriaAnexoClinico>>;
  consultaVinculadaId: string;
  setConsultaVinculadaId: Dispatch<SetStateAction<string>>;
  dados: ProntuarioPacienteApi;
  setArquivoAnexo: Dispatch<SetStateAction<File | null>>;
  enviandoAnexo: boolean;
  arquivoAnexo: File | null;
  filtroCategoriaAnexo: CategoriaAnexoClinico | 'todas';
  setFiltroCategoriaAnexo: Dispatch<SetStateAction<CategoriaAnexoClinico | 'todas'>>;
  anexos: ArquivoMidiaApi[];
  anexosFiltrados: ArquivoMidiaApi[];
  abrirAnexo: (anexo: ArquivoMidiaApi) => Promise<void>;
  setAnexoParaExcluir: Dispatch<SetStateAction<ArquivoMidiaApi | null>>;
}

/** Envio e lista dos anexos da ficha. */
export function AnexosProntuario({
  enviarAnexo,
  categoriaAnexo,
  setCategoriaAnexo,
  consultaVinculadaId,
  setConsultaVinculadaId,
  dados,
  setArquivoAnexo,
  enviandoAnexo,
  arquivoAnexo,
  filtroCategoriaAnexo,
  setFiltroCategoriaAnexo,
  anexos,
  anexosFiltrados,
  abrirAnexo,
  setAnexoParaExcluir
}: AnexosProntuarioProps) {
  return (
    <section className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <form onSubmit={enviarAnexo} className="grid h-fit grid-cols-1 gap-4 rounded-md border border-linha bg-white p-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primaria-suave text-primaria">
            <UploadCloud size={18} />
          </div>
          <div>
            <h2 className="text-base font-semibold text-tinta">Adicionar anexo clínico</h2>
            <p className="mt-1 text-sm text-texto-suave">PDF ou imagem de até 25 MB.</p>
          </div>
        </div>
        <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
          Categoria do novo anexo
          <select
            className="h-11 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={categoriaAnexo}
            onChange={(evento) => setCategoriaAnexo(evento.target.value as CategoriaAnexoClinico)}
          >
            <option value="exame">Exame</option>
            <option value="documento">Documento</option>
            <option value="foto">Foto</option>
          </select>
        </label>
        <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
          Vincular a consulta
          <select
            className="h-11 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={consultaVinculadaId}
            onChange={(evento) => setConsultaVinculadaId(evento.target.value)}
          >
            <option value="">Sem vínculo clínico</option>
            {dados.linhaDoTempo.filter((evento) => evento.tipo === 'consulta').map((consulta) => (
              <option key={consulta.id} value={consulta.id}>
                {consulta.titulo} - {formatarDataHora(consulta.data)}
              </option>
            ))}
          </select>
          <span className="font-normal text-texto-suave">Opcional. O anexo continua privado e será associado somente a esta consulta.</span>
        </label>
        <label className="grid grid-cols-1 gap-1 text-xs font-semibold text-texto-suave">
          Arquivo
          <input
            className="min-h-11 w-full min-w-0 rounded-md border border-linha bg-white px-3 py-2 text-sm font-normal text-tinta file:mr-3 file:rounded-md file:border-0 file:bg-primaria-suave file:px-3 file:py-2 file:font-medium file:text-primaria"
            type="file"
            accept="application/pdf,image/jpeg,image/png,image/webp"
            onChange={(evento) => setArquivoAnexo(evento.target.files?.[0] ?? null)}
            required
          />
        </label>
        <Botao type="submit" variante="primario" disabled={enviandoAnexo || !arquivoAnexo}>
          <UploadCloud size={16} />
          {enviandoAnexo ? 'Enviando' : 'Enviar anexo'}
        </Botao>
      </form>

      <div className="grid content-start gap-3">
        <div className="rounded-md border border-linha bg-white p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-tinta">Anexos do paciente</h2>
              <p className="mt-1 text-sm text-texto-suave">Arquivos confirmados e armazenados de forma privada.</p>
            </div>
            <label className="grid gap-1 text-xs font-semibold text-texto-suave">
              Filtrar anexos por categoria
              <select className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta" value={filtroCategoriaAnexo} onChange={(evento) => setFiltroCategoriaAnexo(evento.target.value as CategoriaAnexoClinico | 'todas')}>
                <option value="todas">Todas ({anexos.length})</option>
                <option value="exame">Exames ({anexos.filter((anexo) => anexo.categoria === 'exame').length})</option>
                <option value="documento">Documentos ({anexos.filter((anexo) => anexo.categoria === 'documento').length})</option>
                <option value="foto">Fotos ({anexos.filter((anexo) => anexo.categoria === 'foto').length})</option>
                <option value="diario">Diários ({anexos.filter((anexo) => anexo.categoria === 'diario').length})</option>
              </select>
            </label>
          </div>
        </div>
        {anexosFiltrados.length ? anexosFiltrados.map((anexo) => (
          <article key={anexo.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-linha bg-white p-4">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-superficie-hover text-primaria">
                <Paperclip size={18} />
              </div>
              <div className="min-w-0">
                <h3 className="break-words text-sm font-semibold text-tinta">{anexo.nomeArquivo ?? `Anexo ${anexo.id.slice(0, 8)}`}</h3>
                <p className="mt-1 text-xs text-texto-suave">
                  {anexo.categoria} - {formatarTamanho(anexo.tamanhoBytes)} - {formatarDataHora(anexo.confirmadoEm ?? anexo.criadoEm)}
                </p>
                {anexo.vinculoClinico?.tipo === 'consulta' ? (
                  <p className="mt-1 text-xs font-medium text-primaria">Vinculado a uma consulta</p>
                ) : null}
              </div>
            </div>
            <div className="flex gap-2">
              <Botao type="button" variante="secundario" onClick={() => void abrirAnexo(anexo)}>
                <Download size={16} />
                Abrir
              </Botao>
              <Botao type="button" variante="fantasma" onClick={() => setAnexoParaExcluir(anexo)} aria-label={`Excluir ${anexo.nomeArquivo ?? 'anexo'}`}>
                <Trash2 size={16} />
              </Botao>
            </div>
          </article>
        )) : (
          <EstadoVazio
            titulo={anexos.length ? 'Nenhum anexo nesta categoria' : 'Nenhum anexo clínico'}
            descricao={anexos.length ? 'Altere o filtro para consultar os demais arquivos confirmados.' : 'Exames, documentos e fotos confirmados aparecerão aqui.'}
          />
        )}
      </div>
    </section>
  );
}
