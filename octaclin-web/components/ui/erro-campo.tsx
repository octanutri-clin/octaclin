'use client';

import { useCallback, useId, useState } from 'react';

/**
 * Erro ao lado do campo errado: marca o campo, leva o foco até ele e o leitor de tela lê o motivo junto com o nome.
 * Corrigir qualquer campo do formulário (`onChange={erroCampo.limpar}` no `form`) retira a marca.
 */
export function useErroCampo() {
  const base = useId();
  const [erro, setErro] = useState<{ campo: string; mensagem: string } | null>(null);

  const apontar = useCallback((campo: string, mensagem: string) => {
    setErro({ campo, mensagem });
    // Depois da renderização: o foco chega com a descrição já ligada ao campo.
    window.setTimeout(() => document.getElementById(`${base}${campo}`)?.focus(), 0);
  }, [base]);
  const limpar = useCallback(() => setErro(null), []);

  return {
    apontar,
    limpar,
    mensagem: (campo: string) => (erro?.campo === campo ? erro.mensagem : undefined),
    props: (campo: string) => ({
      id: `${base}${campo}`,
      'aria-invalid': erro?.campo === campo || undefined,
      'aria-describedby': erro?.campo === campo ? `${base}${campo}-erro` : undefined
    }),
    idMensagem: (campo: string) => `${base}${campo}-erro`
  };
}

export function ErroCampo({ de, campo }: { de: ReturnType<typeof useErroCampo>; campo: string }) {
  const mensagem = de.mensagem(campo);
  return mensagem ? <p id={de.idMensagem(campo)} role="alert" className="text-sm text-perigo-forte">{mensagem}</p> : null;
}
