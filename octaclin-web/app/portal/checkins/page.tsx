import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Registro de hábitos | OctaClin' };

export default function PaginaCheckinsPortal() {
  return <PortalPaciente secao="checkins" />;
}
