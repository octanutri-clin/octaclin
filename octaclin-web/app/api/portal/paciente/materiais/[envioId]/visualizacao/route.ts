import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

interface Params {
  params: Promise<{ envioId: string }>;
}

export async function PATCH(_request: Request, props: Params) {
  const { envioId } = await props.params;
  return encaminharPortal(() => requisitarBackendAutenticado(`/portal/paciente/materiais/${encodeURIComponent(envioId)}/visualizacao`, { method: 'PATCH' }), { alteraDados: true });
}
