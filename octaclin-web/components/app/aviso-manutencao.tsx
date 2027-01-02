'use client';

import { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Wrench } from 'lucide-react';
import { manutencaoProxima, resumoAvisoManutencao, textoAvisoManutencao, type AvisoManutencaoProgramada } from '@/lib/aviso-manutencao';

/**
 * Faixa no topo de todas as telas. Some sozinha quando a janela termina, mesmo com a página aberta.
 * Recolhida, continua dizendo o dia e a hora em uma linha; na última hora volta aberta. Nada fica guardado no navegador.
 */
export function AvisoManutencao({ aviso }: { aviso: AvisoManutencaoProgramada }) {
  const [encerrado, setEncerrado] = useState(false);
  const [proxima, setProxima] = useState(false);
  const [recolhido, setRecolhido] = useState(false);

  useEffect(() => {
    const conferir = () => {
      const agora = new Date();
      setEncerrado(new Date(aviso.fim) <= agora);
      setProxima(manutencaoProxima(aviso, agora));
    };
    conferir();
    const intervalo = setInterval(conferir, 60_000);
    return () => clearInterval(intervalo);
  }, [aviso]);

  if (encerrado) return null;
  const aberto = proxima || !recolhido;
  const Seta = aberto ? ChevronUp : ChevronDown;
  return (
    <aside aria-label="Manutenção programada" className="border-b border-alerta-borda bg-alerta-suave px-4 text-sm text-alerta-forte print:hidden">
      <div className="mx-auto flex max-w-5xl items-center gap-2">
        <Wrench size={16} className="shrink-0" aria-hidden="true" />
        <p className={aberto ? 'min-w-0 flex-1 py-2' : 'min-w-0 flex-1 truncate'}>{aberto ? textoAvisoManutencao(aviso) : resumoAvisoManutencao(aviso)}</p>
        {proxima ? null : (
          <button
            type="button"
            aria-expanded={aberto}
            aria-label={aberto ? 'Recolher o aviso de manutenção' : 'Mostrar o aviso de manutenção completo'}
            className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-primaria"
            onClick={() => setRecolhido(aberto)}
          >
            <Seta size={18} aria-hidden="true" />
          </button>
        )}
      </div>
    </aside>
  );
}
