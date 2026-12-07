import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { encaminharPortalPlanos, MENSAGENS_ERRO_PORTAL_PLANOS } from '@/lib/server/erros-portal-planos';

interface Params { params: Promise<{ planoId: string }> }

export async function GET(_request: Request, props: Params) {
  const { planoId } = await props.params;
  return encaminharPortalPlanos(
    () => requisitarBackendAutenticado(`/portal/paciente/planos-alimentares/${encodeURIComponent(planoId)}`),
    MENSAGENS_ERRO_PORTAL_PLANOS
  );
}
