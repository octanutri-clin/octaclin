'use client';

import { useCallback, useEffect, useState, type ComponentType } from 'react';
import { BarraCarregamento, EsqueletoPagina, EstadoFalha } from '@/components/ui/feedback';

/**
 * Baixa o código de uma parte pesada da tela só quando ela aparece. Não usa `next/dynamic`, porque ali um arquivo que
 * não chega (internet caiu ou saiu versão nova) derruba a página inteira; aqui a falha fica na própria parte.
 *
 * `compacta`: a parte é um quadro dentro da tela, e a espera ocupa uma linha em vez da página inteira.
 */
export function parteSobDemanda<Props extends object>(nome: string, importar: () => Promise<ComponentType<Props>>, { compacta = false } = {}) {
  let baixado: ComponentType<Props> | null = null;
  const baixar = async () => {
    baixado ??= await importar();
    return baixado;
  };

  function ParteSobDemanda(props: Props) {
    const [Parte, definirParte] = useState(() => baixado);
    const [falhou, setFalhou] = useState(false);
    const [tentando, setTentando] = useState(false);

    const carregar = useCallback(async () => {
      setTentando(true);
      try {
        const componente = await baixar();
        definirParte(() => componente);
        setFalhou(false);
      } catch {
        setFalhou(true);
      } finally {
        setTentando(false);
      }
    }, []);

    useEffect(() => {
      if (!Parte) void carregar();
    }, [Parte, carregar]);

    if (Parte) return <Parte {...props} />;
    if (falhou) {
      return (
        <EstadoFalha
          titulo={`Não foi possível abrir ${nome}`}
          descricao="Confira sua internet e tente novamente. Se continuar, recarregue a página."
          aoTentarNovamente={() => void carregar()}
          tentando={tentando}
        />
      );
    }
    return compacta ? <BarraCarregamento visivel rotulo={`Abrindo ${nome}`} /> : <EsqueletoPagina rotulo={`Abrindo ${nome}`} />;
  }

  /** Adianta o download com a tela parada, para a troca de aba ser imediata. Falhar aqui não tem efeito. */
  ParteSobDemanda.adiantar = () => void baixar().catch(() => undefined);
  return ParteSobDemanda;
}
