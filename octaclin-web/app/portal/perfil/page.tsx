import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Perfil | OctaClin' };

export default function PaginaPerfilPortal() {
  return <PortalPaciente secao="perfil" />;
}
