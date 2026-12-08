import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

interface Params {
  params: Promise<{ respostaId: string }>;
}

export async function GET(_request: Request, props: Params) {
  const { respostaId } = await props.params;
  return encaminharPortal(() => requisitarBackendAutenticado(`/portal/paciente/formularios-respondidos/${encodeURIComponent(respostaId)}`));
}
