import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Formulários | OctaClin' };

export default function PaginaFormulariosPortal() {
  return <PortalPaciente secao="formularios" />;
}
