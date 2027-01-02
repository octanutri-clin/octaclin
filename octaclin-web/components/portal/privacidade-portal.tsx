'use client';

import { FormEvent, type RefObject, type Dispatch, type SetStateAction } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import {
  formatarDataHora,
  rotuloConsentimento,
  rotuloTipoSolicitacaoLgpd,
  rotuloStatusSolicitacaoLgpd,
  type SecaoPortal
} from './apoio-portal-paciente';
import type { PortalPacienteApi } from '@/lib/portal-api';

interface PrivacidadePortalProps {
  secao: SecaoPortal;
  portal: PortalPacienteApi;
  caixaAceiteRef: RefObject<HTMLDivElement | null>;
  registrarAceiteLgpd: () => Promise<void>;
  salvandoConsentimento: boolean;
  exportarDadosLgpd: () => Promise<void>;
  exportandoLgpd: boolean;
  enviarSolicitacaoLgpd: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  tipoSolicitacaoLgpd: 'retificacao' | 'exclusao';
  setTipoSolicitacaoLgpd: Dispatch<SetStateAction<'retificacao' | 'exclusao'>>;
  detalhesSolicitacaoLgpd: string;
  setDetalhesSolicitacaoLgpd: Dispatch<SetStateAction<string>>;
  solicitandoLgpd: boolean;
}

/** Aceites, cópia dos dados e pedidos da LGPD. */
export function PrivacidadePortal({
  secao,
  portal,
  caixaAceiteRef,
  registrarAceiteLgpd,
  salvandoConsentimento,
  exportarDadosLgpd,
  exportandoLgpd,
  enviarSolicitacaoLgpd,
  tipoSolicitacaoLgpd,
  setTipoSolicitacaoLgpd,
  detalhesSolicitacaoLgpd,
  setDetalhesSolicitacaoLgpd,
  solicitandoLgpd
}: PrivacidadePortalProps) {
  return (
    <Cartao id="privacidade" className={secao === 'privacidade' ? 'scroll-mt-4' : 'hidden'}>
      <CartaoCabecalho>
        <CartaoTitulo icone={<ShieldCheck className="h-4 w-4" />}>Privacidade</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo>
        <div className="rounded-md border border-linha bg-superficie p-3">
          <p className="text-xs text-texto-suave">Versão atual</p>
          <p className="mt-1 text-sm font-semibold">{portal.lgpd.versaoAtual}</p>
          <p className="mt-1 text-xs text-texto-suave">Último aceite {formatarDataHora(portal.lgpd.ultimoAceiteEm)}</p>
        </div>
        <div
          id="aceite"
          ref={caixaAceiteRef}
          role="group"
          aria-labelledby="aceite-titulo"
          tabIndex={-1}
          className="grid scroll-mt-4 gap-3 rounded-md border border-linha bg-superficie p-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-primaria"
        >
          <div>
            <p id="aceite-titulo" className="text-sm font-semibold">Documentos legais</p>
            <p className="mt-1 text-xs text-texto-suave">Versões obrigatórias aplicáveis ao portal do paciente.</p>
          </div>
          <div className="grid gap-2">
            {(portal.lgpd.documentosLegais ?? []).map((documento) => (
              <article key={`${documento.tipo}-${documento.versao}`} className="rounded-md border border-linha bg-white p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{documento.titulo}</p>
                    <p className="mt-1 text-xs text-texto-suave">Versão {documento.versao}</p>
                  </div>
                  <span className="rounded-full border border-linha bg-superficie px-2 py-1 text-xs font-semibold text-texto-suave">
                    {documento.aceito ? 'Aceito' : 'Pendente'}
                  </span>
                </div>
                <p className="mt-2 break-words text-xs text-texto-suave">{documento.resumo}</p>
                {documento.aceitoEm ? <p className="mt-2 text-xs text-texto-suave">Aceito em {formatarDataHora(documento.aceitoEm)}</p> : null}
              </article>
            ))}
            {!(portal.lgpd.documentosLegais ?? []).length ? (
              <p className="text-sm text-texto-suave">Nenhum documento legal versionado retornado.</p>
            ) : null}
          </div>
          <Botao type="button" variante="primario" onClick={() => void registrarAceiteLgpd()} disabled={salvandoConsentimento}>
            <ShieldCheck className="h-4 w-4" />
            {salvandoConsentimento ? 'Registrando' : 'Registrar aceite'}
          </Botao>
        </div>
        <div className="grid gap-3 rounded-md border border-linha bg-superficie p-3">
          <div>
            <p className="text-sm font-semibold">Meus dados</p>
            <p className="mt-1 text-xs text-texto-suave">Baixe uma cópia do seu perfil, consultas, formulários, mensagens e histórico LGPD.</p>
          </div>
          <Botao type="button" onClick={() => void exportarDadosLgpd()} disabled={exportandoLgpd}>
            <ShieldCheck className="h-4 w-4" />
            {exportandoLgpd ? 'Gerando' : 'Baixar meus dados'}
          </Botao>
        </div>
        <form onSubmit={enviarSolicitacaoLgpd} className="grid gap-3 rounded-md border border-linha bg-superficie p-3">
          <div>
            <p className="text-sm font-semibold">Solicitações LGPD</p>
            <p className="mt-1 text-xs text-texto-suave">Abra um protocolo para corrigir seus dados ou solicitar exclusão conforme avaliação legal.</p>
          </div>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Tipo de solicitação LGPD
            <select
              value={tipoSolicitacaoLgpd}
              onChange={(evento) => setTipoSolicitacaoLgpd(evento.target.value as 'retificacao' | 'exclusao')}
              className="h-10 rounded-md border border-linha bg-white px-3 text-sm text-tinta"
            >
              <option value="retificacao">Retificação de dados</option>
              <option value="exclusao">Exclusão de dados</option>
            </select>
          </label>
          <label className="grid gap-1 text-xs font-medium text-texto-suave">
            Detalhes da solicitação
            <textarea
              value={detalhesSolicitacaoLgpd}
              onChange={(evento) => setDetalhesSolicitacaoLgpd(evento.target.value)}
              maxLength={1000}
              className="min-h-24 rounded-md border border-linha bg-white px-3 py-2 text-sm text-tinta"
            />
          </label>
          <Botao type="submit" variante="primario" disabled={solicitandoLgpd}>
            {solicitandoLgpd ? 'Enviando' : 'Enviar solicitação LGPD'}
          </Botao>
        </form>
        <div className="grid gap-2">
          <div>
            <p className="text-sm font-semibold">Meus protocolos LGPD</p>
            <p className="mt-1 text-xs text-texto-suave">Acompanhe as solicitações abertas pelo portal e o andamento registrado pela equipe.</p>
          </div>
          {portal.lgpd.solicitacoes.length ? (
            portal.lgpd.solicitacoes.map((solicitacao) => (
              <article key={solicitacao.protocolo} className="rounded-md border border-linha bg-superficie p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="break-words text-sm font-semibold">{solicitacao.protocolo}</p>
                    <p className="mt-1 text-xs text-texto-suave">{rotuloTipoSolicitacaoLgpd(solicitacao.tipo)}</p>
                  </div>
                  <Etiqueta>{rotuloStatusSolicitacaoLgpd(solicitacao.status)}</Etiqueta>
                </div>
                {solicitacao.detalhes ? <p className="mt-2 break-words text-sm text-texto-forte">{solicitacao.detalhes}</p> : null}
                <dl className="mt-3 grid gap-2 text-xs text-texto-suave sm:grid-cols-2">
                  <div>
                    <dt className="font-medium text-texto-forte">Aberto em</dt>
                    <dd>{formatarDataHora(solicitacao.abertoEm)}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-texto-forte">Atualizado em</dt>
                    <dd>{formatarDataHora(solicitacao.atualizadoEm)}</dd>
                  </div>
                </dl>
              </article>
            ))
          ) : (
            <p className="text-sm text-texto-suave">Nenhum protocolo LGPD aberto.</p>
          )}
        </div>
        <div className="grid gap-2">
          {portal.lgpd.consentimentos.length ? (
            portal.lgpd.consentimentos.map((consentimento) => (
              <article key={consentimento.id} className="rounded-md border border-linha bg-superficie p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="text-sm font-semibold">{rotuloConsentimento(consentimento.tipo)}</p>
                  <Etiqueta>{consentimento.versao}</Etiqueta>
                </div>
                <p className="mt-2 text-xs text-texto-suave">{formatarDataHora(consentimento.aceitoEm)}</p>
              </article>
            ))
          ) : (
            <p className="text-sm text-texto-suave">Nenhum consentimento registrado.</p>
          )}
        </div>
      </CartaoConteudo>
    </Cartao>
  );
}
