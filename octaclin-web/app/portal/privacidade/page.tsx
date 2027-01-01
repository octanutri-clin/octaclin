import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Privacidade | OctaClin' };

export default function PaginaPrivacidadePortal() {
  return <PortalPaciente secao="privacidade" />;
}
