import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Plano | OctaClin' };

export default function PaginaPlanoPortal() {
  return <PortalPaciente secao="plano" />;
}
