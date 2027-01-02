'use client';

import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { incluirRecente } from '@/lib/alimentos-recentes';
import type { AlimentoComposicaoApi } from '@/lib/plano-alimentar-api';

const Recentes = createContext<{ recentes: readonly AlimentoComposicaoApi[]; lembrar: (alimento: AlimentoComposicaoApi) => void }>({ recentes: [], lembrar: () => undefined });

export const useAlimentosRecentes = () => useContext(Recentes);

export function AlimentosRecentesDoEditor({ children }: { children: ReactNode }) {
  const [recentes, setRecentes] = useState<readonly AlimentoComposicaoApi[]>([]);
  const valor = useMemo(() => ({ recentes, lembrar: (alimento: AlimentoComposicaoApi) => setRecentes((atuais) => incluirRecente(atuais, alimento)) }), [recentes]);
  return <Recentes.Provider value={valor}>{children}</Recentes.Provider>;
}
