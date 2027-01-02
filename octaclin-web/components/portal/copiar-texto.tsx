'use client';

import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Botao } from '@/components/ui/botao';

/** Copia o que a pessoa escreveu e não foi enviado. O texto só sai da tela para a área de transferência dela. */
export function CopiarTexto({ texto, rotulo }: { texto: string; rotulo: string }) {
  const [resultado, setResultado] = useState<{ texto: string; ok: boolean } | null>(null);
  const aviso = resultado?.texto === texto ? resultado : null;

  async function copiar() {
    try {
      // Fora de HTTPS, ou com a permissão negada, o navegador não oferece a cópia.
      await navigator.clipboard.writeText(texto);
      setResultado({ texto, ok: true });
    } catch {
      setResultado({ texto, ok: false });
    }
  }

  return (
    <>
      <Botao type="button" variante="secundario" disabled={!texto.trim()} onClick={() => void copiar()}>
        <Copy size={16} aria-hidden="true" />{rotulo}
      </Botao>
      <p role="status" className="basis-full text-sm text-texto-suave empty:hidden">
        {aviso ? aviso.ok ? 'Texto copiado.' : 'Não foi possível copiar. Selecione o texto e copie.' : ''}
      </p>
    </>
  );
}
