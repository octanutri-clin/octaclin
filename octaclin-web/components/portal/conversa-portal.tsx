'use client';

import { FormEvent, type Dispatch, type SetStateAction } from 'react';
import { MessageCircle, Send, RefreshCcw } from 'lucide-react';
import { Botao } from '@/components/ui/botao';
import { Cartao, CartaoCabecalho, CartaoConteudo, CartaoTitulo } from '@/components/ui/cartao';
import { Etiqueta } from '@/components/ui/etiqueta';
import { ConversaPortalPacienteApi, type PortalPacienteApi } from '@/lib/portal-api';
import { CopiarTexto } from '@/components/portal/copiar-texto';
import {
  LIMITE_MENSAGEM,
  formatarQuantidade,
  classeCampo,
  formatarDataHora,
  rotuloStatus,
  type SecaoPortal
} from './apoio-portal-paciente';

interface ConversaPortalProps {
  secao: SecaoPortal;
  carregandoConversa: boolean;
  conversaPortal: ConversaPortalPacienteApi | null;
  enviarTextoConversa: (evento: FormEvent<HTMLFormElement>) => Promise<void>;
  textoConversa: string;
  setTextoConversa: Dispatch<SetStateAction<string>>;
  envioFalhou: { incerto: boolean; } | null;
  conferindoEnvio: boolean;
  conferirEnvio: () => Promise<void>;
  enviandoConversa: boolean;
  portal: PortalPacienteApi;
}

/** Conversa com a clínica e o aviso de envio que falhou. */
export function ConversaPortal({
  secao,
  carregandoConversa,
  conversaPortal,
  enviarTextoConversa,
  textoConversa,
  setTextoConversa,
  envioFalhou,
  conferindoEnvio,
  conferirEnvio,
  enviandoConversa,
  portal
}: ConversaPortalProps) {
  return (
    <Cartao id="mensagens" className={secao === 'mensagens' ? 'scroll-mt-4' : 'hidden'}>
      <CartaoCabecalho>
        <CartaoTitulo icone={<MessageCircle className="h-4 w-4" />}>Conversa com a clínica</CartaoTitulo>
      </CartaoCabecalho>
      <CartaoConteudo>
        <section aria-label="Conversa segura com a clínica" className="mb-5 grid gap-3">
          <p className="text-sm text-texto-suave">Envie uma mensagem pelo portal seguro. A equipe responderá por aqui.</p>
          {carregandoConversa ? <p role="status" className="text-sm text-texto-suave">Carregando conversa…</p> : null}
          {conversaPortal ? (
            <div aria-live="polite" className="grid max-h-96 gap-2 overflow-y-auto rounded-md border border-linha bg-superficie p-3">
              {conversaPortal.mensagens.map((mensagem) => (
                <article key={mensagem.id} className={`max-w-[90%] rounded-md border border-linha bg-white p-3 ${mensagem.autor === 'paciente' ? 'ml-auto' : ''}`}>
                  <p className="text-xs font-semibold">{mensagem.autor === 'paciente' ? 'Você' : 'Equipe da clínica'}</p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm">{mensagem.texto}</p>
                  <time className="mt-2 block text-xs text-texto-suave" dateTime={mensagem.criadoEm}>{formatarDataHora(mensagem.criadoEm)}</time>
                </article>
              ))}
            </div>
          ) : null}
          {conversaPortal?.status === 'aguardando_clinica' ? (
            <p className="rounded-md border border-alerta-borda bg-alerta-suave p-3 text-sm">Sua mensagem está aguardando a resposta da clínica.</p>
          ) : null}
          <form onSubmit={enviarTextoConversa} className="grid gap-2">
            <label htmlFor="mensagem-portal-paciente" className="text-sm font-semibold">Nova mensagem</label>
            <textarea
              id="mensagem-portal-paciente"
              className={`${classeCampo} min-h-24 py-2`}
              maxLength={LIMITE_MENSAGEM}
              required
              aria-describedby="contador-mensagem-portal"
              value={textoConversa}
              onChange={(evento) => setTextoConversa(evento.target.value)}
            />
            <p id="contador-mensagem-portal" className="text-xs text-texto-suave">
              {formatarQuantidade(textoConversa.length)} de {formatarQuantidade(LIMITE_MENSAGEM)} caracteres
            </p>
            {/* Só o limite é anunciado: ler o contador a cada letra atrapalharia quem usa leitor de tela. */}
            <p role="status" className="text-sm text-alerta-forte">
              {textoConversa.length >= LIMITE_MENSAGEM ? 'Você chegou ao limite. Se colou um texto maior, o final ficou de fora.' : ''}
            </p>
            {envioFalhou && textoConversa.trim() ? (
              <div className="flex flex-wrap items-center gap-2">
                {envioFalhou.incerto ? (
                  <Botao type="button" variante="secundario" carregando={conferindoEnvio} onClick={() => void conferirEnvio()}>
                    <RefreshCcw size={16} aria-hidden="true" />Ver se a mensagem chegou
                  </Botao>
                ) : null}
                <CopiarTexto texto={textoConversa} rotulo="Copiar mensagem" />
              </div>
            ) : null}
            <div className="flex justify-end">
              <Botao type="submit" disabled={enviandoConversa || conferindoEnvio || !textoConversa.trim()}>
                <Send className="mr-2 h-4 w-4" />{enviandoConversa ? 'Enviando' : 'Enviar mensagem'}
              </Botao>
            </div>
          </form>
        </section>
        {portal.mensagensRecentes.length ? (
          portal.mensagensRecentes.map((mensagem) => (
            <article key={mensagem.id} className="rounded-md border border-linha bg-superficie p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <p className="text-sm font-semibold">{mensagem.titulo}</p>
                <Etiqueta>{rotuloStatus(mensagem.status)}</Etiqueta>
              </div>
              <p className="mt-2 text-sm text-texto-suave">{mensagem.texto || 'Mensagem registrada no acompanhamento.'}</p>
              <p className="mt-3 text-xs text-texto-suave">{formatarDataHora(mensagem.enviadoEm ?? mensagem.criadoEm)}</p>
            </article>
          ))
        ) : (
          <p className="text-sm text-texto-suave">Nenhuma mensagem recente.</p>
        )}
      </CartaoConteudo>
    </Cartao>
  );
}
