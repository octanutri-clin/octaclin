'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { FileText, LinkIcon, Save, Send } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { classeStatus } from './linha-do-tempo-prontuario';
import type { EnvioMaterialPacienteApi, MaterialEducativoApi, TipoMaterialEducativoApi } from '@/lib/materiais-api';
import { type FormularioMaterial, type FormularioEnvioMaterial, formularioMaterialInicial } from './apoio-prontuario';

interface BibliotecaMateriaisProps {
  materiais: MaterialEducativoApi[];
  podeCriarMaterial: boolean;
  registrarMaterial: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  materialBaseId: string;
  setMaterialBaseId: Dispatch<SetStateAction<string>>;
  setFormularioMaterial: Dispatch<SetStateAction<FormularioMaterial>>;
  salvandoMaterial: boolean;
  formularioMaterial: FormularioMaterial;
  podeEnviarMaterial: boolean;
  enviarMaterial: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  formularioEnvioMaterial: FormularioEnvioMaterial;
  setFormularioEnvioMaterial: Dispatch<SetStateAction<FormularioEnvioMaterial>>;
  enviandoMaterial: boolean;
  materiaisPaciente: EnvioMaterialPacienteApi[];
}

/** Materiais reutilizáveis e o envio para o paciente. */
export function BibliotecaMateriais({
  materiais,
  podeCriarMaterial,
  registrarMaterial,
  materialBaseId,
  setMaterialBaseId,
  setFormularioMaterial,
  salvandoMaterial,
  formularioMaterial,
  podeEnviarMaterial,
  enviarMaterial,
  formularioEnvioMaterial,
  setFormularioEnvioMaterial,
  enviandoMaterial,
  materiaisPaciente
}: BibliotecaMateriaisProps) {
  return (
    <section className="grid gap-3 rounded-md border border-linha bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-tinta">Biblioteca de materiais</h2>
          <p className="mt-1 text-sm text-texto-suave">Salve links, PDFs por URL e orientações reutilizáveis para enviar ao paciente.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-texto-suave">
          <FileText size={16} className="text-primaria" />
          {materiais.length} materiais
        </div>
      </div>

      {podeCriarMaterial ? <form onSubmit={registrarMaterial} className="grid gap-3">
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Copiar material da biblioteca
          <select
            className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
            value={materialBaseId}
            onChange={(evento) => {
              const material = materiais.find((item) => item.id === evento.target.value);
              setMaterialBaseId(evento.target.value);
              if (!material) {
                setFormularioMaterial(formularioMaterialInicial);
              } else setFormularioMaterial({
                titulo: material.titulo,
                tipo: material.tipo,
                categoria: material.categoria ?? '',
                url: material.url ?? '',
                resumo: material.resumo ?? '',
                conteudo: material.conteudo ?? ''
              });
            }}
            disabled={!materiais.length || salvandoMaterial}
          >
            <option value="">Começar um material novo</option>
            {materiais.map((material) => <option key={material.id} value={material.id}>{material.titulo}</option>)}
          </select>
          <span className="font-normal normal-case">Ao salvar, será criado outro material. O original e os envios anteriores não mudam.</span>
        </label>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_160px_180px]">
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Título do material
            <input
              className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
              value={formularioMaterial.titulo}
              onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, titulo: evento.target.value }))}
              required
              maxLength={180}
            />
          </label>
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Tipo do material
            <select
              className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
              value={formularioMaterial.tipo}
              onChange={(evento) => setFormularioMaterial((atual) => ({
                ...atual,
                tipo: evento.target.value as TipoMaterialEducativoApi,
                url: evento.target.value === 'orientacao' ? '' : atual.url,
                conteudo: evento.target.value === 'orientacao' ? atual.conteudo : ''
              }))}
            >
              <option value="link">Link</option>
              <option value="pdf_url">PDF por URL</option>
              <option value="orientacao">Orientação</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Categoria do material
            <input
              className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
              value={formularioMaterial.categoria}
              onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, categoria: evento.target.value }))}
              maxLength={80}
            />
          </label>
        </div>
        {formularioMaterial.tipo !== 'orientacao' ? <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          URL do material
          <input
            className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
            value={formularioMaterial.url}
            onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, url: evento.target.value }))}
            maxLength={1000}
          />
        </label> : <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Conteúdo da orientação
          <textarea
            className="min-h-[120px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
            value={formularioMaterial.conteudo}
            onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, conteudo: evento.target.value }))}
            maxLength={6000}
            required
          />
        </label>}
        <label className="grid gap-1 text-xs font-semibold text-texto-suave">
          Resumo do material
          <textarea
            className="min-h-[78px] rounded-md border border-linha px-3 py-2 text-sm font-normal text-tinta"
            value={formularioMaterial.resumo}
            onChange={(evento) => setFormularioMaterial((atual) => ({ ...atual, resumo: evento.target.value }))}
            maxLength={500}
          />
        </label>
        <div className="flex justify-end">
          <Botao type="submit" variante="primario" disabled={salvandoMaterial}>
            <Save size={16} />
            {salvandoMaterial ? 'Salvando' : 'Salvar material'}
          </Botao>
        </div>
      </form> : null}

      {podeEnviarMaterial ? <form onSubmit={enviarMaterial} className="grid gap-3 border-t border-linha pt-3">
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Material para enviar
            <select
              className="h-10 rounded-md border border-linha bg-white px-3 text-sm font-normal text-tinta"
              value={formularioEnvioMaterial.materialId}
              onChange={(evento) => setFormularioEnvioMaterial((atual) => ({ ...atual, materialId: evento.target.value }))}
              disabled={!materiais.length}
              required
            >
              {materiais.length ? null : <option value="">Nenhum material salvo</option>}
              {materiais.map((material) => (
                <option key={material.id} value={material.id}>
                  {material.titulo}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1 text-xs font-semibold text-texto-suave">
            Observação do envio
            <input
              className="h-10 rounded-md border border-linha px-3 text-sm font-normal text-tinta"
              value={formularioEnvioMaterial.observacao}
              onChange={(evento) => setFormularioEnvioMaterial((atual) => ({ ...atual, observacao: evento.target.value }))}
              maxLength={1000}
            />
          </label>
        </div>
        <div className="flex justify-end">
          <Botao type="submit" variante="primario" disabled={enviandoMaterial || !materiais.length}>
            <Send size={16} />
            {enviandoMaterial ? 'Enviando' : 'Enviar material'}
          </Botao>
        </div>
      </form> : null}

      <div className="grid gap-2 border-t border-linha pt-3">
        <h3 className="text-sm font-semibold text-tinta">Materiais enviados</h3>
        {materiaisPaciente.length ? (
          materiaisPaciente.map((material) => (
            <article key={material.id} className="grid gap-1 rounded-md border border-linha p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="break-words text-sm font-semibold text-tinta">{material.titulo}</p>
                <span className={`rounded-md px-2 py-1 text-xs font-semibold ${classeStatus(material.status)}`}>{material.status}</span>
              </div>
              {material.resumo ? <p className="break-words text-sm text-texto-suave">{material.resumo}</p> : null}
              {material.observacao ? <p className="break-words text-sm text-texto-suave">{material.observacao}</p> : null}
              {material.url ? (
                <a className="inline-flex items-center gap-1 break-all text-sm font-medium text-primaria hover:underline" href={material.url}>
                  <LinkIcon size={14} />
                  {material.url}
                </a>
              ) : null}
            </article>
          ))
        ) : (
          <p className="text-sm text-texto-suave">Nenhum material enviado ao paciente.</p>
        )}
      </div>
    </section>
  );
}
