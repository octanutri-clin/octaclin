import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

interface Params { params: Promise<{ compartilhamentoId: string }> }

export async function GET(_request: Request, props: Params) {
  const { compartilhamentoId } = await props.params;
  return encaminharPortal(() => requisitarBackendAutenticado(`/portal/paciente/receitas/${encodeURIComponent(compartilhamentoId)}`));
}
