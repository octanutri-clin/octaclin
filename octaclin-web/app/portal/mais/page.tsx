import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Mais | OctaClin' };

export default function PaginaMaisPortal() {
  return <PortalPaciente secao="mais" />;
}
