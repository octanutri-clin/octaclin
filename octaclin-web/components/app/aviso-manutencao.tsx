'use client';

import { useEffect, useState } from 'react';
import { Wrench } from 'lucide-react';
import { textoAvisoManutencao, type AvisoManutencaoProgramada } from '@/lib/aviso-manutencao';

/** Faixa no topo de todas as telas. Some sozinha quando a janela termina, mesmo com a página aberta. */
export function AvisoManutencao({ aviso }: { aviso: AvisoManutencaoProgramada }) {
  const [encerrado, setEncerrado] = useState(false);

  useEffect(() => {
    const conferir = () => setEncerrado(new Date(aviso.fim) <= new Date());
    conferir();
    const intervalo = setInterval(conferir, 60_000);
    return () => clearInterval(intervalo);
  }, [aviso.fim]);

  if (encerrado) return null;
  return (
    <aside aria-label="Manutenção programada" className="border-b border-alerta-borda bg-alerta-suave px-4 py-2 text-sm text-alerta-forte print:hidden">
      <p className="mx-auto flex max-w-5xl items-start gap-2">
        <Wrench size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        <span className="min-w-0">{textoAvisoManutencao(aviso)}</span>
      </p>
    </aside>
  );
}
