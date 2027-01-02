'use client';

import { createContext, type Dispatch, type ReactNode, type SetStateAction, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ehSessaoEncerrada } from '@/components/portal/entrar-novamente';
import { obterPortalPaciente, type PortalPacienteApi } from '@/lib/portal-api';
import { mensagemErro } from '@/lib/erros-interface';

interface ContextoPortalPaciente {
  portal: PortalPacienteApi | null;
  setPortal: Dispatch<SetStateAction<PortalPacienteApi | null>>;
  carregando: boolean;
  erroCarregamento: string | null;
  sessaoEncerrada: boolean;
  carregar: () => Promise<void>;
}

const ContextoPortal = createContext<ContextoPortalPaciente | null>(null);

export function PortalPacienteProvider({ children }: { children: ReactNode }) {
  const [portal, setPortal] = useState<PortalPacienteApi | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erroCarregamento, setErroCarregamento] = useState<string | null>(null);
  const [sessaoEncerrada, setSessaoEncerrada] = useState(false);
  const carregamentoInicialIniciado = useRef(false);

  const carregar = useCallback(async () => {
    setCarregando(true);
    setErroCarregamento(null);
    setSessaoEncerrada(false);
    try {
      setPortal(await obterPortalPaciente());
    } catch (erroAtual) {
      setSessaoEncerrada(ehSessaoEncerrada(erroAtual));
      setErroCarregamento(mensagemErro(erroAtual, 'Falha ao carregar portal.'));
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (carregamentoInicialIniciado.current) return;
    carregamentoInicialIniciado.current = true;
    void carregar();
  }, [carregar]);

  return (
    <ContextoPortal.Provider value={{ portal, setPortal, carregando, erroCarregamento, sessaoEncerrada, carregar }}>
      {children}
    </ContextoPortal.Provider>
  );
}

export function usePortalPaciente() {
  const contexto = useContext(ContextoPortal);
  if (!contexto) throw new Error('usePortalPaciente deve ser usado dentro de PortalPacienteProvider.');
  return contexto;
}
