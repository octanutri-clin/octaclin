import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

interface Params {
  params: Promise<{ consultaId: string }>;
}

export async function POST(_request: Request, props: Params) {
  const { consultaId } = await props.params;
  return encaminharPortal(() => requisitarBackendAutenticado(`/portal/paciente/consultas/${encodeURIComponent(consultaId)}/desmarcar`, { method: 'POST' }), { alteraDados: true });
}
