import { encaminharPortal } from '@/lib/server/respostas-portal-bff';
import { requisitarBackendAutenticado } from '@/lib/server/sessao-bff';

interface Params {
  params: Promise<{ tarefaId: string }>;
}

export async function PATCH(_request: Request, props: Params) {
  const { tarefaId } = await props.params;
  return encaminharPortal(() => requisitarBackendAutenticado(`/portal/paciente/tarefas/${encodeURIComponent(tarefaId)}/concluir`, { method: 'PATCH' }), { alteraDados: true });
}
