import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Mensagens | OctaClin' };

export default function PaginaMensagensPortal() {
  return <PortalPaciente secao="mensagens" />;
}
