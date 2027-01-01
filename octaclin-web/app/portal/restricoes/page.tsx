import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Restrições alimentares | OctaClin' };

export default function PaginaRestricoesPortal() {
  return <PortalPaciente secao="restricoes" />;
}
