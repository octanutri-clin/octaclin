import type { Metadata } from 'next';
import { PortalPaciente } from '@/components/portal/portal-paciente';

export const metadata: Metadata = { title: 'Receitas | OctaClin' };

export default function PaginaReceitasPortal() {
  return <PortalPaciente secao="receitas" />;
}
