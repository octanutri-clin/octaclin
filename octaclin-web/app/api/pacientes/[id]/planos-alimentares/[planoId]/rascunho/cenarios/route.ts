import { executarProxyPlanoAlimentar } from '../../../_proxy';

interface Params { params: Promise<{ id: string; planoId: string }> }
// Até três alternativas com uma operação M04 cada (FOOD06 M12-2).
const LIMITE_CORPO_CENARIOS = 16 * 1024;

// A permissão grossa é exigida antes de ler o corpo; papel, tenant, carteira e
// vínculo são provados no backend. O proxy lê o corpo com limite e responde
// 400/413 sem expor detalhes.
export async function POST(request: Request, props: Params) {
  const { id, planoId } = await props.params;
  return executarProxyPlanoAlimentar(
    `/pacientes/${encodeURIComponent(id)}/planos-alimentares/${encodeURIComponent(planoId)}/rascunho/cenarios`,
    'planos_alimentares.gerenciar',
    { method: 'POST' },
    LIMITE_CORPO_CENARIOS,
    request
  );
}
