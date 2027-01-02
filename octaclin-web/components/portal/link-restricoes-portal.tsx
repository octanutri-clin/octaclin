'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { classesBotao } from '@/components/ui/botao';
import { restricoesDisponiveisNoPortal } from '@/lib/restricoes-portal-api';
import { TEXTOS_PORTAL_RESTRICOES as T } from '@/lib/textos-restricoes';

/** Entrada em "Mais": só aparece quando a área está habilitada nesta instalação da web. */
export function LinkRestricoesPortal() {
  const [habilitada, setHabilitada] = useState(false);
  useEffect(() => {
    const controle = new AbortController();
    restricoesDisponiveisNoPortal(controle.signal).then(setHabilitada, () => setHabilitada(false));
    return () => controle.abort();
  }, []);
  if (!habilitada) return null;
  return <Link href="/portal/restricoes" className={classesBotao({ className: 'justify-between' })}>{T.titulo}</Link>;
}
