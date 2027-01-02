'use client';

import { FormEvent, type Dispatch, type SetStateAction, type RefObject } from 'react';
import { Clock3, Save, SmilePlus } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { HumorCheckinRapidoPaciente, type CheckinRapidoPacienteApi } from '@/lib/portal-api';
import { type FormularioCheckinRapido, classeCampo, formatarDataHora, rotuloHumor, type SecaoPortal } from './apoio-portal-paciente';

interface CheckinRapidoPortalProps {
  secao: SecaoPortal;
  enviarCheckinRapido: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  formularioCheckin: FormularioCheckinRapido;
  setFormularioCheckin: Dispatch<SetStateAction<FormularioCheckinRapido>>;
  botaoCheckinRef: RefObject<HTMLButtonElement | null>;
  salvandoCheckin: boolean;
  diariosRecentes: CheckinRapidoPacienteApi[];
}

/** Registro de hábitos: o formulário do dia e os últimos registros. */
export function CheckinRapidoPortal({
  secao,
  enviarCheckinRapido,
  formularioCheckin,
  setFormularioCheckin,
  botaoCheckinRef,
  salvandoCheckin,
  diariosRecentes
}: CheckinRapidoPortalProps) {
  return (
    <section id="checkin-rapido" className={secao === 'checkins' ? 'scroll-mt-4 grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]' : 'hidden'}>
      <Cartao>
        <CartaoCabecalho>
          <CartaoTitulo icone={<SmilePlus className="h-4 w-4" />}>Registro de hábitos</CartaoTitulo>
        </CartaoCabecalho>
        <form onSubmit={enviarCheckinRapido} className="grid gap-3 p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1 text-xs font-medium text-texto-suave">
              Humor de hoje
              <select
                className={classeCampo}
                value={formularioCheckin.humor}
                onChange={(evento) =>
                  setFormularioCheckin((atual) => ({
                    ...atual,
                    humor: evento.target.value as HumorCheckinRapidoPaciente
                  }))
                }
              >
                <option value="muito_bem">Muito bem</option>
                <option value="bem">Bem</option>
                <option value="neutro">Neutro</option>
                <option value="mal">Mal</option>
                <option value="muito_mal">Muito mal</option>
              </select>
            </label>
            <label className="grid gap-1 text-xs font-medium text-texto-suave">
              Adesão ao plano
              <input
                type="number"
                min={0}
                max={100}
                className={classeCampo}
                value={formularioCheckin.adesaoPlano}
                onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, adesaoPlano: evento.target.value }))}
              />
            </label>
          </div>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Sintomas ou sinais
            <input
              className={classeCampo}
              value={formularioCheckin.sintomas}
              onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, sintomas: evento.target.value }))}
              maxLength={500}
            />
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Observações do dia
            <textarea
              className="min-h-24 rounded-md border border-linha bg-white px-3 py-2 text-sm outline-none focus:border-primaria focus:ring-2 focus:ring-primaria-suave"
              value={formularioCheckin.observacoes}
              onChange={(evento) => setFormularioCheckin((atual) => ({ ...atual, observacoes: evento.target.value }))}
              maxLength={1000}
            />
          </label>
          <div className="flex justify-end border-t border-linha pt-3">
            <Botao ref={botaoCheckinRef} type="submit" variante="primario" disabled={salvandoCheckin}>
              <Save className="h-4 w-4" />
              {salvandoCheckin ? 'Registrando' : 'Registrar hábitos'}
            </Botao>
          </div>
        </form>
      </Cartao>

      <Cartao>
        <CartaoCabecalho>
          <CartaoTitulo icone={<Clock3 className="h-4 w-4" />}>Diário recente</CartaoTitulo>
        </CartaoCabecalho>
        <CartaoConteudo>
          {diariosRecentes.length ? (
            diariosRecentes.map((diario) => (
              <article key={diario.id} className="rounded-md border border-linha bg-superficie p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold">Humor {rotuloHumor(diario.humor)}</p>
                    <p className="mt-1 text-xs text-texto-suave">{formatarDataHora(diario.registradoEm)}</p>
                  </div>
                  <Etiqueta>Adesão {diario.adesaoPlano}%</Etiqueta>
                </div>
                {diario.sintomas ? <p className="mt-3 break-words text-sm text-texto-suave">{diario.sintomas}</p> : null}
                {diario.observacoes ? <p className="mt-2 break-words text-sm text-texto-forte">{diario.observacoes}</p> : null}
                <p className="mt-2 text-xs text-texto-suave">{diario.revisadoEm
                  ? `Visto pela equipe em ${formatarDataHora(diario.revisadoEm)}. A avaliação clínica acontece no atendimento.`
                  : 'Aguardando revisão pela equipe.'}</p>
              </article>
            ))
          ) : (
            <p className="text-sm text-texto-suave">Nenhum registro de hábitos ainda.</p>
          )}
        </CartaoConteudo>
      </Cartao>
    </section>
  );
}
