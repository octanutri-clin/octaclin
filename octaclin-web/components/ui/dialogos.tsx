'use client';

import * as React from 'react';
import { Botao } from '@/components/ui/botao';
import { AreaTexto, Campo, Rotulo } from '@/components/ui/campo';
import { Modal, ModalConfirmacao } from '@/components/ui/modal';

interface PedidoConfirmacao {
  titulo: string;
  mensagem: string;
  rotuloConfirmar: string;
  /** Passe outro rótulo quando a própria ação é "cancelar" algo. */
  rotuloCancelar?: string;
  variante?: 'primario' | 'perigo';
}

interface PedidoTexto extends PedidoConfirmacao {
  rotuloCampo: string;
  tipo?: 'email' | 'texto';
  valorInicial?: string;
  tamanhoMaximo: number;
}

type Pendente =
  | { tipo: 'confirmacao'; pedido: PedidoConfirmacao; responder: (resposta: boolean) => void }
  | { tipo: 'texto'; pedido: PedidoTexto; responder: (resposta: string | null) => void };

/**
 * Substitui `window.confirm` e `window.prompt`: a tela espera a resposta com `await` e desenha `dialogos` uma vez.
 * Desistir, por qualquer caminho, responde `false` ou `null`. Se a tela sair antes, não há resposta e nada é feito.
 */
export function useDialogos() {
  const [pendente, setPendente] = React.useState<Pendente | null>(null);

  const confirmar = React.useCallback(
    (pedido: PedidoConfirmacao) =>
      new Promise<boolean>((resolver) => {
        setPendente({
          tipo: 'confirmacao',
          pedido,
          responder: (resposta) => {
            setPendente(null);
            resolver(resposta);
          }
        });
      }),
    []
  );

  const pedirTexto = React.useCallback(
    (pedido: PedidoTexto) =>
      new Promise<string | null>((resolver) => {
        setPendente({
          tipo: 'texto',
          pedido,
          responder: (resposta) => {
            setPendente(null);
            resolver(resposta);
          }
        });
      }),
    []
  );

  let dialogos: React.ReactNode = null;
  if (pendente?.tipo === 'confirmacao') {
    dialogos = (
      <ModalConfirmacao
        aberto
        titulo={pendente.pedido.titulo}
        mensagem={pendente.pedido.mensagem}
        rotuloConfirmar={pendente.pedido.rotuloConfirmar}
        rotuloCancelar={pendente.pedido.rotuloCancelar}
        varianteConfirmar={pendente.pedido.variante}
        aoConfirmar={() => pendente.responder(true)}
        aoCancelar={() => pendente.responder(false)}
      />
    );
  } else if (pendente) {
    dialogos = <ModalTexto pedido={pendente.pedido} responder={pendente.responder} />;
  }

  return { confirmar, pedirTexto, dialogos };
}

function ModalTexto({ pedido, responder }: { pedido: PedidoTexto; responder: (resposta: string | null) => void }) {
  const [valor, setValor] = React.useState(pedido.valorInicial ?? '');
  const campoId = React.useId();
  const emailRef = React.useRef<HTMLInputElement>(null);
  const textoRef = React.useRef<HTMLTextAreaElement>(null);
  const email = pedido.tipo === 'email';

  return (
    <Modal aberto aoFechar={() => responder(null)} titulo={pedido.titulo} descricao={pedido.mensagem} focoInicialRef={email ? emailRef : textoRef}>
      <form
        className="grid gap-4"
        onSubmit={(evento) => {
          evento.preventDefault();
          // Este formulário pode estar dentro de outro na árvore do React: sem isto, o de fora também seria enviado.
          evento.stopPropagation();
          if (valor.trim()) responder(valor.trim());
        }}
      >
        <div className="grid gap-1">
          <Rotulo htmlFor={campoId}>{pedido.rotuloCampo}</Rotulo>
          {email ? (
            <Campo ref={emailRef} id={campoId} type="email" autoComplete="off" required maxLength={pedido.tamanhoMaximo} value={valor} onChange={(evento) => setValor(evento.target.value)} />
          ) : (
            <AreaTexto ref={textoRef} id={campoId} rows={4} required maxLength={pedido.tamanhoMaximo} value={valor} onChange={(evento) => setValor(evento.target.value)} />
          )}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Botao type="button" onClick={() => responder(null)}>
            {pedido.rotuloCancelar ?? 'Cancelar'}
          </Botao>
          <Botao type="submit" variante={pedido.variante ?? 'perigo'} disabled={!valor.trim()}>
            {pedido.rotuloConfirmar}
          </Botao>
        </div>
      </form>
    </Modal>
  );
}
