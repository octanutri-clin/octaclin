import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Agenda | OctaClin' };

export default function PaginaAgendaPortal() {
  return <PortalPaciente secao="agenda" />;
}
