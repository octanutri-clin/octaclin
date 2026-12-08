import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';
import { encaminharPortalPlanos, MENSAGENS_ERRO_PORTAL_PLANOS } from '@/lib/server/erros-portal-planos';
import { montarConsultaPermitida } from '../../../pacientes/[id]/planos-alimentares/_proxy';

export async function GET(request: Request) {
  return encaminharPortalPlanos(
    () => requisitarBackendAutenticado(`/portal/paciente/planos-alimentares${montarConsultaPermitida(request, ['pagina', 'limite'])}`),
    MENSAGENS_ERRO_PORTAL_PLANOS
  );
}
